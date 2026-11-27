import assert from 'node:assert/strict';
import { captureSessionOwner, cookieWriteHeaders } from '../principal-fixture.ts';
import { createHash, randomBytes } from 'node:crypto';
import { base, issuer, control, bootstrapEmail, password, tenant, routes, fields, consent, ssoBody } from './api.js';

export * from './api.js';

export interface Wire { status: number; headers: Headers; body: any; text: string }

export interface Actor { id: string; email: string; cookie: string }

export type Auth = { cookie?: string; token?: string; origin?: string };

export class Browser {
  cookies = new Map<string, string>();
  get cookie() { return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '); }
  take(headers: Headers) {
    for (const raw of headers.getSetCookie()) {
      const [pair] = raw.split(';');
      const eq = pair.indexOf('=');

      if (eq > 0) this.cookies.set(pair.slice(0, eq), pair.slice(eq + 1));
    }
  }
}

export async function http(path: string, method = 'GET', body?: unknown, auth: Auth = {}, browser?: Browser): Promise<Wire> {
  const url = new URL(path, base);
  // Follow redirects explicitly so credentials never leave their origin.
  const headers: Record<string, string> = { Origin: auth.origin ?? base, Accept: 'application/json, text/event-stream' };

  if (auth.cookie || (browser?.cookie && url.origin === base)) headers.Cookie = auth.cookie ?? browser!.cookie;

  if (auth.token) headers.Authorization = `Bearer ${auth.token}`;

  if (url.origin === base) Object.assign(headers, cookieWriteHeaders(headers.Cookie ?? '', method, Boolean(auth.token)));

  if (body !== undefined) headers['Content-Type'] = body instanceof URLSearchParams ? 'application/x-www-form-urlencoded' : 'application/json';

  const response = await fetch(url, { method, headers, redirect: 'manual',
    body: body === undefined ? undefined : body instanceof URLSearchParams ? body.toString() : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000) });

  if (url.origin === base) browser?.take(response.headers);
  const text = await response.text();
  let parsed: any = null;

  try { parsed = JSON.parse(text); } catch { /* HTML consent and redirects have no JSON body. */ }

  if (url.origin === base && url.pathname.startsWith('/api/auth/') && response.ok) {
    captureSessionOwner(headers.Cookie ?? '', parsed?.user?.id);
    captureSessionOwner(browser?.cookie ?? response.headers.getSetCookie().map(raw => raw.split(';')[0]).join('; '), parsed?.user?.id);
  }

  return { status: response.status, headers: response.headers, body: parsed, text };
}

export function success(r: Wire, label: string) {
  assert.ok(r.status >= 200 && r.status < 300, `${label}: expected 2xx, got ${r.status}`);

  return r;
}

export function refused(r: Wire, statuses = [400, 401, 403, 409, 410, 422]) {
  assert.ok(statuses.includes(r.status), `expected policy refusal (${statuses.join('/')}), got ${r.status}`);
}

export function field(value: any, name: string): string {
  assert.equal(typeof value?.[name], 'string', `adapter field ${name} must be a string`);
  assert.ok(value[name].length > 0, `adapter field ${name} must be nonempty`);

  return value[name];
}

export function array(value: any, name: string): any[] {
  assert.ok(Array.isArray(value?.[name]), `adapter field ${name} must be an array`);

  return value[name];
}

export async function reset(options: { bootstrap?: boolean; https?: boolean; shortSession?: boolean; keepDatabase?: boolean } = {}) {
  const r = await fetch(`${control}/reset`, { method: 'POST', body: JSON.stringify(options), signal: AbortSignal.timeout(80_000) });
  assert.equal(r.status, 200, `instance reset failed: ${(await r.text()).slice(0, 300)}`);
}

export async function signup(email: string, pwd = password) {
  const browser = new Browser();
  const r = await http(routes.signup, 'POST', { email, password: pwd, name: 'Gate User' }, {}, browser);

  return { r, browser };
}

