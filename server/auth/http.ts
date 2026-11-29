/**
 * Mounts Better Auth on Fastify: every /api/auth/* path that Sotai does not
 * serve itself (Sotai's /api/auth/state is a static route and wins), plus the
 * OAuth discovery documents at the root.
 *
 * The scope parses no body: Better Auth gets the raw bytes, whatever the
 * content type (the OAuth token endpoint takes form-urlencoded). The client IP
 * that Fastify computed under TRUST_PROXY is forwarded in a header that this
 * mount always overwrites, so Better Auth's IP-based features see the same
 * address as the rest of Sotai.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { oauthProviderAuthServerMetadata } from '@better-auth/oauth-provider';
import { CLIENT_IP_HEADER, getAuth } from './betterAuth.js';
import { authConfig } from './config.js';
import { recordSignInFailure, signInBlocked } from './loginLimit.js';
import { runWithSignupState, type SignupState } from './signupState.js';
import { bindMicrosoftTenant } from './emailProofs.js';
import { refreshMicrosoftSignIn } from './graphEmailProofs.js';
import { addSigninGroups, firstSignIn } from '../entraSync/signinGroups.js';
import { authTransaction } from '../authorization/admission.js';
import * as authorization from '../authorization/store.js';
import { groupNames } from '../authz/kernel.js';
import { snapshot } from '../authz/replay.js';
import { active } from '../authz/subjects.js';
import { wire } from '../authorization/wire.js';
import { resolveIdentity } from './identity.js';
import { assertExpectedPrincipal, httpWritePrecondition } from './expectedPrincipal.js';

const MAX_BODY_BYTES = 1024 * 1024;

/** Password attempts: Sotai's own limiter (loginLimit.ts) counts the failures. */
const LIMITED_PATHS = new Set(['/api/auth/sign-in/email', '/api/auth/sign-up/email']);

const HOP_BY_HOP = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'host', CLIENT_IP_HEADER]);

export function toFetchRequest(request: FastifyRequest, path: string = request.url): Request {
  const headers = new Headers();

  for (const [name, value] of Object.entries(request.headers)) {
    if (value === undefined || HOP_BY_HOP.has(name)) continue;

    if (Array.isArray(value)) for (const v of value) headers.append(name, v);
    else headers.set(name, value);
  }

  headers.set(CLIENT_IP_HEADER, request.ip);
  const url = new URL(path, authConfig().publicOrigin);
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD' && Buffer.isBuffer(request.body) && request.body.length > 0;

  return new Request(url, { method: request.method, headers, body: hasBody ? (request.body as Buffer) : undefined });
}

export async function sendFetchResponse(reply: FastifyReply, response: Response): Promise<FastifyReply> {
  reply.status(response.status);
  response.headers.forEach((value, name) => {
    if (name === 'set-cookie' || name === 'content-length' || name === 'content-encoding') return;
    reply.header(name, value);
  });
  const cookies = response.headers.getSetCookie();

  if (cookies.length > 0) reply.header('set-cookie', cookies);

  return reply.send(Buffer.from(await response.arrayBuffer()));
}

function isSignInFailure(path: string, status: number): boolean {
  if (path === '/api/auth/sign-in/email') return status === 401 || status === 403;

  return status >= 400 && status < 500;
}

async function forward(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const precondition = httpWritePrecondition(request);

  if (precondition) {
    const identity = await resolveIdentity(request.headers, 'socket', precondition);

    if (!identity) assertExpectedPrincipal(precondition, { kind: 'anonymous' });
  }

  const path = request.url.split('?')[0];
  const limited = request.method === 'POST' && LIMITED_PATHS.has(path);

  if (limited) {
    const blocked = await signInBlocked(request.ip);

    if (blocked.limited) {
      reply.header('Retry-After', String(blocked.retryAfterSeconds ?? 60));

      return reply.status(429).send({ error: 'too many failed attempts, try again later', code: 'TOO_MANY_ATTEMPTS' });
    }
  }

  // A refresh-token replay revokes its grant even though the response is an error.
  const signup: SignupState = {};
  let refreshAccount: string | undefined;

  let response = await authTransaction(() => runWithSignupState(signup, async () => {
    const result = await getAuth().handler(toFetchRequest(request));
    // A Microsoft sign-in creates a session; an explicit link creates the account row only. Either way the account gets its tenant.
    const owner = signup.signedInUser ?? signup.linkedUser;

    if (result.status < 400 && signup.microsoft && owner) {
      refreshAccount = await bindMicrosoftTenant(signup.microsoft.objectId, signup.microsoft.tenant, owner);
    }

    return result;
  }), path === '/api/auth/oauth2/token');

  // Both read Graph after the commit, each under its own 3-second budget, side by side: the sign-in waits for one budget.
  const signedIn = firstSignIn(signup, response.status);
  await Promise.all([
    refreshAccount && refreshMicrosoftSignIn(refreshAccount).catch(() => {
      console.warn('[email-proof] sign-in proof could not be recorded.');
    }),
    signedIn && addSigninGroups(signedIn),
  ]);

  if (path === '/api/auth/get-session' && response.ok) {
    const body = await response.clone().json() as { user?: { id: string }; [key:string]: unknown } | null;

    if (body?.user?.id) {
      // This route skips identity resolution: refresh, so a removal or grant another replica committed shows here.
      await authorization.refresh();
      const { state } = await authorization.current(), user = await authorization.id('user', body.user.id);
      const facts = snapshot(state);

      const value = active(facts,user) ? { ...body,
        groups: await Promise.all(groupNames(state,user).map(g => authorization.external('group',g))),
        grants: await wire(facts.filter(f => f.relation.$ === 'GrantUser' && f.subject === user)),
      } : null;

      response = new Response(JSON.stringify(value),{ status: response.status, headers: response.headers });
    }
  }

  if (limited && isSignInFailure(path, response.status)) await recordSignInFailure(request.ip);

  return sendFetchResponse(reply, response);
}

export async function registerAuthHttp(app: FastifyInstance): Promise<void> {
  await app.register(async (scope) => {
    scope.removeAllContentTypeParsers();
    scope.addContentTypeParser('*', { parseAs: 'buffer', bodyLimit: MAX_BODY_BYTES }, (_request, body, done) => done(null, body));

    scope.route({ method: ['GET', 'POST'], url: '/api/auth/*', handler: forward });

    // RFC 9728: the protected resource /mcp (served by the MCP plugin's onRequest hook).
    scope.get('/.well-known/oauth-protected-resource', forward);
    scope.get('/.well-known/oauth-protected-resource/mcp', forward);

    // RFC 8414: the issuer is <PUBLIC_URL>/api/auth, so its metadata lives at the
    // path-inserted URL; the root URL is served too, for clients that only try that.
    const metadata = async (request: FastifyRequest, reply: FastifyReply) =>
      sendFetchResponse(reply, await oauthProviderAuthServerMetadata(getAuth())(toFetchRequest(request)));

    scope.get('/.well-known/oauth-authorization-server', metadata);
    scope.get('/.well-known/oauth-authorization-server/api/auth', metadata);
  });
}
