import { withPersonalDataWrite } from './personalData.js';
import type { FastifyInstance } from 'fastify';
import {
  createApiTokenBodySchema,
  setMemberBodySchema,
  setStarBodySchema,
  updateMyPreferencesBodySchema,
  updateUserBodySchema,
  normalizeUsername,
} from '../../shared/contracts.js';
import type { ApiTokenInfo, AuthState, CreatedApiToken, MentionableUser, OAuthConnectionInfo, SpaceMemberInfo, User } from '../../shared/contracts.js';
import { parseBody } from '../validate.js';
import { badRequest, conflict, HttpError } from '../errors.js';
import * as store from './store.js';
import * as session from './session.js';
import * as accounts from './accounts.js';
import * as tokens from './tokens.js';
import { authConfig } from './config.js';
import { getAuth } from './betterAuth.js';
import { optionalIdentity } from './identity.js';
import * as userConfluenceCredentials from '../userConfluenceCredentials.js';
import { saveConfluenceCredentialBodySchema } from '../userConfluenceCredentials.js';
import type { ConfluenceCredentialInfo } from '../userConfluenceCredentials.js';
import { recordAudit } from '../audit.js';
import { getInstanceLanguage } from '../instanceLanguage.js';
import { assertNotDemo, assertNotDemoAccount, demoInfoFor, isDemoAccountEmail } from '../demo.js';
import { VISITOR_HEADER, analyticsConfig, rememberVisitor } from '../analytics.js';
import { sentryWebConfig } from '../sentry.js';
import { updateUser } from '../authorization/routes.js';
import { actorFrom } from '../authorization/identity.js';
import * as authorization from '../authorization/store.js';
import { groupNames } from '../authz/kernel.js';

/** Space-member endpoints accept either a user id or an email as the :identifier segment. */
async function resolveUserIdentifier(identifier: string) {
  const user = identifier.includes('@') ? await store.findUserByEmail(identifier) : await store.findUserById(identifier);

  // A system account (the public visitor) is not a person: it can never be made a member of anything.
  if (!user || user.isSystem) throw new HttpError(404, 'user not found');

  return user;
}

/** Host of a client's first redirect URI, so a user can tell two apps with the same name apart. */
function redirectHost(uris: string[]): string {
  try {
    return uris[0] ? new URL(uris[0]).host : '';
  } catch {
    return '';
  }
}

/** The auth state of a signed-in browser session (GET /api/auth/state, and the invitation routes' answer). */
export async function authStateFor(user: User | null): Promise<AuthState> {
  const instanceLanguage = await getInstanceLanguage();

  return {
    user: user ? await store.findUserById(user.id) ?? null : null,
    ...(user ? { groups: await Promise.all(groupNames((await authorization.current()).state, await authorization.id('user', user.id)).map(g => authorization.external('group', g))), grants: [] } : {}),
    memberships: user ? await session.membershipsFor(user) : {},
    // Set by an instance administrator (server/instanceLanguage.ts); absent — and so absent from the JSON — until then.
    ...(instanceLanguage ? { instanceLanguage } : {}),
    signIn: { microsoft: authConfig().entra !== null, bootstrap: await accounts.bootstrapOpen() },
    // Public-demo mode only (server/demo.ts); undefined — and so absent from the JSON — everywhere else.
    demo: demoInfoFor(Boolean(user)),
    // Optional analytics (server/analytics.ts); undefined — and so absent from the JSON — unless the operator switched it on.
    analytics: analyticsConfig(),
    // Optional error reporting (server/sentry.ts); undefined — and so absent from the JSON — unless the operator set SENTRY_DSN.
    sentry: sentryWebConfig(),
  };
}

/**
 * GET /api/auth/state: the only public route of this module. Sign-in itself
 * (POST /api/auth/sign-in/email, /api/auth/sign-up/email, /api/auth/sign-out,
 * /api/auth/sign-in/social) is Better Auth, mounted by http.ts.
 */
export function registerPublicAuthRoutes(app: FastifyInstance): void {
  app.get('/api/auth/state', async (request) => {
    const identity = await optionalIdentity(request);
    // A token is not a browser session: the sign-in screen state belongs to cookies only.
    const user = identity?.kind === 'session' ? identity.user : null;

    if (user && identity) rememberVisitor(identity.credentialId, request.headers[VISITOR_HEADER]);

    return authStateFor(user);
  });
}

