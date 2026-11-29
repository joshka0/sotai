/**
 * Identity: the one place that turns a request into "who is calling, with
 * which credential". Every surface asks it, with the credentials that surface
 * accepts:
 *
 *   surface   accepts                                         never accepts
 *   rest      the session cookie, or a personal access token  an MCP OAuth token
 *   shareLinkRevoke  cookie, PAT, or MCP OAuth (DELETE /api/share-links/:id only)
 *   mcp       a personal access token, an MCP OAuth token,    the session cookie
 *             or an Entra delegated token from an allowed app
 *   socket    the session cookie                              any token
 *
 * /mcp also accepts a run grant (server/auth/runGrant.ts), the credential of one
 * assistant run. A grant is not an Identity: it has no agent principal, and it
 * acts through that run's tool handle (server/assistant/grantedRuns.ts). It is
 * recognized by its `run` claim and judged only there. Every other surface treats
 * it as an invalid token.
 *
 * An Authorization header is the whole credential when present: a request
 * that carries a token and a cookie is judged by the token alone, and an
 * invalid token is refused rather than replaced by the cookie. So a token
 * never gains a cookie's rights, and a cookie never widens a token.
 *
 * A disabled user and the built-in system user (the public visitor) have no
 * identity, whatever the credential.
 *
 * The module is a plain set of functions over a small interface (Identity,
 * resolveIdentity) so that it can become an Effect service without changing
 * its callers.
 */
import type { IncomingHttpHeaders } from 'node:http';
import type { PoolClient } from 'pg';
import { bindWriteCredential } from './writeCredential.js';
import { lockRegistrationGrant } from './oauthRegistration.js';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { ApiTokenScope, User } from '../../shared/contracts.js';
import { setSentryUser } from '../sentry.js';
import { authConfig } from './config.js';
import { getAuth, MCP_ACCESS_TOKEN_PREFIX, PAT_PREFIX } from './betterAuth.js';
import { recheckDelegatedToken, verifyDelegatedToken, type DelegatedGrant } from './entraDelegated.js';
import { isRunGrantShaped } from './runGrant.js';
import { findUserById, userFromAuthRecord } from './store.js';
import { personalTokenScopes, verifyPersonalToken } from './tokens.js';
import { queryOne } from '../db/pool.js';
import * as authorization from '../authorization/store.js';
import { attach } from '../authorization/identity.js';
import { snapshot } from '../authz/replay.js';
import { actorOwner, active } from '../authz/subjects.js';
import { assertExpectedPrincipal, httpWritePrecondition, type WritePrecondition } from './expectedPrincipal.js';

export type CredentialKind = 'session' | 'personalToken' | 'mcpOAuth' | 'entraDelegated';

export type Surface = 'rest' | 'mcp' | 'socket' | 'shareLinkRevoke';

export interface Identity {
  user: User;
  kind: CredentialKind;
  /**
   * The rights a token was given. Undefined for a session: a browser session is
   * never scoped. Route guards read it through request.tokenScopes.
   */
  scopes?: ApiTokenScope[];
  /** The session token (session), the token id (personalToken), the OAuth client id (mcpOAuth), or `entra:<app>:<user>` (entraDelegated). */
  credentialId: string;
}

const delegatedGrants = new WeakMap<Identity, DelegatedGrant>();

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by requireIdentity on the protected scope (or resolved ad hoc by a public route that accepts a session). */
    authUser: User | null;
    /** undefined = cookie session (full rights of the user); an array = a token with exactly these scopes. */
    tokenScopes?: ApiTokenScope[];
    identity: Identity | null;
  }
}

export type HeaderSource = IncomingHttpHeaders | Headers;

function header(headers: HeaderSource, name: string): string | undefined {
  if (headers instanceof Headers) return headers.get(name) ?? undefined;
  const value = headers[name];

  return Array.isArray(value) ? value[0] : value;
}

function bearerToken(headers: HeaderSource): string | null | undefined {
  const value = header(headers, 'authorization');

  if (value === undefined) return undefined;
  const match = /^Bearer\s+(\S+)\s*$/i.exec(value);

  // Present but not a usable bearer token: the request is refused, the cookie is not consulted.
  return match ? match[1] : null;
}

/** The bearer token of `headers` when it is shaped as a run grant. */
export function runGrantBearer(headers: HeaderSource): string | null {
  const token = bearerToken(headers);

  return token && isRunGrantShaped(token) ? token : null;
}

function isActivePerson(user: User): boolean {
  return !user.disabled && !user.isSystem;
}

async function sessionIdentity(headers: HeaderSource): Promise<Identity | null> {
  const cookie = header(headers, 'cookie');

  if (!cookie) return null;

  const result = await getAuth().api.getSession({
    headers: new Headers({ cookie }),
    query: { disableCookieCache: true, disableRefresh: true },
  });

  if (!result) return null;
  const user = userFromAuthRecord(result.user);

  if (!isActivePerson(user)) return null;

  return { user, kind: 'session', credentialId: result.session.token };
}

