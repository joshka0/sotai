import assert from 'node:assert/strict';
import { captureSessionOwner, cookieWriteHeaders } from '../principal-fixture.ts';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { Stack } from './stack.ts';
import { sha } from './evidence.ts';

export const PASSWORD = 'Removal-local-password-357!';

export const SCIM = 'removal-gate-local-scim-only';

export const issuer = 'http://127.0.0.1:8198';

export const object = (value: unknown) => z.record(z.string(), z.unknown()).parse(value);

export const field = (value: unknown, name: string) => z.string().min(1).parse(object(value)[name]);

export interface Auth {
  cookie?: string;
  token?: string;
}

export interface Actor {
  id: string;
  email: string;
  name: string;
  cookie: string;
}

export interface Wire {
  status: number;
  body: unknown;
  text: string;
  headers: Headers;
}

export function cookie(headers: Headers) {
  return headers
    .getSetCookie()
    .map((raw) => raw.split(';')[0])
    .join('; ');
}

export function ok(wire: Wire, label: string) {
  assert.ok(wire.status >= 200 && wire.status < 300, `${label}: status ${wire.status}`);

  return wire.body;
}

export class API {
  constructor(
    readonly stack: Stack,
    readonly folder: string,
  ) {}
  // Fixture setup only, never a case under test: honour the product's rate limiter
  // (X-Retry-After, in seconds) instead of failing, so one invocation can run every case.
  async setupRequest(route: string, method = 'GET', body?: unknown, auth: Auth = {}): Promise<Wire> {
    for (let attempt = 0; ; attempt++) {
      const wire = await this.http(route, method, body, auth);

      if (wire.status !== 429 || attempt === 3) return wire;
      const seconds = Number(wire.headers.get('x-retry-after') ?? wire.headers.get('retry-after') ?? 10);
      await new Promise((resolve) => setTimeout(resolve, Math.min(Math.max(seconds, 1), 70) * 1000));
    }
  }
  async http(route: string, method = 'GET', body?: unknown, auth: Auth = {}): Promise<Wire> {
    const url = new URL(route, this.stack.base);
    assert.ok([this.stack.base, issuer].includes(url.origin), 'request left the private fixture');
    const headers: Record<string, string> = { Origin: this.stack.base, Accept: 'application/json, text/event-stream' };

    if (auth.cookie && url.origin === this.stack.base) headers.Cookie = auth.cookie;

    if (auth.token) headers.Authorization = `Bearer ${auth.token}`;

    if (url.origin === this.stack.base) Object.assign(headers, cookieWriteHeaders(auth.cookie ?? '', method, Boolean(auth.token)));

    if (body !== undefined) headers['Content-Type'] = body instanceof URLSearchParams ? 'application/x-www-form-urlencoded' : 'application/json';

    const response = await fetch(url, {
      method,
      headers,
      redirect: 'manual',
      body: body === undefined ? undefined : body instanceof URLSearchParams ? body.toString() : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });

    const text = await response.text();
    let parsed: unknown = null;

    try {
      parsed = JSON.parse(text);
    } catch {}

    if (url.origin === this.stack.base && url.pathname.startsWith('/api/auth/') && response.ok) {
      const state = parsed && typeof parsed === 'object' ? object(parsed) : {};
      const user = state.user && typeof state.user === 'object' ? object(state.user) : {};
      captureSessionOwner(auth.cookie ?? '', user.id);
      captureSessionOwner(cookie(response.headers), user.id);
    }

    const label = url.pathname.replace(/(\/api\/invite\/)[^/]+/, '$1[redacted]');
    fs.appendFileSync(path.join(this.folder, 'http.jsonl'), JSON.stringify({ path: label, method, status: response.status, hash: sha(text) }) + '\n');

    return { status: response.status, body: parsed, text, headers: response.headers };
  }
  async session(auth: Auth) {
    return this.http('/api/auth/state', 'GET', undefined, auth);
  }
  async actor(wire: Wire): Promise<Actor> {
    ok(wire, 'sign-in');
    const sessionCookie = cookie(wire.headers);
    assert.ok(sessionCookie, 'sign-in cookie missing');
    const state = object(ok(await this.session({ cookie: sessionCookie }), 'session'));
    const user = object(state.user);

    return { id: field(user, 'id'), email: field(user, 'email'), name: field(user, 'name'), cookie: sessionCookie };
  }
  async bootstrap() {
    return this.actor(
      await this.http('/api/auth/sign-up/email', 'POST', { email: 'bootstrap@example.com', name: 'Removal administrator', password: PASSWORD }),
    );
  }
  async invite(admin: Actor, label: string, isAdmin = false) {
    const email = `${label}@example.com`;
    // Invites always create a non-admin; an admin fixture is promoted after acceptance.
    const invitation = ok(await this.http('/api/invites', 'POST', { email, grants: [] }, { cookie: admin.cookie }), 'invite');
    const token = new URL(field(invitation, 'url'), this.stack.base).pathname.split('/').at(-1);
    assert.ok(token);
    const actor = await this.actor(await this.http(`/api/invite/${token}/accept`, 'POST', { email, name: label, password: PASSWORD }));

    if (isAdmin) ok(await this.http(`/api/users/${actor.id}`, 'PATCH', { isAdmin: true }, { cookie: admin.cookie }), 'promote admin fixture');

    return actor;
  }
  async pat(actor: Actor) {
    return field(ok(await this.http('/api/me/tokens', 'POST', { name: 'Removal gate', scopes: ['read', 'write'] }, { cookie: actor.cookie }), 'PAT'), 'token');
  }
  async login(email: string) {
    return this.http('/api/auth/sign-in/email', 'POST', { email, password: PASSWORD });
  }
  async sso(email: string) {
    ok(await this.http(`${issuer}/control`, 'POST', { email, tenant: 'gate-tenant', mode: 'valid' }), 'issuer control');
    let cookies = '';
    const body = { provider: 'entra', callbackURL: `${this.stack.base}/`, errorCallbackURL: `${this.stack.base}/?ssoError=1` };
    let start = await this.http('/api/auth/sign-in/social', 'POST', body);
    const deadline = Date.now() + 60000;

    while (start.status === 429 && Date.now() < deadline) {
      const seconds = Number(start.headers.get('retry-after'));
      const wait = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 1000;
      await delay(Math.min(wait, deadline - Date.now()));
      start = await this.http('/api/auth/sign-in/social', 'POST', body);
    }

    if (start.status === 429) throw new Error('OIDC fixture remained throttled for 60 seconds');
    let url = field(ok(start, 'start OIDC'), 'url');
    cookies = cookie(start.headers);
    let reached = false;

    for (let n = 0; n < 8; n++) {
      const target = new URL(url, this.stack.base);

      if (target.origin === this.stack.base && !target.pathname.startsWith('/api/auth/')) break;

      if (target.origin === this.stack.base) reached = true;
      const response = await this.http(target.href, 'GET', undefined, { cookie: cookies });

      if (target.origin === this.stack.base) {
        const added = cookie(response.headers);

        if (added) cookies = [cookies, added].filter(Boolean).join('; ');
      }

      const location = response.headers.get('location');

      if (!location) break;
      url = new URL(location, target).href;
    }

    assert.ok(reached, 'OIDC callback was not reached');
    const stats = object(ok(await this.http(`${issuer}/stats`), 'OIDC stats'));
    assert.ok(z.number().parse(stats.tokenRequests) > 0, 'OIDC code was not exchanged');

    return { cookie: cookies, state: await this.session({ cookie: cookies }) };
  }
  async oidcActor(email: string): Promise<Actor> {
    const result = await this.sso(email);
    const user = object(object(ok(result.state, 'OIDC session')).user);

    return { id: field(user, 'id'), email: field(user, 'email'), name: field(user, 'name'), cookie: result.cookie };
  }
  async oauthConsent(actor: Actor) {
    const metadata = ok(await this.http('/.well-known/oauth-authorization-server'), 'OAuth discovery');

    const registered = ok(
      await this.setupRequest(field(metadata, 'registration_endpoint'), 'POST', {
        client_name: 'Removal client',
        redirect_uris: [`${this.stack.base}/gate-callback`],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      }),
      'OAuth registration',
    );

    const clientId = field(registered, 'client_id');
    const verifier = randomBytes(32).toString('base64url');
    const state = randomBytes(12).toString('hex');

    const query = new URLSearchParams({
      client_id: clientId,
      redirect_uri: `${this.stack.base}/gate-callback`,
      response_type: 'code',
      scope: 'read write',
      resource: `${this.stack.base}/mcp`,
      state,
      code_challenge_method: 'S256',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    });

    const authorization = await this.http(`${field(metadata, 'authorization_endpoint')}?${query}`, 'GET', undefined, { cookie: actor.cookie });
    const consentURL = authorization.headers.get('location') ?? field(authorization.body, 'url');

    return {
      clientId,
      verifier,
      state,
      endpoint: field(metadata, 'token_endpoint'),
      body: { accept: true, oauth_query: new URL(consentURL, this.stack.base).search.slice(1) },
    };
  }
  async oauth(actor: Actor) {
    const { clientId, verifier, state, endpoint, body } = await this.oauthConsent(actor);
    const approved = await this.http('/api/auth/oauth2/consent', 'POST', body, { cookie: actor.cookie });
    const redirect = approved.headers.get('location') ?? z.string().parse(object(approved.body).redirect_uri ?? object(approved.body).url);
    const callback = new URL(redirect);
    assert.equal(callback.searchParams.get('state'), state);
    const code = z.string().parse(callback.searchParams.get('code'));

    const issued = ok(
      await this.http(
        endpoint,
        'POST',
        new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: clientId,
          code,
          code_verifier: verifier,
          redirect_uri: `${this.stack.base}/gate-callback`,
          resource: `${this.stack.base}/mcp`,
        }),
      ),
      'OAuth token exchange',
    );

    return { clientId, endpoint, access: field(issued, 'access_token'), refresh: field(issued, 'refresh_token') };
  }
  async mcp(token: string) {
    return this.http(
      '/mcp',
      'POST',
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'removal-gate', version: '1' } },
      },
      { token },
    );
  }
  async remove(actor: Actor, target: string, mode: 'admin' | 'scim', confirm = false) {
    return this.http(
      mode === 'admin' ? `/api/users/${target}` : `/scim/v2/Users/${target}`,
      'DELETE',
      mode === 'admin' ? { confirmSelfRemoval: confirm } : undefined,
      mode === 'admin' ? { cookie: actor.cookie } : { token: SCIM },
    );
  }
}