/** Everything else: requires an identity (registered in index.ts's protected scope). */
export function registerProtectedAuthRoutes(app: FastifyInstance): void {
  // --- Instance-admin user management --------------------------------

  app.get('/api/users', async (request) => {
    session.requireCookieAuth(request);
    session.requireInstanceAdmin(request);

    return { users: await store.listUsers() };
  });

  app.patch('/api/users/:id', async (request) => {
    const { id } = request.params as { id: string };
    const target = await store.findUserById(id);

    // A system account is not listed as a person and cannot be edited (no password, no admin flag, no name change).
    if (target?.isSystem) authorization.invalid();
    const body = parseBody(updateUserBodySchema, lowerCaseUsernameField(request.body));

    // Public demo: a shared demo login must keep working for the next visitor.
    // A demo account may not set anyone's password, nor lock out / demote another demo account.
    const caller = request.authUser!;

    if (body.password !== undefined) assertNotDemoAccount(caller, 'Changing a password');

    if ((body.disabled !== undefined || body.isAdmin !== undefined) && target && isDemoAccountEmail(target.email)) {
      assertNotDemoAccount(caller, 'Changing a demo account');
    }

    return updateUser(await actorFrom(request), id, body);
  });

  // --- @mentions (round 15) --------------------------------------------

  /** GET /api/spaces/:space/mentionable — viewer+ (same gate as reading anything else in the space). */
  app.get('/api/spaces/:space/mentionable', async (request) => {
    const { space } = request.params as { space: string };
    await session.requireSpaceRole(request, space, 'viewer');
    const users: MentionableUser[] = await store.listMentionableUsers(space);

    return { users };
  });

  // --- Preferences (round 10: i18n; round 15: @mention username;
  //     round 28: own display name) --------------------------------------

  app.patch('/api/me/preferences', async (request) => withPersonalDataWrite(request.authUser!.id, async () => {
    // Changing the account (name, handle, language) is a browser action: a token cannot do it.
    session.requireCookieAuth(request);
    // usernameSchema's regex only accepts already-lower-case input -- normalize
    // BEFORE the zod parse below, so e.g. "JohnDoe" is accepted (as "johndoe")
    // instead of failing validation. null (unset) and a missing field pass
    // through untouched; store.updateUsername also lower-cases defensively,
    // but doing it here first is what keeps a mixed-case handle from being
    // rejected as invalid in the first place.
    const body = parseBody(updateMyPreferencesBodySchema, lowerCaseUsernameField(request.body));

    // Public demo: the login is shared, so a visitor must not rename it (language stays editable).
    if (body.name !== undefined || body.username !== undefined) assertNotDemo('Changing the name or username');
    // {} is valid per the schema (every field optional) -- nothing to change, return current state.
    let user = request.authUser!;

    if (body.dismissHint !== undefined) user = await store.dismissHint(user.id, body.dismissHint);

    if (body.lang !== undefined) user = await store.updateUserLang(user.id, body.lang);

    if (body.username !== undefined) user = await store.updateUsername(user.id, body.username);

    // Round 28: own display name. Reuses store.updateUser (the same writer
    // the instance-admin PATCH /api/users/:id above already goes through --
    // it trims and COALESCEs every other column) rather than adding a second
    // UPDATE path for the one column. Editing only your OWN name can never
    // touch is_admin/disabled, so the wouldRemoveLastActiveAdmin guard that
    // the admin route needs has nothing to check here. The schema already
    // rejected a blank/whitespace-only name (see updateMyPreferencesBodySchema).
    if (body.name !== undefined) user = await accounts.updateAccount(user.id, { name: body.name });

    return user;
  }));

  // --- Stars -----------------------------------------------------------

  app.get('/api/me/stars', async (request) => {
    return store.getStars(request.authUser!.id);
  });

  app.put('/api/me/stars/space/:slug', async (request) => {
    session.requireWriteScope(request);
    const { slug } = request.params as { slug: string };
    const body = parseBody(setStarBodySchema, request.body);

    return store.setSpaceStar(request.authUser!.id, slug, body.starred);
  });

  app.put('/api/me/stars/page/:id', async (request) => {
    session.requireWriteScope(request);
    const { id } = request.params as { id: string };
    const body = parseBody(setStarBodySchema, request.body);

    return store.setPageStar(request.authUser!.id, id, body.starred);
  });

  app.put('/api/me/stars/emoji/:key', async (request) => {
    session.requireWriteScope(request);
    // Fastify's router (find-my-way) decodes the path param for us — an emoji in the
    // URL path arrives here already URL-decoded, not still percent-escaped.
    const { key: rawKey } = request.params as { key: string };
    const key = validateEmojiKey(rawKey);
    const body = parseBody(setStarBodySchema, request.body);

    return store.setEmojiStar(request.authUser!.id, key, body.starred);
  });

  // --- API tokens (round 7) — cookie-only: a stolen PAT must not be usable to
  // list, mint, or revoke tokens (no self-escalation / persistence via the API
  // it's itself authenticating with). ---------------------------------------

  app.get('/api/me/tokens', async (request) => {
    session.requireCookieAuth(request);
    const list: ApiTokenInfo[] = await tokens.listPersonalTokens(request.authUser!.id);

    return { tokens: list };
  });

  app.post('/api/me/tokens', async (request, reply) => {
    session.requireCookieAuth(request);
    assertNotDemo('Creating API tokens');
    const body = parseBody(createApiTokenBodySchema, request.body);
    const created: CreatedApiToken = await tokens.createPersonalToken(request.authUser!.id, body.name, body.scopes);
    recordAudit(request.authUser!.id, 'token.created', created.id, { name: created.name, scopes: created.scopes });
    reply.status(201);

    return created;
  });

  app.delete('/api/me/tokens/:id', async (request) => {
    session.requireCookieAuth(request);
    const { id } = request.params as { id: string };
    const revoked = await tokens.revokePersonalToken(request.authUser!.id, id);

    if (!revoked) throw new HttpError(404, 'token not found');
    recordAudit(request.authUser!.id, 'token.revoked', id);

    return { ok: true };
  });

  // --- MCP OAuth connections ("Connected apps") — cookie-only, like tokens. ---

  app.get('/api/me/oauth-connections', async (request) => {
    session.requireCookieAuth(request);
    const rows = await getAuth().api.sotaiListMcpConnections({ body: { userId: request.authUser!.id } });

    const connections: OAuthConnectionInfo[] = rows.map((row) => ({
      id: row.id,
      clientName: row.clientName ?? row.clientId,
      redirectHost: redirectHost(row.redirectUris),
      scopes: row.scopes.filter((scope): scope is 'read' | 'write' => scope === 'read' || scope === 'write'),
      createdAt: new Date(row.createdAt).toISOString(),
      lastUsedAt: null,
    }));

    return { connections };
  });

  app.delete('/api/me/oauth-connections/:id', async (request) => {
    session.requireCookieAuth(request);
    const { id } = request.params as { id: string };
    const { revoked } = await authorization.transaction(() => getAuth().api.sotaiRevokeMcpConnection({ body: { userId: request.authUser!.id, consentId: id } }));

    if (!revoked) throw new HttpError(404, 'connection not found');
    recordAudit(request.authUser!.id, 'oauth.disconnected', id);

    return { ok: true };
  });

  // --- Saved git credentials (round 11) — cookie-only, same reasoning as API
  // tokens above: a stolen PAT must not be able to read/mint/revoke a saved
  // git PAT either. Listing never returns the token itself (GitCredentialInfo
  // has no token field at all) — only host/provider/label/createdAt. ---------







  // --- Saved Confluence credentials (round 22b) — same cookie-only gate as
  // saved git credentials and API tokens above: a stolen PAT must not be
  // able to read/mint/revoke a saved Confluence credential either. Listing
  // never returns the token itself (ConfluenceCredentialInfo has no token
  // field) — only host/kind/label/email(cloud only)/createdAt. -----------

  app.get('/api/me/confluence-credentials', async (request) => {
    session.requireCookieAuth(request);
    const credentials: ConfluenceCredentialInfo[] = await userConfluenceCredentials.listForUser(request.authUser!.id);

    return { credentials };
  });

  app.post('/api/me/confluence-credentials', async (request, reply) => {
    assertNotDemo('Saving Confluence credentials');
    session.requireCookieAuth(request);
    session.requireWriteScope(request);
    const body = parseBody(saveConfluenceCredentialBodySchema, request.body);

    const created = await userConfluenceCredentials.saveCredential(request.authUser!.id, body.host, body.kind, body.token, {
      email: body.email,
      label: body.label,
    });

    recordAudit(request.authUser!.id, 'confluence_credential.saved', created.id, { host: created.host, kind: created.kind });
    reply.status(201);

    return created;
  });

  app.delete('/api/me/confluence-credentials/:id', async (request) => {
    session.requireCookieAuth(request);
    const { id } = request.params as { id: string };
    const deleted = await userConfluenceCredentials.deleteCredential(request.authUser!.id, id);

    if (!deleted) throw new HttpError(404, 'confluence credential not found');
    recordAudit(request.authUser!.id, 'confluence_credential.deleted', id);

    return { ok: true };
  });
}