async function mcpOAuthIdentity(token: string, precondition?: WritePrecondition): Promise<Identity | null> {
  const grant = await getAuth().api.sotaiVerifyMcpAccessToken({ body: { token } });

  if (!grant) return null;
  const user = await findUserById(grant.userId);

  if (!user || !isActivePerson(user)) return null;
  assertExpectedPrincipal(precondition, { kind: 'credential', userId: user.id });
  const credentialId = `oauth:${grant.connectionId}`;

  const scopes = await authorization.transaction(async () => {
    const client = authorization.transactionClient();

    if (!client) throw new Error('OAuth registration requires a transaction');
    const current = await lockRegistrationGrant(client, token, grant);

    if (!current) return null;
    const granted = (['read', 'write'] as const).filter(scope => current.scopes.includes(scope));

    if (granted.length === 0) return null;

    if (await authorization.id('agent', credentialId) !== authorization.UNKNOWN) return granted;
    const nat = await authorization.fresh('agent');
    await authorization.apply({ $: 'Person', id: await authorization.id('user', user.id) }, { $: 'CreateAgent', maximum: granted.includes('write') ? 3 : 1, scopes: { $: 'None' } });
    await authorization.bind('agent', credentialId, nat);

    return granted;
  });

  return scopes ? { user, kind: 'mcpOAuth', scopes, credentialId } : null;
}

/**
 * An Entra access token for Sotai's API from an allowed app. Each app and person
 * gets one agent principal with the editor ceiling (3); each call is limited by
 * the scopes of its own token, so a person who switches between Folio.Read and
 * Folio.Write gets exactly what each token grants, and never more than the person.
 */
async function entraDelegatedIdentity(token: string, precondition?: WritePrecondition): Promise<Identity | null> {
  const grant = await verifyDelegatedToken(token, authConfig().entra);

  if (!grant) return null;
  const user = await findUserById(grant.userId);

  if (!user || !isActivePerson(user)) return null;
  assertExpectedPrincipal(precondition, { kind: 'credential', userId: user.id });
  const credentialId = `entra:${grant.clientId}:${user.id}`;
  await authorization.transaction(async () => {
    if (await authorization.id('agent', credentialId) !== authorization.UNKNOWN) return;
    const nat = await authorization.fresh('agent');
    await authorization.apply({ $: 'Person', id: await authorization.id('user', user.id) }, { $: 'CreateAgent', maximum: 3, scopes: { $: 'None' } });
    await authorization.bind('agent', credentialId, nat);
  });

  const identity: Identity = { user, kind: 'entraDelegated', scopes: grant.scopes, credentialId };
  delegatedGrants.set(identity, grant);

  return identity;
}

async function personalTokenIdentity(token: string, precondition?: WritePrecondition): Promise<Identity | null> {
  const verified = await verifyPersonalToken(token, precondition
    ? userId => assertExpectedPrincipal(precondition, { kind: 'credential', userId })
    : undefined);

  if (!verified || !isActivePerson(verified.user)) return null;

  return { user: verified.user, kind: 'personalToken', scopes: verified.scopes, credentialId: verified.tokenId };
}

/** Who is calling on `surface`, or null (no credential, an invalid one, or one this surface does not accept). */
async function credentialIdentity(headers: HeaderSource, surface: Surface, precondition?: WritePrecondition): Promise<Identity | null> {
  const token = bearerToken(headers);

  if (token === null) return null;

  if (surface === 'socket') return token === undefined ? sessionIdentity(headers) : null;

  if (token !== undefined) {
    if (token.startsWith(PAT_PREFIX)) return personalTokenIdentity(token, precondition);

    if ((surface === 'mcp' || surface === 'shareLinkRevoke') && token.startsWith(MCP_ACCESS_TOKEN_PREFIX)) return mcpOAuthIdentity(token, precondition);

    if (surface === 'mcp' && !token.startsWith(MCP_ACCESS_TOKEN_PREFIX) && !isRunGrantShaped(token)) return entraDelegatedIdentity(token, precondition);

    return null;
  }

  return surface === 'rest' || surface === 'shareLinkRevoke' ? sessionIdentity(headers) : null;
}

export async function resolveIdentity(headers: HeaderSource, surface: Surface, precondition?: WritePrecondition): Promise<Identity | null> {
  await authorization.refresh();
  const identity = await credentialIdentity(headers, surface, precondition);

  if (!identity || !(await stillActive(identity))) return null;
  assertExpectedPrincipal(precondition, { kind: identity.kind === 'session' ? 'session' : 'credential', userId: identity.user.id });
  await attach(identity, '/');
  bindWriteCredential(identity);

  return identity;
}

/**
 * Whether the raw credential behind `identity` is still valid and grants
 * `scope`: the same checks as resolution, read-only. A session must still
 * exist and not have expired; a session is never scoped. No use is recorded,
 * so this takes no row lock and can run under the authorization queue.
 */
