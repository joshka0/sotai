// A local fake Microsoft for the verified-email cases (A53-A81): the OIDC issuer a browser-less sign-in uses, the
// per-tenant client-credentials token endpoint, and the Graph slice the product may read (users, domains, and the
// directory-sync reads). The tests control it over HTTP (`/__control/*`), so one instance serves the server started by
// global-setup.ts, the extra servers a test starts, and the test workers. It reads no product code and calls no real Microsoft host.
import http from 'node:http';
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import net from 'node:net';

export const APP_ID = 'c0a4e7d2-58b1-4e6f-93a7-2f1d6b8e4c05';

export const SECRET = 'verified-email-gate-fixture-secret';

export const T1 = '3f1c9a52-7d0e-4b36-9c1f-52a8e6d41b07';

export const T2 = '9b7e2d14-0c5a-4f83-a6e1-18d3c07f5e92';

export const T3 = '5a2d8e61-b3c4-4d07-8e9f-6c1a0b7d3e48';

const SP_ID = 'e5d1f830-6a42-47c9-b0d8-91c3a7e2f654';

/** How a tenant answers client-credentials tokens and Graph reads. */
export type Mode = 'ok' | 'down' | 'throttle' | 'slow' | 'forbidden' | 'noConsent' | 'malformed';

export interface GUser {
  id: string;
  displayName: string | null;
  mail: string | null;
  userPrincipalName: string;
  accountEnabled: boolean;
}

export interface TenantState {
  id: string;
  domains: Array<{ id: string; isVerified: boolean }>;
  users: Record<string, GUser>;
  assigned: string[];
  mode: Mode;
  delayMs: number;
  retryAfter: string;
}

export interface Identity {
  email: string;
  oid: string;
  tid: string;
  name?: string;
  /** A second `tid` that only the userinfo document carries. */ userinfoTid?: string;
}

export interface Logged {
  n: number;
  kind: 'oidc' | 'token' | 'graph';
  tenant: string;
  method: string;
  path: string;
  at: number;
  status: number;
}

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');

export async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));

  return port;
}

export class FakeMicrosoft {
  readonly tenants = new Map<string, TenantState>();
  readonly log: Logged[] = [];
  private server!: http.Server;
  private key = generateKeyPairSync('rsa', { modulusLength: 2048 });
  private tokens = new Map<string, string>();
  private codes = new Map<string, { identity: Identity; nonce: string; redirect: string; challenge: string | null }>();
  private tickets = new Map<string, Identity>();
  private userinfo = new Map<string, unknown>();
  private holds = new Map<string, { match: RegExp; arrived: boolean; released: boolean; gate: Promise<void>; release: () => void }>();
  port = 0;
  get origin() {
    return `http://127.0.0.1:${this.port}`;
  }
  get issuer() {
    return `${this.origin}/${T1}/v2.0`;
  }
  get graph() {
    return `${this.origin}/v1.0`;
  }

