// One instance under test: HTTP helpers for the real server, reads of the
// database the server writes (never its code), and the fake Microsoft.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { type FakeEntra, type Hold, type Identity, GRAPH } from './fakeEntra.ts';
import { BOOTSTRAP_EMAIL, SCIM_TOKEN, type Stack } from './stack.ts';
import { captureSessionOwner, cookieWriteHeaders } from '../principal-fixture.ts';

export const PASSWORD = 'Entra-gate-local-password-357!';

export interface Wire {
  status: number;
  body: any;
  text: string;
  headers: Headers;
}

export interface Actor {
  id: string;
  email: string;
  cookie: string;
}

export interface Counts {
  [kind: string]: number;
}

export interface Run {
  trigger: string;
  startedAt: string;
  finishedAt: string;
  outcome: 'ok' | 'held' | 'failed' | 'skipped';
  counts: Counts;
  planned: Counts;
  refused: { kind: string; target: string; reason: string }[];
  held: { kind: string; target: string }[];
  holdReason: string | null;
  planDigest: string | null;
  appliedHeld: boolean;
  error: string | null;
  lastOkAt: string | null;
}

export interface ScimUser {
  id: string;
  externalId?: string;
  userName: string;
  displayName?: string;
  active: boolean;
}

export interface ScimGroup {
  id: string;
  displayName: string;
  members?: { value: string; type?: string }[];
}

export const cookieOf = (headers: Headers) =>
  headers
    .getSetCookie()
    .map((raw) => raw.split(';')[0])
    .join('; ');

export const mergeCookies = (a: string, b: string) => {
  const jar = new Map<string, string>();

  for (const part of [a, b].join('; ').split('; ').filter(Boolean)) jar.set(part.slice(0, part.indexOf('=')), part);

  return [...jar.values()].join('; ');
};

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const email = (label: string) => `${label}.${randomUUID().slice(0, 8)}@example.com`;

export class World {
  db!: Client;
  admin!: Actor;
  anchor: { id: string } | undefined;
  constructor(
    readonly stack: Stack,
    readonly fake: FakeEntra,
    readonly label: string,
  ) {}
  get base() {
    return this.stack.base;
  }

  async open(bootstrap = true) {
    this.db = new Client({ connectionString: this.stack.databaseUrl() });
    await this.db.connect();

    if (!bootstrap) return this;
    const wire = await this.http('/api/auth/sign-up/email', 'POST', { email: BOOTSTRAP_EMAIL, name: 'Gate administrator', password: PASSWORD });
    this.admin = await this.actorOf(wire, 'bootstrap sign-up');

    return this;
  }
  async close() {
    await this.db?.end().catch(() => undefined);
  }

  async http(
    route: string,
    method = 'GET',
    body?: unknown,
    auth: { cookie?: string; token?: string; base?: string; headers?: Record<string, string> } = {},
  ): Promise<Wire> {
    const base = auth.base ?? this.base;

    // A cookie write declares the session's user (x-sotai-expected-principal), as the web client does.
    const headers: Record<string, string> = {
      Origin: this.base,
      Accept: 'application/json',
      ...(auth.cookie ? cookieWriteHeaders(auth.cookie, method, Boolean(auth.token)) : {}),
      ...auth.headers,
    };

    if (auth.cookie) headers.Cookie = auth.cookie;

    if (auth.token) headers.Authorization = `Bearer ${auth.token}`;

    if (body !== undefined) headers['Content-Type'] = 'application/json';

    const response = await fetch(new URL(route, base), {
      method,
      headers,
      redirect: 'manual',
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });

    const text = await response.text();
    let parsed: any = null;

    try {
      parsed = JSON.parse(text);
    } catch {
      /* not JSON */
    }

    return { status: response.status, body: parsed, text, headers: response.headers };
  }
  ok(wire: Wire, what: string) {
    assert.ok(wire.status >= 200 && wire.status < 300, `${what}: status ${wire.status} ${wire.text.slice(0, 200)}`);

    return wire.body;
  }

  private async actorOf(wire: Wire, what: string): Promise<Actor> {
    this.ok(wire, what);
    const cookie = cookieOf(wire.headers);
    assert.ok(cookie, `${what}: no session cookie`);
    const user = this.ok(await this.http('/api/auth/state', 'GET', undefined, { cookie }), 'session').user;
    assert.ok(user?.id, `${what}: the session has no user`);
    captureSessionOwner(cookie, user.id);

    return { id: user.id, email: user.email, cookie };
  }
  /** A local account with a password, made through an invitation. */
  async localAccount(label: string, mail = email(label)): Promise<Actor> {
    const invitation = this.ok(await this.http('/api/invites', 'POST', { email: mail, grants: [] }, { cookie: this.admin.cookie }), 'invite');
    const token = new URL(invitation.url, this.base).pathname.split('/').at(-1);

    return this.actorOf(await this.http(`/api/invite/${token}/accept`, 'POST', { email: mail, name: label, password: PASSWORD }), 'accept invitation');
  }
  async passwordLogin(mail: string, password = PASSWORD) {
    return this.http('/api/auth/sign-in/email', 'POST', { email: mail, password });
  }
  async session(cookie: string) {
    return (await this.http('/api/auth/state', 'GET', undefined, { cookie })).body?.user as { id: string; email: string } | undefined;
  }