export async function login(email: string, pwd = password, origin?: string) {
  const browser = new Browser();
  const r = await http(routes.login, 'POST', { email, password: pwd }, { origin }, browser);

  return { r, browser };
}

export async function admin(): Promise<Actor> {
  const { r, browser } = await signup(bootstrapEmail);
  success(r, 'bootstrap fixture sign-up');
  assert.ok(browser.cookie, 'bootstrap fixture must set a session cookie');
  const users = await listUsers(browser.cookie);
  const self = users.find(u => u.email === bootstrapEmail);
  assert.ok(self?.isAdmin === true, 'bootstrap account must be an instance admin');
  const id = field(self, 'id'); captureSessionOwner(browser.cookie, id);

  return { id, email: bootstrapEmail, cookie: browser.cookie };
}

export async function listUsers(cookie: string) {
  return array(success(await http(routes.users, 'GET', undefined, { cookie }), 'observe users').body, 'users');
}

export async function invite(cookie: string, email: string, extra: Record<string, unknown> = {}) {
  const { expiresAt, ...rest } = extra;

  const r = success(await http(routes.invites, 'POST', {
    email, memberships: [], isAdmin: false, maxUses: 1, ...rest,
    ...(expiresAt ? { [fields.inviteExpiry]: expiresAt } : {}),
  }, { cookie }), 'create invitation');

  // Invite creation returns {id,url,expiresAt}; the final URL segment is its secret.
  const url = new URL(field(r.body, 'url'), base);
  const token = url.pathname.split('/').at(-1)!;
  assert.ok(token, 'invitation URL must have a token');

  return { id: field(r.body, 'id'), token, expiresAt: r.body[fields.inviteExpiry] };
}

export async function accept(token: string, email: string) {
  const browser = new Browser();
  const r = await http(routes.acceptInvite(token), 'POST', { email, password, name: 'Invited User' }, {}, browser);

  return { r, browser };
}

export async function member(a: Actor, email = 'member@example.com', isAdmin = false): Promise<Actor> {
  const invitation = await invite(a.cookie, email, { isAdmin });
  const { r, browser } = await accept(invitation.token, email);
  success(r, 'accept fixture invitation');
  assert.ok(browser.cookie, 'invitation acceptance must set a session cookie');
  const user = (await listUsers(a.cookie)).find(u => u.email === email);
  assert.ok(user, 'invited user must exist');
  const id = field(user, 'id'); captureSessionOwner(browser.cookie, id);

  return { id, email, cookie: browser.cookie };
}

export async function updateUser(a: Actor, id: string, patch: object) {
  return http(`${routes.users}/${id}`, 'PATCH', patch, { cookie: a.cookie });
}

export async function token(cookie: string, scopes = ['read', 'write']) {
  const r = success(await http(routes.tokens, 'POST', { name: 'Gate token', scopes }, { cookie }), 'create PAT');

  return { id: field(r.body, 'id'), secret: field(r.body, 'token'), response: r };
}

export async function tokens(cookie: string) {
  return array(success(await http(routes.tokens, 'GET', undefined, { cookie }), 'observe PATs').body, 'tokens');
}

export async function protectedOK(auth: Auth) {
  success(await http(routes.protected[0], 'GET', undefined, auth), 'protected API control');
}

export async function noProtected(auth: Auth) {
  for (const path of routes.protected) assert.equal((await http(path, 'GET', undefined, auth)).status, 401, `401 required on ${path}`);
}

export function stableUsers(users: any[]) {
  // Compare only public account state; last-seen bookkeeping is not account linking.
  return users.map(({ id, email, name, isAdmin, disabled }) => ({ id, email, name, isAdmin, disabled })).sort((a, b) => a.email.localeCompare(b.email));
}