export async function credentialStillValid(headers: HeaderSource, identity: Identity, scope: ApiTokenScope): Promise<boolean> {
  const token = bearerToken(headers);

  if (identity.kind === 'session') {
    if (token !== undefined) return false;

    return !!(await queryOne('SELECT 1 FROM sessions WHERE token = $1 AND user_id = $2 AND expires_at > clock_timestamp()', [identity.credentialId, identity.user.id]));
  }

  if (typeof token !== 'string') return false;

  if (identity.kind === 'personalToken') {
    if (!token.startsWith(PAT_PREFIX)) return false;

    return (await personalTokenScopes(token, identity.credentialId, identity.user.id))?.includes(scope) ?? false;
  }

  if (identity.kind === 'mcpOAuth') {
    if (!token.startsWith(MCP_ACCESS_TOKEN_PREFIX)) return false;
    const grant = await getAuth().api.sotaiVerifyMcpAccessToken({ body: { token } });

    return !!grant && grant.userId === identity.user.id && `oauth:${grant.connectionId}` === identity.credentialId && grant.scopes.includes(scope);
  }

  if (identity.kind === 'entraDelegated') {
    if (token.startsWith(PAT_PREFIX) || token.startsWith(MCP_ACCESS_TOKEN_PREFIX)) return false;
    const verified = delegatedGrants.get(identity);

    if (!verified) return false;
    const grant = await recheckDelegatedToken(token, verified, authConfig().entra);

    return !!grant && grant.userId === identity.user.id && `entra:${grant.clientId}:${grant.userId}` === identity.credentialId && grant.scopes.includes(scope);
  }

  return false;
}

/**
 * The kernel facts of a resolved identity: an active user and, for a token, a
 * credential that was not revoked. Inside an authorization transaction it reads
 * that transaction's state, so a revocation cannot slip past it.
 */
export async function stillActive(identity: Identity, client?: PoolClient): Promise<boolean> {
  const state = client ? await authorization.currentForAdmission(client) : await authorization.current();
  const facts = snapshot(state.state);

  if (!active(facts, state.ids.find(id => id.kind === 'user' && id.id === identity.user.id)?.nat ?? authorization.UNKNOWN)) return false;

  return identity.kind === 'session' || actorOwner(facts, { $: 'Token', id: state.ids.find(id => id.kind === 'agent' && id.id === identity.credentialId)?.nat ?? authorization.UNKNOWN }).$ !== 'None';
}

/**
 * The initiating credential of a request, checked again where its work is
 * admitted: an active user, a credential that was not revoked, ended or
 * expired, and `scope` for a token. Call it inside the authorization
 * transaction that publishes.
 */
export async function credentialHolds(headers: HeaderSource, identity: Identity, scope: ApiTokenScope, client?: PoolClient): Promise<boolean> {
  return (await stillActive(identity, client)) && credentialStillValid(headers, identity, scope);
}

async function applyIdentity(request: FastifyRequest, identity: Identity): Promise<void> {
  await attach(identity, request.url);
  request.identity = identity;
  request.authUser = identity.user;
  request.tokenScopes = identity.scopes;
  setSentryUser(identity.user.id);
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF: a state-changing request authenticated by the session cookie must come
 * from PUBLIC_URL. Browsers send Origin on every cross-origin request that
 * changes state, so an Origin (or, without one, a Referer) from anywhere else
 * is refused. A request without either cannot come from another site's page.
 * Token requests are not affected: a browser never attaches a token by itself.
 */
export function isCrossOriginCookieWrite(request: FastifyRequest, identity: Identity): boolean {
  if (identity.kind !== 'session' || SAFE_METHODS.has(request.method)) return false;
  const expected = authConfig().publicOrigin;
  const origin = header(request.headers, 'origin');

  if (origin !== undefined) return origin !== expected;
  const referer = header(request.headers, 'referer');

  if (referer === undefined) return false;

  try {
    return new URL(referer).origin !== expected;
  } catch {
    return true;
  }
}

/**
 * The blanket guard of the protected route scope (index.ts): 401 without an
 * identity, 403 for a cross-origin cookie write, otherwise request.authUser and
 * request.tokenScopes are set for the route handlers.
 */
export async function requireIdentity(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  // Operator choice: MCP connections can revoke their owner's link within their ceiling.
  const surface = request.method === 'DELETE' && request.routeOptions.url === '/api/share-links/:id' ? 'shareLinkRevoke' : 'rest';
  const identity = await resolveIdentity(request.headers, surface, httpWritePrecondition(request));

  if (!identity) {
    reply.status(401).send({ error: 'authentication required' });

    return;
  }

  if (isCrossOriginCookieWrite(request, identity)) {
    reply.status(403).send({ error: 'cross-origin request refused' });

    return;
  }

  await applyIdentity(request, identity);
}

/**
 * For a public route that also serves a signed-in caller (form submission,
 * /files with or without a share link, /api/auth/state): the identity, or null
 * for an anonymous caller. A cross-origin cookie write is treated as anonymous.
 */
export async function optionalIdentity(request: FastifyRequest): Promise<Identity | null> {
  const identity = await resolveIdentity(request.headers, 'rest', httpWritePrecondition(request));

  if (!identity || isCrossOriginCookieWrite(request, identity)) return null;
  await applyIdentity(request, identity);

  return identity;
}
