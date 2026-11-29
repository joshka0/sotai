import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import WebSocket from 'ws';
import { z } from 'zod';
import { World, type Actor } from '../entra/world.ts';
import { APP_ID, type FakeEntra } from '../entra/fakeEntra.ts';

export const CALLER = 'b1c62fb0-95e2-4bf6-bd04-e57de1023f69';

export const AUDIENCE = `api://${APP_ID}`;

export const ENV = { ENTRA_API_AUDIENCE: AUDIENCE, ENTRA_DELEGATED_CLIENT_IDS: CALLER };

export const object = (value: unknown) => z.record(z.string(), z.unknown()).parse(value);

export const field = (value: unknown, name: string) => z.string().min(1).parse(object(value)[name]);

export interface Auth { token?: string; cookie?: string }

export interface Wire { status: number; body: unknown; text: string }

export class HarnessError extends Error {}

export async function fixture<T>(label: string, run: () => Promise<T>): Promise<T> {
  try { return await run(); }
  catch (error) { throw new HarnessError(`${label}: ${error instanceof Error ? error.message : String(error)}`); }
}

export class Client {
  observations: { route: string; status: number; body: unknown }[] = [];
  constructor(readonly world: World, readonly fake: FakeEntra) {}
  get base() { return this.world.base; }
  async http(route: string, method = 'GET', body?: unknown, auth: Auth = {}): Promise<Wire> {
    const url = new URL(route, this.base);
    assert.equal(url.origin, this.base, 'fixture HTTP must stay on the private server');
    const headers: Record<string, string> = { Origin: this.base, Accept: 'application/json, text/event-stream' };

    if (auth.token) headers.Authorization = `Bearer ${auth.token}`;

    if (auth.cookie) headers.Cookie = auth.cookie;

    if (body !== undefined) headers['Content-Type'] = body instanceof URLSearchParams ? 'application/x-www-form-urlencoded' : 'application/json';
    const response = await fetch(url, { method, headers, redirect: 'manual', body: body === undefined ? undefined : body instanceof URLSearchParams ? body.toString() : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    const text = await response.text();
    let parsed: unknown = null;

    try { parsed = JSON.parse(text); }
    catch {
      const data = text.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n');

      if (data) parsed = JSON.parse(data);
    }

    this.observations.push({ route: url.pathname, status: response.status, body: parsed });

    return { status: response.status, body: parsed, text };
  }
  ok(wire: Wire, label: string) {
    assert.ok(wire.status >= 200 && wire.status < 300, `${label}: expected 2xx, got ${wire.status}`);

    return wire.body;
  }
  token(oid: string, claims: Record<string, unknown> = {}, options: Parameters<FakeEntra['accessToken']>[1] = {}) {
    return this.fake.accessToken({ oid, azp: CALLER, scp: 'Folio.Write', aud: AUDIENCE, ...claims }, options);
  }
  initialize(token: string, cookie?: string) {
    return this.http('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'delegated-gate', version: '1' } } }, { token, cookie });
  }
  async admitted(token: string, cookie?: string) {
    const wire = await this.initialize(token, cookie);
    assert.equal(wire.status, 200, 'valid delegated token must initialize /mcp');
    assert.ok(object(object(wire.body).result).serverInfo, 'real MCP initialize result required');
  }
  async tool(token: string, name: string, args: Record<string, unknown> = {}, cookie?: string) {
    const wire = await this.http('/mcp', 'POST', { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } }, { token, cookie });
    assert.equal(wire.status, 200, `${name}: expected authenticated MCP response, got ${wire.status}`);
    const rpc = object(wire.body);
    assert.equal(rpc.error, undefined, `${name}: unexpected protocol error`);

    return object(rpc.result);
  }
  async data(token: string, name: string, args: Record<string, unknown> = {}, cookie?: string) {
    const result = await this.tool(token, name, args, cookie);
    assert.notEqual(result.isError, true, `${name}: tool refused`);

    return object(result.structuredContent);
  }
  async person(label: string) {
    const oid = randomUUID();
    const result = await this.world.ssoHttp({ oid, email: `${label.toLowerCase().replaceAll(' ', '-')}@example.com`, name: label });
    assert.ok(result.user, `${label}: fake OIDC sign-in failed: ${result.landed}`);

    return { ...result.user, cookie: result.cookie, oid };
  }
  async pat(actor: Actor, scopes: string[]) {
    return field(this.ok(await this.http('/api/me/tokens', 'POST', { name: 'Delegated gate', scopes }, { cookie: actor.cookie }), 'PAT fixture'), 'token');
  }
  async oauth(actor: Actor) {
    const metadata = this.ok(await this.http('/.well-known/oauth-authorization-server'), 'OAuth metadata');
    const registered = this.ok(await this.http(field(metadata, 'registration_endpoint'), 'POST', { client_name: 'Delegated gate', redirect_uris: [`${this.base}/gate-callback`], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' }), 'OAuth register');
    const clientId = field(registered, 'client_id'), verifier = randomBytes(32).toString('base64url');
    const state = randomUUID();
    const query = new URLSearchParams({ client_id: clientId, redirect_uri: `${this.base}/gate-callback`, response_type: 'code', scope: 'read write', resource: `${this.base}/mcp`, state, code_challenge_method: 'S256', code_challenge: createHash('sha256').update(verifier).digest('base64url') });
    // World preserves response headers, which contain the real consent redirect.
    const auth = await this.world.http(`${field(metadata, 'authorization_endpoint')}?${query}`, 'GET', undefined, { cookie: actor.cookie });
    const consentURL = auth.headers.get('location') ?? field(auth.body, 'url');
    const approved = await this.world.http('/api/auth/oauth2/consent', 'POST', { accept: true, oauth_query: new URL(consentURL, this.base).search.slice(1) }, { cookie: actor.cookie });
    const redirect = approved.headers.get('location') ?? z.string().parse(object(approved.body).redirect_uri ?? object(approved.body).url);
    const callback = new URL(redirect); assert.equal(callback.searchParams.get('state'), state);
    const code = z.string().parse(callback.searchParams.get('code'));
    const issued = this.ok(await this.http(field(metadata, 'token_endpoint'), 'POST', new URLSearchParams({ grant_type: 'authorization_code', client_id: clientId, code, code_verifier: verifier, redirect_uri: `${this.base}/gate-callback`, resource: `${this.base}/mcp` })), 'OAuth exchange');

    return field(issued, 'access_token');
  }
  async socket(page: string, auth: Auth): Promise<number> {
    return new Promise((resolve, reject) => {
      const headers: Record<string, string> = { Origin: this.base };

      if (auth.cookie) headers.Cookie = auth.cookie;

      if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
      const socket = new WebSocket(`${this.base.replace('http:', 'ws:')}/collab/${page}`, { headers, handshakeTimeout: 5000 });
      let finished = false;
      const finish = (status: number) => { finished = true; resolve(status); socket.terminate(); };

      socket.once('open', () => finish(101));
      socket.once('unexpected-response', (_request, response) => { response.resume(); finish(response.statusCode ?? 0); });
      socket.on('error', error => { if (!finished) reject(new HarnessError(`socket fixture: ${error.message}`)); });
    });
  }
}