  async listen() {
    this.port = await freePort();
    this.server = http.createServer(
      (req, res) =>
        void this.handle(req, res).catch(() => {
          res.destroy();
        }),
    );
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(this.port, '127.0.0.1', resolve);
    });
    this.reset();
  }
  close() {
    return new Promise<void>((resolve) => {
      if (!this.server?.listening) return resolve();
      this.server.closeAllConnections();
      this.server.close(() => resolve());
    });
  }

  reset() {
    this.tenants.clear();
    this.log.length = 0;
    this.holds.clear();

    for (const id of [T1, T2, T3]) this.tenants.set(id, { id, domains: [], users: {}, assigned: [], mode: 'ok', delayMs: 0, retryAfter: '30' });
  }
  tenant(id: string): TenantState {
    const t = this.tenants.get(id);

    if (!t) throw new Error(`no tenant ${id}`);

    return t;
  }

  private idToken(i: Identity, nonce: string) {
    const now = Math.floor(Date.now() / 1000);

    const claims = {
      iss: this.issuer,
      aud: APP_ID,
      iat: now,
      exp: now + 300,
      nonce,
      sub: `sub-${i.oid}`,
      oid: i.oid,
      tid: i.tid,
      email: i.email,
      email_verified: true,
      name: i.name ?? 'Entra Person',
      preferred_username: i.email,
    };

    const head = `${b64({ alg: 'RS256', typ: 'JWT', kid: 'gate-key' })}.${b64(claims)}`;

    return { jwt: `${head}.${sign('RSA-SHA256', Buffer.from(head), this.key.privateKey).toString('base64url')}`, claims };
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse) {
    const url = new URL(req.url!, this.origin);
    let raw = '';

    for await (const part of req) raw += part;
    const path = decodeURIComponent(url.pathname);

    if (path.startsWith('/__control/')) return this.control(path.slice('/__control/'.length), url, raw, res);
    const at = Date.now();

    const record = (kind: Logged['kind'], tenant: string, status: number) =>
      this.log.push({ n: this.log.length, kind, tenant, method: req.method!, path: path + url.search, at, status });

    const send = (kind: Logged['kind'], tenant: string, status: number, body: unknown, headers: Record<string, string> = {}) => {
      record(kind, tenant, status);
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
      res.end(typeof body === 'string' ? body : JSON.stringify(body));
    };

    const label = `${req.method} ${path}${url.search}`;

    const ts = /^\/([0-9a-f-]{36})\/oauth2\/v2\.0\/token$/.exec(path);

    if (ts && req.method === 'POST') return this.token(ts[1], new URLSearchParams(raw), req, res, send, record);

    if (path.startsWith('/v1.0/')) return this.graphRequest(path.slice('/v1.0'.length), url, req, res, label, send, record);

    if (path === `/${T1}/v2.0/.well-known/openid-configuration`)
      return send('oidc', T1, 200, {
        issuer: this.issuer,
        authorization_endpoint: `${this.origin}/${T1}/oauth2/v2.0/authorize`,
        token_endpoint: `${this.origin}/${T1}/oauth2/v2.0/token`,
        userinfo_endpoint: `${this.origin}/oidc/userinfo`,
        jwks_uri: `${this.origin}/${T1}/discovery/v2.0/keys`,
        response_types_supported: ['code', 'id_token'],
        subject_types_supported: ['pairwise'],
        id_token_signing_alg_values_supported: ['RS256'],
        scopes_supported: ['openid', 'profile', 'email'],
        token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic'],
        code_challenge_methods_supported: ['S256'],
      });

    if (path === `/${T1}/discovery/v2.0/keys`)
      return send('oidc', T1, 200, { keys: [{ ...this.key.publicKey.export({ format: 'jwk' }), kid: 'gate-key', alg: 'RS256', use: 'sig' }] });

    if (path === `/${T1}/oauth2/v2.0/authorize`) {
      const q = url.searchParams;
      const redirect = new URL(q.get('redirect_uri') ?? 'http://invalid.invalid');
      const identity = q.get('gate_ticket') ? this.tickets.get(q.get('gate_ticket')!) : undefined;

      if (q.get('client_id') !== APP_ID || !identity) return send('oidc', T1, 400, 'unknown client or no identity staged');
      const code = randomUUID();
      this.codes.set(code, { identity, nonce: q.get('nonce') ?? '', redirect: redirect.href, challenge: q.get('code_challenge') });
      redirect.searchParams.set('code', code);

      if (q.has('state')) redirect.searchParams.set('state', q.get('state')!);

      return send('oidc', T1, 302, '', { location: redirect.href });
    }

    if (path === '/oidc/userinfo') {
      const doc = this.userinfo.get(req.headers.authorization?.replace(/^Bearer /, '') ?? '');

      return doc ? send('oidc', T1, 200, doc) : send('oidc', T1, 401, { error: 'invalid_token' });
    }

    return send('oidc', T1, 404, { error: 'not_found' });
  }

  private async token(tenant: string, form: URLSearchParams, req: http.IncomingMessage, res: http.ServerResponse, send: Function, record: Function) {
    const basic = req.headers.authorization?.startsWith('Basic ') ? Buffer.from(req.headers.authorization.slice(6), 'base64').toString().split(':') : [];

    const clientId = form.get('client_id') ?? basic[0],
      secret = form.get('client_secret') ?? basic[1];

    if (clientId !== APP_ID || secret !== SECRET) return send('token', tenant, 401, { error: 'invalid_client' });

    if (form.get('grant_type') === 'client_credentials') {
      const t = this.tenants.get(tenant);

      if (!t) return send('token', tenant, 400, { error: 'invalid_request' });
      const faulted = await this.applyMode(t, res, record, 'token');

      if (faulted) return;

      if (t.mode === 'noConsent')
        return send('token', tenant, 400, {
          error: 'unauthorized_client',
          error_description: 'AADSTS700016: application not found in the directory (fixture: consent missing)',
        });
      const access = randomUUID();
      this.tokens.set(access, tenant);

      return send('token', tenant, 200, { token_type: 'Bearer', expires_in: 3599, access_token: access });
    }

    const info = this.codes.get(form.get('code') ?? '');
    this.codes.delete(form.get('code') ?? '');

    if (!info || form.get('redirect_uri') !== info.redirect) return send('oidc', T1, 400, { error: 'invalid_grant' });

    if (
      info.challenge &&
      createHash('sha256')
        .update(form.get('code_verifier') ?? '')
        .digest('base64url') !== info.challenge
    )
      return send('oidc', T1, 400, { error: 'invalid_grant' });
    const { jwt, claims } = this.idToken(info.identity, info.nonce);
    const access = randomUUID();
    this.userinfo.set(access, { ...claims, ...(info.identity.userinfoTid ? { tid: info.identity.userinfoTid } : {}) });

    return send('oidc', T1, 200, { token_type: 'Bearer', access_token: access, expires_in: 300, id_token: jwt });
  }

  /** The tenant mode for a token or Graph request. True when the answer was already sent (or the socket destroyed). */
  private async applyMode(t: TenantState, res: http.ServerResponse, record: Function, kind: 'token' | 'graph'): Promise<boolean> {
    if (t.mode === 'down') {
      record(kind, t.id, 0);
      res.destroy();

      return true;
    }

    if (t.mode === 'throttle') {
      record(kind, t.id, 429);
      res.writeHead(429, { 'content-type': 'application/json', 'retry-after': t.retryAfter });
      res.end('{"error":{"code":"TooManyRequests"}}');

      return true;
    }

    if (t.mode === 'slow') await new Promise((r) => setTimeout(r, t.delayMs));

    if (t.mode === 'malformed' && kind === 'graph') {
      record(kind, t.id, 200);
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('this is not json');

      return true;
    }

    return false;
  }

  private async graphRequest(path: string, url: URL, req: http.IncomingMessage, res: http.ServerResponse, label: string, send: Function, record: Function) {
    const tenant = this.tokens.get(req.headers.authorization?.replace(/^Bearer /, '') ?? '');

    if (!tenant) return send('graph', 'unknown', 401, { error: { code: 'InvalidAuthenticationToken' } });
    const t = this.tenant(tenant);

    if (await this.applyMode(t, res, record, 'graph')) return;

    if (t.mode === 'forbidden') return send('graph', tenant, 403, { error: { code: 'Authorization_RequestDenied' } });
    // The answer is computed on arrival, so a held request completes with the directory as it was then.
    const answer = this.graphAnswer(t, path, url);
    const hold = [...this.holds.values()].find((h) => !h.released && !h.arrived && h.match.test(`${tenant} ${label}`));

    if (hold) {
      hold.arrived = true;
      await hold.gate;
    }

    return send('graph', tenant, answer.status, answer.body);
  }

  private graphAnswer(t: TenantState, path: string, url: URL): { status: number; body: unknown } {
    const fields = (url.searchParams.get('$select') ?? 'id,displayName,mail,userPrincipalName').split(',');
    const shape = (u: GUser) => Object.fromEntries(Object.entries(u).filter(([k]) => k === 'id' || fields.includes(k)));
    const notFound = { status: 404, body: { error: { code: 'Request_ResourceNotFound' } } };

    if (path === '/domains') return { status: 200, body: { value: t.domains.map((d) => ({ id: d.id, isVerified: d.isVerified })) } };
    let m = /^\/users\/([^/]+)$/.exec(path);

    if (m) {
      // By object id (the lookup key, which a test may point at a user whose `id` differs), or by user principal name or mail.
      const key = m[1].toLowerCase();
      const u = t.users[key] ?? Object.values(t.users).find((x) => x.userPrincipalName.toLowerCase() === key || x.mail?.toLowerCase() === key);

      return u ? { status: 200, body: shape(u) } : notFound;
    }

    m = /^\/servicePrincipals\(appId='([^']+)'\)$/.exec(path);

    if (m) return m[1] === APP_ID ? { status: 200, body: { id: SP_ID } } : notFound;

    if (path === `/servicePrincipals/${SP_ID}/appRoleAssignedTo`) {
      return {
        status: 200,
        body: {
          value: t.assigned
            .filter((id) => t.users[id])
            .map((id) => ({ principalId: id, principalType: 'User', principalDisplayName: t.users[id].displayName })),
        },
      };
    }

    return { status: 404, body: { error: { code: 'Request_ResourceNotFound', message: `the fake Graph has no ${path}` } } };
  }

  private control(op: string, url: URL, raw: string, res: http.ServerResponse) {
    const json = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };

    const body = raw ? JSON.parse(raw) : {};

    if (op === 'reset') {
      this.reset();

      return json(200, { ok: true });
    }

    if (op === 'tenant') {
      const t = this.tenant(body.id);

      if (body.domains) t.domains = body.domains;

      if (body.mode) t.mode = body.mode;

      if (body.delayMs !== undefined) t.delayMs = body.delayMs;

      if (body.retryAfter) t.retryAfter = body.retryAfter;

      if (body.assigned) t.assigned = body.assigned;

      for (const id of body.assign ?? []) if (!t.assigned.includes(id.toLowerCase())) t.assigned.push(id.toLowerCase());

      // `key` stores the user under another object id than its own `id` (an object-id mismatch).
      for (const { key, ...u } of body.users ?? []) t.users[(key ?? u.id).toLowerCase()] = { displayName: null, mail: null, accountEnabled: true, ...u };

      for (const id of body.removeUsers ?? []) delete t.users[id.toLowerCase()];

      return json(200, { ok: true });
    }

    if (op === 'ticket') {
      const id = randomUUID();
      this.tickets.set(id, body);

      return json(200, { id });
    }

    if (op === 'log') return json(200, { total: this.log.length, entries: this.log.slice(Number(url.searchParams.get('since') ?? 0)) });

    if (op === 'hold') {
      let release!: () => void;

      const gate = new Promise<void>((r) => {
        release = r;
      });

      const id = randomUUID();
      this.holds.set(id, { match: new RegExp(body.match), arrived: false, released: false, gate, release });

      return json(200, { id });
    }

    if (op === 'held') {
      const h = this.holds.get(url.searchParams.get('id') ?? '');

      return json(200, { arrived: h?.arrived ?? false });
    }

    if (op === 'release') {
      const h = this.holds.get(body.id);

      if (h) {
        h.released = true;
        h.release();
      }

      return json(200, { ok: true });
    }

    return json(404, { error: 'unknown control' });
  }
}

/** Starts a fake Microsoft in this process. */
export async function startFake(): Promise<FakeMicrosoft> {
  const fake = new FakeMicrosoft();
  await fake.listen();

  return fake;
}