  // ---- the sync endpoints
  /** `applyHeld` is the `planDigest` of the held run the admin saw. */
  async runSync(actor: Actor = this.admin, applyHeld: string | false = false, base?: string): Promise<Run> {
    return this.ok(
      await this.http('/api/admin/entra-sync', 'POST', applyHeld ? { applyHeld } : {}, { cookie: actor.cookie, base }),
      'POST /api/admin/entra-sync',
    );
  }
  async syncStatus(actor: Actor = this.admin) {
    return this.ok(await this.http('/api/admin/entra-sync', 'GET', undefined, { cookie: actor.cookie }), 'GET /api/admin/entra-sync');
  }

  // ---- observers: SCIM (the layer-1 read side) and the database
  private async scimAll<A>(kind: 'Users' | 'Groups'): Promise<A[]> {
    const out: A[] = [];

    for (let start = 1; ;) {
      const page = this.ok(await this.http(`/scim/v2/${kind}?startIndex=${start}&count=100`, 'GET', undefined, { token: SCIM_TOKEN }), `SCIM ${kind}`);
      out.push(...(page.Resources ?? []));
      start += (page.Resources ?? []).length;

      if (!page.Resources?.length || start > page.totalResults) return out;
    }
  }
  scimUsers() {
    return this.scimAll<ScimUser>('Users');
  }
  scimGroups() {
    return this.scimAll<ScimGroup>('Groups');
  }
  async userByOid(oid: string) {
    return (await this.scimUsers()).find((u) => u.externalId?.toLowerCase() === oid.toLowerCase());
  }
  async rows<A = any>(sql: string, values: unknown[] = []): Promise<A[]> {
    return (await this.db.query(sql, values)).rows;
  }
  async count(sql: string, values: unknown[] = []) {
    return Number((await this.rows<{ n: string }>(sql, values))[0].n);
  }
  /** Every table a sync command can write, counted: used to prove that a run changed nothing. */
  async fingerprint() {
    const [users, accounts, log, audit] = await Promise.all([
      this.rows('SELECT id, email, name, disabled, password_hash IS NULL AS no_password FROM users ORDER BY id'),
      this.rows('SELECT provider_id, account_id, user_id FROM accounts ORDER BY provider_id, account_id'),
      this.count('SELECT count(*) n FROM authorization_log'),
      this.count('SELECT count(*) n FROM audit_log'),
    ]);

    return JSON.stringify({ users, accounts, log, audit });
  }
  entraAccounts(oid: string) {
    return this.rows('SELECT user_id FROM accounts WHERE provider_id = $1 AND account_id = $2', ['entra', oid.toLowerCase()]);
  }

  // ---- Microsoft sign-in without a browser: the same redirects a browser follows.
  /** A Microsoft sign-in that is paused at the code exchange until `release()`: the sign-in is half done. */
  pausedSso(identity: Identity) {
    const ticket = this.fake.ticket(identity, true);

    return { arrived: ticket.arrived, release: ticket.release, done: this.ssoHttp(identity, ticket) };
  }
  async ssoHttp(identity: Identity, given?: { id: string }): Promise<{ cookie: string; user?: { id: string; email: string }; landed: string }> {
    const ticket = given ?? this.fake.ticket(identity);

    const xff = {
      'X-Forwarded-For': `11.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}` /* a public address: the server (TRUST_PROXY=true) takes it as the client */,
    };

    const start = await this.http(
      '/api/auth/sign-in/social',
      'POST',
      { provider: 'entra', callbackURL: `${this.base}/`, errorCallbackURL: `${this.base}/?ssoError=1` },
      { headers: xff },
    );

    let url: string = this.ok(start, 'start Microsoft sign-in').url;
    let cookie = cookieOf(start.headers);

    for (let hop = 0; hop < 10; hop++) {
      const target = new URL(url, this.base);

      if (target.origin === this.base && !target.pathname.startsWith('/api/auth/')) break;

      if (target.pathname.endsWith('/oauth2/v2.0/authorize')) target.searchParams.set('gate_ticket', ticket.id);
      const ours = target.origin === this.base;

      const response = await fetch(target, {
        redirect: 'manual',
        headers: { ...(ours ? { Cookie: cookie, ...xff } : {}) },
        signal: AbortSignal.timeout(60_000),
      });

      if (ours) cookie = mergeCookies(cookie, cookieOf(response.headers));
      const location = response.headers.get('location');
      await response.body?.cancel();

      if (!location) break;
      url = new URL(location, target).href;
    }

    const user = await this.session(cookie);

    return { cookie, user, landed: url };
  }

  // ---- directory fixtures
  /** A Graph user, assigned to the app, who is not in the wiki yet. */
  graphUser(label: string, o: Parameters<FakeEntra['addUser']>[1] = {}, assign = true) {
    const user = this.fake.addUser(email(label), o);

    if (assign) this.fake.assign(user.id);

    return user;
  }
  hold(match: RegExp): Hold {
    return this.fake.hold(match);
  }
  graphBase = GRAPH;
}