export async function sso(email: string, mode = 'valid', tid = tenant) {
  success(await http(`${issuer}/control`, 'POST', { email, mode, tenant: tid }), 'configure OIDC mock');
  const browser = new Browser();
  const start = await http(routes.sso, 'POST', ssoBody(), {}, browser);
  success(start, 'start SSO');
  let url = field(start.body, 'url');
  assert.equal(new URL(url).origin, issuer, 'SSO must use the configured mock issuer');
  let last = start;
  let reachedCallback = false;

  for (let i = 0; i < 8; i++) {
    const target = new URL(url, base);
    assert.ok([base, issuer].includes(target.origin), 'SSO redirect left the local fixture');

    if (target.origin === base && !target.pathname.startsWith('/api/auth/')) break;

    if (target.origin === base) reachedCallback = true;
    last = await http(target.href, 'GET', undefined, {}, browser);
    const location = last.headers.get('location');

    if (!location) break;
    url = new URL(location, target).href;
  }

  assert.ok(reachedCallback, 'SSO must reach the application callback');
  const stats = success(await http(`${issuer}/stats`), 'OIDC mock statistics').body;
  assert.ok(stats.tokenRequests > 0, 'SSO must exchange an authorization code at the issuer');

  return { browser, last, url, stats };
}

export async function ssoDenied(result: Awaited<ReturnType<typeof sso>>) {
  const { last, url, browser } = result;
  const query = new URL(url, base).searchParams;
  const visibleError = last.status >= 400 || query.has('error') || query.has('ssoError') || Boolean(last.body?.error);
  assert.ok(visibleError, 'SSO refusal must return a visible error');
  await noProtected({ cookie: browser.cookie });
}

export async function discovery() {
  const resource = success(await http('/.well-known/oauth-protected-resource'), 'resource discovery').body;
  const server = success(await http('/.well-known/oauth-authorization-server'), 'authorization discovery').body;

  return { resource, server };
}

export const redirectUri = 'http://127.0.0.1:4882/callback'; // No listener: capture redirects without following them.

export async function oauthClient() {
  const { server } = await discovery();
  const registration = field(server, 'registration_endpoint');
  assert.equal(new URL(registration).origin, base, 'registration endpoint must be local');

  const r = success(await http(registration, 'POST', {
    client_name: 'Gate MCP client', redirect_uris: [redirectUri],
    grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none',
  }), 'dynamic client registration');

  return { server, clientId: field(r.body, 'client_id') };
}

export function authzUrl(client: Awaited<ReturnType<typeof oauthClient>>, pkce: 'S256' | 'plain' | 'none' = 'S256') {
  const verifier = randomBytes(32).toString('base64url');
  const state = randomBytes(20).toString('hex');
  const url = new URL(field(client.server, 'authorization_endpoint'));
  assert.equal(url.origin, base, 'authorization endpoint must be local');

  const q: Record<string, string> = { client_id: client.clientId, redirect_uri: redirectUri,
    response_type: 'code', scope: 'read write', resource: `${base}/mcp`, state };

  if (pkce !== 'none') Object.assign(q, { code_challenge_method: pkce,
    code_challenge: pkce === 'S256' ? createHash('sha256').update(verifier).digest('base64url') : verifier });
  url.search = new URLSearchParams(q).toString();

  return { url: url.href, verifier, state };
}

// Better Auth OAuth-provider consent redirects to a page with consent_code.
// The tests never depend on HTML wording. The adapter is the only alignment point
// if Sotai serves a form instead. A code-bearing callback is never consent.
// Better Auth answers a fetch/JSON authorize request with 200 and
// {"redirect": true, "url": "..."} instead of a 302 Location. Both forms mean
// the same redirect, so the gate accepts both and parses the target one way.
// A 200 without redirect:true, or a 3xx other than 302/303, is not a redirect.
export function authorizeRedirect(r: Wire, from = base): URL | undefined {
  if ([302, 303].includes(r.status)) {
    const location = r.headers.get('location');

    return location ? new URL(location, from) : undefined;
  }

  if (r.status === 200 && r.body?.redirect === true && typeof r.body.url === 'string') return new URL(r.body.url, from);

  return undefined;
}

