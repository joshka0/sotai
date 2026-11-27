// One fake Microsoft for the Entra gate, in this process: the OIDC issuer the
// browser signs in with, the client-credentials token endpoint, and the slice
// of Microsoft Graph that the sync reads. The gate changes the directory by
// calling its methods. It is a fixture: it never reads product code.

import http from 'node:http';
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';

export const FAKE_PORT = 8330;

export const TENANT = '3f1c9a52-7d0e-4b36-9c1f-52a8e6d41b07';

export const OTHER_TENANT = '9b7e2d14-0c5a-4f83-a6e1-18d3c07f5e92';

export const APP_ID = 'c0a4e7d2-58b1-4e6f-93a7-2f1d6b8e4c05';

export const SECRET = 'entra-gate-local-fixture-secret';

const SP_ID = 'e5d1f830-6a42-47c9-b0d8-91c3a7e2f654';

export const ORIGIN = `http://127.0.0.1:${FAKE_PORT}`;

export const ISSUER = `${ORIGIN}/${TENANT}/v2.0`;

export const GRAPH = `${ORIGIN}/v1.0`;

export interface GUser {
  id: string;
  displayName: string | null;
  mail: string | null;
  userPrincipalName: string;
  accountEnabled: boolean;
}

export interface GGroup {
  id: string;
  displayName: string;
  /** User ids and group ids. */ members: string[];
}

export interface Identity {
  email: string;
  oid: string;
  name?: string;
  tenant?: string;
  /** `cancel`: Microsoft answers access_denied, as when the user presses Cancel. */ mode?: 'ok' | 'cancel';
  /** ID token claims to change; `undefined` removes a claim. */ claims?: Record<string, unknown>;
}

export interface Logged {
  method: string;
  path: string;
  at: number;
  status: number;
}

export interface Hold {
  arrived: Promise<void>;
  release: () => void;
}

interface Fault {
  match: RegExp;
  status?: number;
  body?: string;
  retryAfter?: string;
  times: number;
}

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');

const FIELDS_DEFAULT = ['id', 'displayName', 'mail', 'userPrincipalName']; // Graph omits accountEnabled unless $select asks for it

export class FakeEntra {
  users = new Map<string, GUser>();
  groups = new Map<string, GGroup>();
  assigned: string[] = [];
  /** Items per page, so every collection pages. */
  pageSize = 2;
  requests: Logged[] = [];
  private server!: http.Server;
  private key = generateKeyPairSync('rsa', { modulusLength: 2048 });
  private outsideKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
  keySetAvailable = true;
  /** Access tokens for the delegated-token gate. Undefined removes a claim. */
  accessToken(claims: Record<string, unknown>, options: { alg?: 'RS256' | 'RS384'; kid?: string; outsideKey?: boolean } = {}) {
    const now = Math.floor(Date.now() / 1000);
    const payload = { iss: ISSUER, aud: APP_ID, tid: TENANT, iat: now, exp: now + 3600, nbf: now - 1, ...claims };
    const alg = options.alg ?? 'RS256';
    const head = `${b64({ alg, typ: 'JWT', kid: options.kid ?? 'gate-key' })}.${b64(payload)}`;

    return `${head}.${sign(alg === 'RS256' ? 'RSA-SHA256' : 'RSA-SHA384', Buffer.from(head), (options.outsideKey ? this.outsideKey : this.key).privateKey).toString('base64url')}`;
  }
  private tokens = new Set<string>();
  private codes = new Map<string, { identity: Identity; nonce: string; redirect: string; challenge: string | null; ticket?: string }>();
  private current: Identity | undefined;
  private tickets = new Map<string, Identity>();
  private faults: Fault[] = [];
  private holds: { match: RegExp; gate: Promise<void>; arrived: () => void }[] = [];
  private tokenHolds = new Map<string, { gate: Promise<void>; arrived: () => void }>();
  tokenFault: number | undefined;

