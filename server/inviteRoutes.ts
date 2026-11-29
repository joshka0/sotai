/**
 * Invitation routes. An invitation is a credential: it is pinned to one email
 * address, it expires, an instance admin can revoke it, and it can be used once.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { AuthState } from '../shared/contracts.js';
import { acceptInviteBodySchema, createInviteBodySchema, INVITE_MAX_LIFETIME_DAYS, type InviteInfo, type InvitePublicInfo } from '../shared/invites.js';
import * as accounts from './auth/accounts.js';
import { toFetchRequest, sendFetchResponse } from './auth/http.js';
import { recordSignInFailure, signInBlocked } from './auth/loginLimit.js';
import { authStateFor } from './auth/routes.js';
import * as session from './auth/session.js';
import * as authStore from './auth/store.js';
import { recordAudit } from './audit.js';
import { assertNotDemo, assertNotDemoAccount } from './demo.js';
import { badRequest, conflict, gone, notFound, tooManyRequests } from './errors.js';
import * as invites from './invites.js';
import * as storage from './storage.js';
import { parseBody } from './validate.js';
import * as authorization from './authorization/store.js';

/** PUBLIC_URL is normally set; this is only the fallback when it's not (round 8: "URL built from PUBLIC_URL, fallback request origin"). */
function requestOrigin(request: FastifyRequest): string {
  return `${request.protocol}://${request.hostname}`;
}

/** Protected scope: accepting into the signed-in account, and the instance admin's invitation list. */
export function registerInviteRoutes(app: FastifyInstance): void {
  // --- Invitations (instance admin, cookie session) ---------------------------
  //
  // An invitation IS a credential (InviteInfo.url embeds the live token, and
  // accepting one creates an account), so all three routes are cookie-only.
  // Who may invite into a single space comes with the authorization slice;
  // for now only an instance admin invites.

  app.get('/api/invites', async (request) => {
    session.requireCookieAuth(request);
    session.requireInstanceAdmin(request);
    const list: InviteInfo[] = await invites.listAllInvites(requestOrigin(request));

    return { invites: list };
  });

  app.post('/api/invites', async (request, reply) => {
    assertNotDemo('Creating an invite');
    session.requireCookieAuth(request);
    const user = session.requireInstanceAdmin(request);
    const body = parseBody(createInviteBodySchema, request.body);
    const now = Date.now();
    const expiresAt = body.expiresAt ? new Date(body.expiresAt) : new Date(now + 7 * 24 * 60 * 60 * 1000);

    if (expiresAt.getTime() <= now) throw badRequest('expiresAt must be in the future');

    if (expiresAt.getTime() > now + INVITE_MAX_LIFETIME_DAYS * 24 * 60 * 60 * 1000) throw badRequest(`an invitation can stay open for at most ${INVITE_MAX_LIFETIME_DAYS} days`);

    if (await authStore.findUserByEmail(body.email)) throw conflict('a user with this email already exists');

    for (const g of body.grants) {
      if ((await authorization.id('node', g.node)) === authorization.UNKNOWN) authorization.invalid();
    }

    const created = await invites.createInvite({ grants: body.grants, isAdmin: false, email: body.email, expiresAt }, user.id, requestOrigin(request));
    recordAudit(user.id, 'invite.created', created.id, { grants: body.grants });
    reply.status(201);

    return created;
  });

  app.delete('/api/invites/:id', async (request) => {
    assertNotDemoAccount(request.authUser!, 'Revoking an invite');
    const { id } = request.params as { id: string };
    session.requireCookieAuth(request);
    const user = session.requireInstanceAdmin(request);

    if (!(await invites.inviteExists(id))) throw notFound('invite');
    await invites.revokeInvite(id);
    recordAudit(user.id, 'invite.revoked', id);

    return { ok: true };
  });
}

/**
 * Public (round 9): no session needed — registered in index.ts's PUBLIC scope
 * alongside /api/auth/* and the share routes above. GET never 401s: validity
 * (and WHY invalid) is part of the payload (InvitePublicInfo), so the accept
 * screen can render a helpful message instead of a generic error page.
 */
export function registerPublicInviteRoutes(app: FastifyInstance): void {
  app.get('/api/invite/:token', async (request): Promise<InvitePublicInfo> => {
    const { token } = request.params as { token: string };
    const invite = await invites.getInviteByToken(token);
    const reason = invites.invalidReason(invite);

    if (reason || !invite) {
      return { valid: false, reason: reason ?? 'not_found', email: invite?.email ?? null, spaces: [], invitedBy: invite?.createdByName ?? '' };
    }

    const spaces = await Promise.all(
      invite.grants.map(async (m) => {
        const info = await storage.getSpaceInfo(m.node);

        return { space: m.node, name: info?.name ?? m.node, role: m.role === 'manager' ? 'admin' as const : m.role === 'commenter' ? 'viewer' as const : m.role };
      }),
    );

    return { valid: true, email: invite.email, spaces, invitedBy: invite.createdByName };
  });

  app.post('/api/invite/:token/accept', async (request, reply) => {
    // The same limiter as password sign-in: this endpoint creates an account from an unauthenticated request.
    const blocked = await signInBlocked(request.ip);

    if (blocked.limited) {
      reply.header('Retry-After', String(blocked.retryAfterSeconds ?? 60));
      throw tooManyRequests('too many attempts, try again later');
    }

    const fail = async (error: Error): Promise<never> => {
      await recordSignInFailure(request.ip);
      throw error;
    };

    const { token } = request.params as { token: string };
    const rawBody = request.body;

    const normalizedBody =
      typeof rawBody === 'object' && rawBody !== null && typeof (rawBody as { username?: unknown }).username === 'string'
        ? { ...rawBody, username: (rawBody as { username: string }).username.toLowerCase() }
        : rawBody;

    const body = parseBody(acceptInviteBodySchema, normalizedBody);
    const email = body.email.trim().toLowerCase();

    // Fast pre-checks for a clear message; the race-safe claim happens inside the sign-up (server/auth/signupPolicy.ts).
    const invite = await invites.getInviteByToken(token);
    const reason = invites.invalidReason(invite);

    if (reason || !invite) return fail(gone(`this invite is no longer valid (${reason ?? 'not_found'})`));

    if (invite.email.toLowerCase() !== email) return fail(badRequest('this invite is pinned to a different email address'));

    if (await authStore.findUserByEmail(email)) throw conflict('a user with this email already exists');

    if (body.username && (await authStore.isUsernameTaken(body.username))) throw conflict('this username is already taken');

    const { response, grant } = await accounts.signUpWithInvitation(token, { email, password: body.password, name: body.name.trim() }, toFetchRequest(request).headers);

    if (!grant) {
      await recordSignInFailure(request.ip);

      return sendFetchResponse(reply, response);
    }

    const { user: created } = (await response.clone().json()) as { user: { id: string } };

    const user = body.username ? await authStore.updateUsername(created.id, body.username) : (await authStore.findUserById(created.id))!;
    recordAudit(user.id, 'invite.accepted', grant.inviteId, { email });

    const cookies = response.headers.getSetCookie();

    if (cookies.length > 0) reply.header('set-cookie', cookies);
    reply.status(201);

    return authStateFor(user);
  });
}