export async function consentRequest(client: Awaited<ReturnType<typeof oauthClient>>, authz: ReturnType<typeof authzUrl>, cookie: string) {
  const r = await http(authz.url, 'GET', undefined, { cookie });
  // A 302/303 carries the field in the Location query. A JSON body carries it as
  // r.body[consent.codeField], as the adapter defines it (for example `url`).
  const location = [302, 303].includes(r.status) ? r.headers.get('location') : null;
  const consentCode = location ? new URL(location, base).searchParams.get(consent.codeField) : r.body?.[consent.codeField];
  assert.ok(typeof consentCode === 'string' && consentCode.length > 0, 'consent must expose consent_code to its signed-in page (align api.ts)');

  return consent.body(consentCode);
}

export async function approve(body: object, auth: Auth) {
  return http(routes.consent, 'POST', body, auth);
}

export function codeFrom(r: Wire, state: string) {
  const target = consent.redirect(r);
  assert.equal(typeof target, 'string', 'consent must return a redirect URL');
  const url = new URL(target);
  assert.equal(url.origin + url.pathname, redirectUri, 'OAuth redirect URI must match');
  assert.ok(url.searchParams.get('state') === state, 'OAuth state must round-trip');
  assert.ok(!url.searchParams.has('error'), 'OAuth consent must not return an error');

  return field(Object.fromEntries(url.searchParams), 'code');
}

export async function exchange(client: Awaited<ReturnType<typeof oauthClient>>, code: string, verifier: string) {
  return http(field(client.server, 'token_endpoint'), 'POST', new URLSearchParams({ grant_type: 'authorization_code',
    client_id: client.clientId, code, code_verifier: verifier, redirect_uri: redirectUri, resource: `${base}/mcp` }));
}

export async function grant(actor: Actor) {
  const client = await oauthClient();
  const authz = authzUrl(client);
  const consent = await consentRequest(client, authz, actor.cookie);
  const approved = await approve(consent, { cookie: actor.cookie });
  const code = codeFrom(approved, authz.state);
  const issued = success(await exchange(client, code, authz.verifier), 'exchange OAuth code');

  return { client, access: field(issued.body, 'access_token'), refresh: field(issued.body, 'refresh_token') };
}

export async function refresh(g: Awaited<ReturnType<typeof grant>>, value = g.refresh) {
  return http(field(g.client.server, 'token_endpoint'), 'POST', new URLSearchParams({
    grant_type: 'refresh_token', client_id: g.client.clientId, refresh_token: value, resource: `${base}/mcp`,
  }));
}

export async function mcp(auth: Auth) {
  // A real MCP initialize request, rather than a GET that may fail for routing reasons.
  return http(routes.mcp, 'POST', { jsonrpc: '2.0', id: 1, method: 'initialize',
    params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'auth-gate', version: '1' } } }, auth);
}

// Rule 30: only a space creator (the admin here) creates the space. The member,
// when given, then receives an explicit grant on it from that creator.
export async function socketPage(creator: Actor, member?: { actor: Actor; role: 'viewer' | 'commenter' | 'editor' | 'manager' }) {
  const space = success(await http(routes.spaces, 'POST', { name: 'Gate Space' }, { cookie: creator.cookie }), 'create socket space').body;
  const page = success(await http(routes.pages, 'POST', { space: field(space, 'slug'), parentPath: '', title: 'Gate page' }, { cookie: creator.cookie }), 'create socket page').body;

  if (member) success(await http(routes.grant(field(space, 'id'), member.actor.id), 'PUT', { role: member.role }, { cookie: creator.cookie }), `grant member ${member.role}`);

  return field(page, 'id');
}

export async function sessionPolicy(cookie: string) {
  const state = success(await http(routes.session, 'GET', undefined, { cookie }), 'SSO session').body;

  return { groups: state?.[fields.sessionGroups], grants: state?.[fields.sessionGrants] };
}

export async function invitationValid(token: string) {
  const body = success(await http(routes.inspectInvite(token)), 'inspect invitation').body;
  assert.equal(typeof body?.[fields.inviteValid], 'boolean', 'invitation inspection must expose validity');

  return body[fields.inviteValid] as boolean;
}