/**
 * Round 15: lower-cases a raw (pre-validation) `username` field on the
 * PATCH /api/me/preferences body, so updateMyPreferencesBodySchema's
 * usernameSchema (which requires already-lower-case input) validates a
 * mixed-case handle instead of rejecting it. `null` (unset) and a missing/
 * non-string field pass through untouched -- only an actual string is
 * transformed.
 */
function lowerCaseUsernameField(body: unknown): unknown {
  if (typeof body !== 'object' || body === null || !('username' in body)) return body;
  const { username } = body as { username: unknown };

  if (typeof username !== 'string') return body;

  // One normalization for the client and the server: trim, strip leading `@`, lower-case.
  return { ...body, username: normalizeUsername(username) };
}

/** 1..16 chars after trim, non-empty, no control characters. No emoji-shape check
 * beyond that — a multi-codepoint sequence (variation selectors, ZWJ joiners) is a
 * single legitimate "favorite," and validating actual emoji-ness isn't this
 * endpoint's job (the client already only offers real emoji to pick from). */
function validateEmojiKey(raw: string): string {
  const key = raw.trim();

  if (!key) throw badRequest('emoji is required');

  if (key.length > 16) throw badRequest('emoji favorite is too long');

  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x1f\x7f-\x9f]/.test(key)) throw badRequest('invalid characters in emoji favorite');

  return key;
}