  async listen() {
    this.server = http.createServer((req, res) => void this.handle(req, res));
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(FAKE_PORT, '127.0.0.1', resolve);
    });
  }
  close() {
    return new Promise<void>((resolve) => {
      if (!this.server?.listening) return resolve();
      this.server.closeAllConnections();
      this.server.close(() => resolve());
    });
  }

  // ---- directory
  addUser(email: string, o: Partial<GUser> = {}): GUser {
    const id = o.id ?? randomUUID();

    const user: GUser = {
      id,
      displayName: o.displayName === undefined ? `User ${email.split('@')[0]}` : o.displayName,
      mail: o.mail === undefined ? email : o.mail,
      userPrincipalName: o.userPrincipalName ?? `${email.split('@')[0]}@contoso.example`,
      accountEnabled: o.accountEnabled ?? true,
    };

    this.users.set(id, user);

    return user;
  }
  addGroup(name: string, members: string[] = []): GGroup {
    const g = { id: randomUUID(), displayName: name, members };
    this.groups.set(g.id, g);

    return g;
  }
  assign(...ids: string[]) {
    for (const id of ids) if (!this.assigned.includes(id)) this.assigned.push(id);
  }
  unassign(...ids: string[]) {
    this.assigned = this.assigned.filter((a) => !ids.includes(a));
  }
  /** Deleting a user in Entra also drops the assignment and the memberships. */
  deleteUser(id: string) {
    this.users.delete(id);
    this.unassign(id);

    for (const g of this.groups.values()) g.members = g.members.filter((m) => m !== id);
  }
  deleteGroup(id: string) {
    this.groups.delete(id);
    this.unassign(id);

    for (const g of this.groups.values()) g.members = g.members.filter((m) => m !== id);
  }
  reset() {
    this.users.clear();
    this.groups.clear();
    this.assigned = [];
    this.faults = [];
    this.holds = [];
    this.tokenFault = undefined;
    this.pageSize = 2;
  }

  // ---- faults and holds (consumed per matching request)
  failWith(match: RegExp, status: number, times = 1, retryAfter?: string) {
    this.faults.push({ match, status, times, retryAfter });
  }
  answerWith(match: RegExp, body: string, times = 1) {
    this.faults.push({ match, status: 200, body, times });
  }
  /** The next request whose path matches waits until `release()`. */
  hold(match: RegExp): Hold {
    let release!: () => void, arrived!: () => void;

    const gate = new Promise<void>((r) => {
      release = r;
    });

    const seen = new Promise<void>((r) => {
      arrived = r;
    });

    this.holds.push({ match, gate, arrived });

    return { arrived: seen, release };
  }
  clearFaults() {
    this.faults = [];
    this.tokenFault = undefined;
  }
  mark() {
    return this.requests.length;
  }
  since(mark: number, match?: RegExp) {
    return this.requests.slice(mark).filter((r) => !match || match.test(r.path));
  }

  // ---- sign-in
  /** The identity the next browser sign-in uses. */
  nextSignIn(identity: Identity) {
    this.current = identity;
  }
  /** An identity for a driver that adds `gate_ticket=<id>` to the authorize URL. With `holdToken`, the code exchange waits until `release()`. */
  ticket(identity: Identity, holdToken = false): { id: string; arrived: Promise<void>; release: () => void } {
    const id = randomUUID();
    this.tickets.set(id, identity);
    let release!: () => void, arrived!: () => void;

    const seen = new Promise<void>((r) => {
      arrived = r;
    });

    if (holdToken)
      this.tokenHolds.set(id, {
        gate: new Promise<void>((r) => {
          release = r;
        }),
        arrived,
      });
    else {
      release = () => undefined;
    }

    return { id, arrived: seen, release };
  }
  private idToken(i: Identity, nonce: string) {
    const now = Math.floor(Date.now() / 1000);

    const claims = {
      iss: ISSUER,
      aud: APP_ID,
      iat: now,
      exp: now + 300,
      nonce,
      sub: `sub-${i.oid}`,
      oid: i.oid,
      tid: i.tenant ?? TENANT,
      email: i.email,
      email_verified: true,
      name: i.name ?? 'Entra Person',
      preferred_username: i.email,
    };

    for (const [k, v] of Object.entries(i.claims ?? {})) {
      if (v === undefined) delete (claims as Record<string, unknown>)[k];
      else (claims as Record<string, unknown>)[k] = v;
    }

    const head = `${b64({ alg: 'RS256', typ: 'JWT', kid: 'gate-key' })}.${b64(claims)}`;

    return { jwt: `${head}.${sign('RSA-SHA256', Buffer.from(head), this.key.privateKey).toString('base64url')}`, claims };
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse) {
    const url = new URL(req.url!, ORIGIN);
    let raw = '';

    for await (const part of req) raw += part;
    const at = Date.now();
    const log = (status: number) => this.requests.push({ method: req.method!, path: decodeURIComponent(url.pathname) + url.search, at, status });

    const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
      log(status);
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
      res.end(typeof body === 'string' ? body : JSON.stringify(body));
    };

    const path = decodeURIComponent(url.pathname);
    const isGraph = path.startsWith('/v1.0/');
    const tokenPath = `/${TENANT}/oauth2/v2.0/token`;
    const label = `${req.method} ${path}${url.search}`;

    const hold = this.holds.find((h) => h.match.test(label));

    if (hold) {
      this.holds.splice(this.holds.indexOf(hold), 1);
      hold.arrived();
      await hold.gate;
    }

    const fault = this.faults.find((f) => f.match.test(label));

    if (fault) {
      if (--fault.times <= 0) this.faults.splice(this.faults.indexOf(fault), 1);

      return send(fault.status ?? 500, fault.body ?? { error: { code: 'injected' } }, fault.retryAfter ? { 'retry-after': fault.retryAfter } : {});
    }

    if (path === `/${TENANT}/v2.0/.well-known/openid-configuration`)
      return send(200, {
        issuer: ISSUER,
        authorization_endpoint: `${ORIGIN}/${TENANT}/oauth2/v2.0/authorize`,
        token_endpoint: `${ORIGIN}${tokenPath}`,
        userinfo_endpoint: `${ORIGIN}/oidc/userinfo`,
        jwks_uri: `${ORIGIN}/${TENANT}/discovery/v2.0/keys`,
        response_types_supported: ['code', 'id_token'],
        subject_types_supported: ['pairwise'],
        id_token_signing_alg_values_supported: ['RS256'],
        scopes_supported: ['openid', 'profile', 'email'],
        token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic'],
        code_challenge_methods_supported: ['S256'],
      });

    if (path === `/${TENANT}/discovery/v2.0/keys`)
      return this.keySetAvailable
        ? send(200, { keys: [{ ...this.key.publicKey.export({ format: 'jwk' }), kid: 'gate-key', alg: 'RS256', use: 'sig' }] })
        : send(503, { error: 'key_set_unavailable' });

    if (path === `/${TENANT}/oauth2/v2.0/authorize`) return this.authorize(url, res, log);

    if (path === tokenPath && req.method === 'POST') return this.token(new URLSearchParams(raw), req, send);

    if (path === '/oidc/userinfo') {
      const code = this.userinfo.get(req.headers.authorization?.replace(/^Bearer /, '') ?? '');

      return code ? send(200, code) : send(401, { error: 'invalid_token' });
    }

    if (isGraph) return this.graph(path.slice('/v1.0'.length), url, req, send);

    return send(404, { error: 'not_found' });
  }
  private userinfo = new Map<string, unknown>();

  private authorize(url: URL, res: http.ServerResponse, log: (s: number) => void) {
    const q = url.searchParams;
    const redirect = new URL(q.get('redirect_uri') ?? 'http://invalid.invalid');
    const identity = (q.get('gate_ticket') ? this.tickets.get(q.get('gate_ticket')!) : undefined) ?? this.current;

    if (q.get('client_id') !== APP_ID || !identity) {
      log(400);
      res.writeHead(400);

      return res.end('unknown client or no identity staged');
    }

    if (identity.mode === 'cancel') {
      redirect.searchParams.set('error', 'access_denied');
      redirect.searchParams.set('error_description', 'AADSTS65004: The user declined to consent to access the app.');
    } else {
      const code = randomUUID();
      this.codes.set(code, {
        identity,
        nonce: q.get('nonce') ?? '',
        redirect: redirect.href,
        challenge: q.get('code_challenge'),
        ticket: q.get('gate_ticket') ?? undefined,
      });
      redirect.searchParams.set('code', code);
    }

    if (q.has('state')) redirect.searchParams.set('state', q.get('state')!);
    log(302);
    res.writeHead(302, { location: redirect.href });
    res.end();
  }

  private async token(form: URLSearchParams, req: http.IncomingMessage, send: (s: number, b: unknown) => void) {
    const basic = req.headers.authorization?.startsWith('Basic ') ? Buffer.from(req.headers.authorization.slice(6), 'base64').toString().split(':') : [];

    const clientId = form.get('client_id') ?? basic[0],
      secret = form.get('client_secret') ?? basic[1];

    if (clientId !== APP_ID || secret !== SECRET) return send(401, { error: 'invalid_client' });

    if (form.get('grant_type') === 'client_credentials') {
      if (this.tokenFault) return send(this.tokenFault, { error: 'invalid_client' });

      if (form.get('scope') !== 'https://graph.microsoft.com/.default') return send(400, { error: 'invalid_scope' });
      const access = randomUUID();
      this.tokens.add(access);

      return send(200, { token_type: 'Bearer', expires_in: 3599, access_token: access });
    }

    const info = this.codes.get(form.get('code') ?? '');
    this.codes.delete(form.get('code') ?? '');

    if (!info || form.get('redirect_uri') !== info.redirect) return send(400, { error: 'invalid_grant' });

    if (
      info.challenge &&
      createHash('sha256')
        .update(form.get('code_verifier') ?? '')
        .digest('base64url') !== info.challenge
    )
      return send(400, { error: 'invalid_grant' });
    const held = info.ticket ? this.tokenHolds.get(info.ticket) : undefined;

    if (held) {
      held.arrived();
      await held.gate;
    }

    const { jwt, claims } = this.idToken(info.identity, info.nonce);
    const access = randomUUID();
    this.userinfo.set(access, claims);

    return send(200, { token_type: 'Bearer', access_token: access, expires_in: 300, id_token: jwt });
  }

  // ---- Graph
  private graph(path: string, url: URL, req: http.IncomingMessage, send: (s: number, b: unknown, h?: Record<string, string>) => void) {
    if (!this.tokens.has(req.headers.authorization?.replace(/^Bearer /, '') ?? '')) return send(401, { error: { code: 'InvalidAuthenticationToken' } });
    const select = url.searchParams.get('$select');
    const fields = select ? select.split(',') : FIELDS_DEFAULT;
    const shape = (u: GUser) => Object.fromEntries(Object.entries(u).filter(([k]) => k === 'id' || fields.includes(k)));

    const page = <A>(items: A[]) => {
      const skip = Number(url.searchParams.get('$skiptoken') ?? 0);
      const link = new URL(`${GRAPH}${path}`);
      url.searchParams.forEach((v, k) => link.searchParams.set(k, v));
      link.searchParams.set('$skiptoken', String(skip + this.pageSize));

      return { value: items.slice(skip, skip + this.pageSize), ...(skip + this.pageSize < items.length ? { '@odata.nextLink': link.href } : {}) };
    };

    // Graph refuses what the documentation does not allow (learn.microsoft.com, graph-rest-1.0):
    //  - transitiveMembers with the OData cast needs `$count=true` and `ConsistencyLevel: eventual`, on every page.
    //  - appRoleAssignedTo supports only `$select` and `$filter`; `$skiptoken` comes in the nextLink that Graph wrote.
    const unsupported = (message: string) => send(400, { error: { code: 'Request_UnsupportedQuery', message } });

    if (
      /^\/groups\/[^/]+\/transitiveMembers\/microsoft\.graph\.user$/.test(path) &&
      (url.searchParams.get('$count') !== 'true' || req.headers.consistencylevel !== 'eventual')
    ) {
      return unsupported('Request with an OData cast requires $count=true and the ConsistencyLevel: eventual header.');
    }

    if (/\/appRoleAssignedTo$/.test(path)) {
      const bad = [...url.searchParams.keys()].filter((k) => !['$select', '$filter', '$skiptoken'].includes(k));

      if (bad.length) return unsupported(`appRoleAssignedTo does not support ${bad.join(', ')}.`);
    }

    let m = /^\/servicePrincipals\(appId='([^']+)'\)$/.exec(path);

    if (m) return m[1] === APP_ID ? send(200, { id: SP_ID }) : send(404, { error: { code: 'Request_ResourceNotFound' } });

    if (path === `/servicePrincipals/${SP_ID}/appRoleAssignedTo`) {
      const rows = this.assigned.flatMap((id) => {
        const u = this.users.get(id),
          g = this.groups.get(id);

        return u
          ? [{ principalId: id, principalType: 'User', principalDisplayName: u.displayName }]
          : g
            ? [{ principalId: id, principalType: 'Group', principalDisplayName: g.displayName }]
            : [];
      });

      return send(200, page(rows));
    }

    m = /^\/users\/([^/]+)$/.exec(path);

    if (m) {
      const u = this.users.get(m[1].toLowerCase()) ?? this.users.get(m[1]);

      return u ? send(200, shape(u)) : send(404, { error: { code: 'Request_ResourceNotFound' } });
    }

    m = /^\/groups\/([^/]+)\/transitiveMembers\/microsoft\.graph\.user$/.exec(path);

    if (m) {
      const group = this.groups.get(m[1]);

      if (!group) return send(404, { error: { code: 'Request_ResourceNotFound' } });

      const seen = new Set<string>(),
        out: GUser[] = [];

      const walk = (g: GGroup) => {
        for (const id of g.members) {
          if (seen.has(id)) continue;
          seen.add(id);

          const u = this.users.get(id),
            n = this.groups.get(id);

          if (u) out.push(u);
          else if (n) walk(n);
        }
      };

      walk(group);

      return send(200, page(out.map(shape)));
    }

    return send(404, { error: { code: 'Request_ResourceNotFound', message: `the gate's fake Graph has no ${path}` } });
  }
}
