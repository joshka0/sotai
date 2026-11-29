// Test-side tools for the verified-email cases: a client of the fake Microsoft, a browser-less Microsoft sign-in,
// the directory sync trigger, polling probes, and the proof-table adapter. Everything goes through the product's
// routes and the fake; the proof table is read (and aged) by SQL only where the ADR names it (`account_email_proofs`).
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { expect as hardExpect, inject } from 'vitest';
import { Pool } from 'pg';
import { startServer, type RunningServer } from './stack.ts';
import { World, type Credential, type Pat, type Person, type Wire } from './world.ts';
import { APP_ID, SECRET, T1, T2, T3, type Identity, type Logged, type Mode } from './fakeMicrosoft.ts';

export { T1, T2, T3 };

export * from './proofRows.ts';

/**
 * The assertion of the verified-email cases. `VERIFIED_EMAIL_SOFT=1` turns every assertion into `expect.soft`, so one run on a
 * base without the feature lists every failing assertion of a case instead of the first: that run separates fixture
 * failures (exceptions, wrong setup) from product failures. The gate itself always runs hard.
 */
export const SOFT = process.env.VERIFIED_EMAIL_SOFT === '1';

export const expect: typeof hardExpect = SOFT ? (Object.assign(hardExpect.soft, hardExpect) as any) : hardExpect;

export const D1 = 'alpha-corp.example';

export const D2 = 'beta-corp.example';

/** The fake Microsoft, over its control API. */
export class Ms {
  constructor(readonly origin: string) {}
  get issuer() {
    return `${this.origin}/${T1}/v2.0`;
  }
  get graph() {
    return `${this.origin}/v1.0`;
  }
  private async call(op: string, body?: unknown, query = ''): Promise<any> {
    const res = await fetch(`${this.origin}/__control/${op}${query}`, {
      method: body === undefined ? 'GET' : 'POST',
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });

    return res.json();
  }
  reset() {
    return this.call('reset', {});
  }
  tenant(
    id: string,
    patch: {
      domains?: Array<{ id: string; isVerified: boolean }>;
      mode?: Mode;
      delayMs?: number;
      retryAfter?: string;
      assigned?: string[];
      assign?: string[];
      users?: unknown[];
      removeUsers?: string[];
    },
  ) {
    return this.call('tenant', { id, ...patch });
  }
  /** Domains verified in the tenant. */
  verified(tenant: string, ...domains: string[]) {
    return this.tenant(tenant, { domains: domains.map((id) => ({ id, isVerified: true })) });
  }
  async mark(): Promise<number> {
    return (await this.call('log')).total;
  }
  async since(mark: number, match?: (e: Logged) => boolean): Promise<Logged[]> {
    const { entries } = await this.call('log', undefined, `?since=${mark}`);

    return match ? entries.filter(match) : entries;
  }
  /** Token and Graph requests only (not the sign-in OIDC traffic). */
  async graphSince(mark: number, tenant?: string): Promise<Logged[]> {
    return this.since(mark, (e) => e.kind !== 'oidc' && (!tenant || e.tenant === tenant));
  }
  async hold(match: RegExp): Promise<{ id: string; arrived(ms?: number): Promise<boolean>; release(): Promise<void> }> {
    const { id } = await this.call('hold', { match: match.source });

    return {
      id,
      arrived: async (ms = 20_000) => {
        const until = Date.now() + ms;

        while (Date.now() < until) {
          if ((await this.call('held', undefined, `?id=${id}`)).arrived) return true;
          await new Promise((r) => setTimeout(r, 100));
        }

        return false;
      },
      release: async () => {
        await this.call('release', { id });
      },
    };
  }
  async ticket(identity: Identity): Promise<string> {
    return (await this.call('ticket', identity)).id;
  }
}

export interface EntraEnv {
  base: string;
  databaseUrl: string;
  origin: string;
}

/** The environment of a server that signs in with, and reads, the fake Microsoft. */
export function entraServerEnv(origin: string, overrides: Record<string, string> = {}): Record<string, string> {
  return {
    ENTRA_TENANT_ID: `${T1},${T2},${T3}`,
    ENTRA_CLIENT_ID: APP_ID,
    ENTRA_CLIENT_SECRET: SECRET,
    ENTRA_ISSUER: `${origin}/${T1}/v2.0`,
    ENTRA_GRAPH_URL: `${origin}/v1.0`,
    ENTRA_SYNC_INTERVAL_MINUTES: '0',
    ...overrides,
  };
}

/** A second server on the database of the first: a restart, a replica with other configuration, a scheduled-sync server. */
export async function extraServer(
  w: World,
  ms: Ms,
  overrides: Record<string, string>,
  label: string,
): Promise<{ server: RunningServer; world: World; log: string }> {
  const log = path.join(import.meta.dirname, 'artifacts', `${label}.log`);
  const server = await startServer(entraServerEnv(ms.origin, overrides), log, w.server.databaseUrl);
  const world = new World(server);
  world.admin = w.admin;

  return { server, world, log };
}

export interface SignedIn {
  person: Person | null;
  status: number;
  ms: number;
  location: string | null;
  cookie: string;
}

/**
 * Signs in with the fake Microsoft through the real OIDC redirect chain, without a browser.
 * The ticket names the identity the fake issues for this sign-in only, so sign-ins can overlap.
 */
export async function signInMicrosoft(w: World, ms: Ms, identity: Identity): Promise<SignedIn> {
  const started = Date.now();
  const ticket = await ms.ticket(identity);
  const jar = new Map<string, string>();

  const keep = (res: Response) => {
    for (const raw of res.headers.getSetCookie()) {
      const [pair] = raw.split(';');
      const i = pair.indexOf('=');
      jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
  };

  const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  let start: Response | undefined;

  for (let attempt = 0; attempt < 5; attempt++) {
    start = await fetch(new URL('/api/auth/sign-in/social', w.base), {
      method: 'POST',
      headers: { Origin: w.base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'entra', callbackURL: `${w.base}/`, errorCallbackURL: `${w.base}/?ssoError=1` }),
      signal: AbortSignal.timeout(30_000),
    });

    if (start.status !== 429) break;
    await new Promise((r) => setTimeout(r, 2000));
  }

  keep(start!);
  const first = (await start!.json()) as { url?: string };
  let url = first.url ?? '';
  let location: string | null = null;

  for (let hop = 0; hop < 10 && url; hop++) {
    const target = new URL(url, w.base);

    if (target.origin === ms.origin && !target.searchParams.has('gate_ticket')) target.searchParams.set('gate_ticket', ticket);

    const res = await fetch(target, {
      redirect: 'manual',
      headers: target.origin === w.base ? { Cookie: cookie(), Origin: w.base } : {},
      signal: AbortSignal.timeout(60_000),
    });

    if (target.origin === w.base) keep(res);
    location = res.headers.get('location');

    if (!location) {
      url = '';
      break;
    }

    url = new URL(location, target).href;

    if (new URL(url).origin === w.base && !new URL(url).pathname.startsWith('/api/auth/')) {
      location = url;
      break;
    }
  }

  const state = await w.http('/api/auth/state', 'GET', undefined, { cookie: cookie() });
  const user = state.body?.user;
  const person: Person | null = user?.id ? { id: user.id, email: user.email, name: user.name ?? '', username: '', cookie: cookie() } : null;

  return { person, status: state.status, ms: Date.now() - started, location, cookie: cookie() };
}

/** A Graph directory user and the identity that signs in as it. `upnOnly` leaves `mail` empty. */
export function msAccount(ms: Ms, w: World, tenant: string, domain: string, opts: { local?: string; upnOnly?: boolean; emailDomain?: string } = {}) {
  const local = opts.local ?? w.unique('ms').toLowerCase();
  const oid = randomUUID();
  const address = `${local}@${domain}`;
  const email = `${local}@${opts.emailDomain ?? domain}`;
  const graphUser = { id: oid, displayName: `Ms ${local}`, mail: opts.upnOnly ? null : address, userPrincipalName: address, accountEnabled: true };

  return {
    oid,
    local,
    email,
    graphUser,
    identity: { email, oid, tid: tenant, name: `Ms ${local}` } satisfies Identity,
    register: () => ms.tenant(tenant, { users: [graphUser] }),
  };
}

export async function runSync(w: World): Promise<Wire> {
  return w.http('/api/admin/entra-sync', 'POST', {}, w.as(w.admin));
}

export const entryOf = (wire: Wire, index = 0) => wire.body?.results?.[index];

export const MASKED = (email: string) => ({ person: { email }, status: 'error', error: 'no such user' });

/** Median wall time of `n` calls, in ms. */
export async function medianMs(n: number, call: () => Promise<unknown>): Promise<number> {
  const times: number[] = [];

  for (let i = 0; i < n; i++) {
    const t = Date.now();
    await call();
    times.push(Date.now() - t);
  }

  return times.sort((a, b) => a - b)[Math.floor(n / 2)];
}

// ---- The kit of the verified-email cases (A53-A81) ----
// All cases run against the Entra server of global-setup.ts (tenants T1, T2, T3 allowed; scheduled sync off).
// The proof table is probed by value (a row "belongs" to a user when its JSON holds the user id), so the gate
// assumes only what ADR 0036 names: the table `account_email_proofs` and the sources `entra_graph` and `pinned_invite`.

export const D3 = 'gamma-corp.example';

/** The directory every case starts from: each tenant verifies only its own domain and answers normally. */
export async function baseline(ms: Ms): Promise<void> {
  for (const [t, d] of [
    [T1, D1],
    [T2, D2],
    [T3, D3],
  ] as const)
    await ms.tenant(t, { domains: [{ id: d, isVerified: true }], mode: 'ok', delayMs: 0, retryAfter: '30' });
}

let entraWorldCache: World | undefined;

export function ew(): World {
  if (entraWorldCache) return entraWorldCache;
  const { base, databaseUrl, admin } = inject('entra');
  const w = new World({ base, databaseUrl, pool: new Pool({ connectionString: databaseUrl, max: 4 }), stop: async () => undefined });
  w.admin = admin;
  entraWorldCache = w;

  return w;
}

export function msCtl(): Ms {
  return new Ms(inject('entra').fake);
}

export interface EKit {
  w: World;
  ms: Ms;
  space: string;
  mgr: Person;
  mgrToken: Pat;
}

let ekitPromise: Promise<EKit> | undefined;

/** A space on the Entra server, managed by a password person (cookie and a write token). */
export function ekit(): Promise<EKit> {
  ekitPromise ??= (async () => {
    const w = ew();
    const ms = msCtl();
    const mgr = await w.person('Entra manager');
    const space = await w.space(w.admin, 'Verified space');
    await w.grant(space, 'user', mgr.id, 'manager');

    return { w, ms, space, mgr, mgrToken: await w.pat(mgr) };
  })();

  return ekitPromise;
}

export async function epage(k: EKit, title: string) {
  return k.w.page(k.w.admin, k.space, '', `${title} ${k.w.unique('')}`);
}

/** Waits until the fake Microsoft saw no request for `idleMs`: a sign-in's proof refresh after auth commit has finished. */
export async function quiet(ms: Ms, idleMs = 800, maxMs = 15_000): Promise<void> {
  const until = Date.now() + maxMs;
  let last = await ms.mark();
  let since = Date.now();

  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 150));
    const now = await ms.mark();

    if (now !== last) {
      last = now;
      since = Date.now();
    } else if (Date.now() - since >= idleMs) return;
  }
}

/** The Entra account row (binding) of a user, as JSON text. */
export async function bindingOf(w: World, userId: string): Promise<string> {
  return (await w.pool.query("SELECT row_to_json(a)::text AS r FROM accounts a WHERE user_id=$1 AND provider_id='entra'", [userId])).rows
    .map((r) => r.r)
    .join('\n');
}

export interface MsPerson {
  oid: string;
  email: string;
  local: string;
  person: Person;
  identity: Identity;
  graphUser: Record<string, unknown>;
}

/** A directory user that signs in through the fake Microsoft, then waits until its proof refresh is over. */
export async function msPerson(
  k: EKit,
  tenant: string,
  domain: string,
  opts: { local?: string; upnOnly?: boolean; emailDomain?: string; graph?: Record<string, unknown>; assign?: boolean } = {},
): Promise<MsPerson> {
  const a = msAccount(k.ms, k.w, tenant, domain, opts);
  const graphUser = { ...a.graphUser, ...(opts.graph ?? {}) };
  await k.ms.tenant(tenant, { users: [graphUser], ...(opts.assign ? { assign: [a.oid] } : {}) });
  const signed = await signInMicrosoft(k.w, k.ms, a.identity);
  expect(signed.person, `fixture: Microsoft sign-in of ${a.email} in tenant ${tenant}`).toBeTruthy();
  await quiet(k.ms);

  return { oid: a.oid, email: a.email, local: a.local, person: signed.person!, identity: a.identity, graphUser };
}

/** A directory user that the Entra sync provisions (T1, the sync's tenant). Never signs in. */
export async function syncedPerson(k: EKit, domain = D1): Promise<{ oid: string; email: string; userId: string }> {
  const a = msAccount(k.ms, k.w, T1, domain);
  await k.ms.tenant(T1, { users: [a.graphUser], assign: [a.oid] });
  const run = await runSync(k.w);
  expect(run.body?.outcome, `fixture: sync run ${run.text.slice(0, 300)}`).toBe('ok');
  await quiet(k.ms);
  const row = (await k.w.pool.query("SELECT user_id FROM accounts WHERE provider_id='entra' AND account_id=$1", [a.oid])).rows[0];
  expect(row, 'fixture: the sync bound the object id').toBeTruthy();

  return { oid: a.oid, email: a.email, userId: row.user_id };
}

/** Shares a page with emails; returns the wire. */
export function shareEmails(k: EKit, who: Credential, pageId: string, emails: string[], role: string): Promise<Wire> {
  return k.w.share(who, { node: { id: pageId }, people: emails.map((email) => ({ email })), role });
}

/** True when an email share of `email` resolves (a viewer grant on a fresh page is accepted); false when it is exactly the unknown result. */
export async function resolves(k: EKit, email: string, pageId?: string): Promise<boolean> {
  const page = pageId ?? (await epage(k, 'Probe')).id;
  const wire = await shareEmails(k, k.w.as(k.mgr), page, [email], 'viewer');
  expect(wire.status, `share of ${email}: ${wire.text.slice(0, 300)}`).toBe(200);
  const entry = entryOf(wire);

  if (entry?.status === 'granted') return true;
  expect(entry, `share of ${email}: an unresolved email is exactly the unknown result`).toEqual(MASKED(email));

  return false;
}

/** A raw account: a users row with no admission (the product cannot create one). */
export async function rawAccount(w: World, email: string): Promise<string> {
  return (
    await w.pool.query(
      "INSERT INTO users (id, email, name, is_admin, username, is_system) VALUES (gen_random_uuid(), $1, 'Raw account', false, $2, false) RETURNING id",
      [email, w.unique('raw').toLowerCase()],
    )
  ).rows[0].id;
}

/** A restart: another server on the same database (startup refresh and backfill run), stopped by the caller. */
export async function restart(k: EKit, label: string, overrides: Record<string, string> = {}) {
  const x = await extraServer(k.w, k.ms, overrides, label);

  return { ...x, stop: () => x.server.stop() };
}

/** Count of accepted Grant/Revoke kernel events. */
export async function grantEvents(w: World): Promise<number> {
  return Number(
    (await w.pool.query("SELECT count(*) AS n FROM authorization_log WHERE record->>'$'='Event' AND record->'command'->>'$' IN ('Grant','Revoke')")).rows[0].n,
  );
}

/**
 * A kit on its own server and fresh database, for the cases that run the Entra sync. The sync reads only T1 and plans
 * to remove every bound account outside T1's assigned scope, so sync cases must not share the database of the others.
 * T1's assignment list starts empty; `msPerson(..., { assign: true })` and `syncedPerson` add to it.
 */
export async function isolatedKit(label: string, overrides: Record<string, string> = {}): Promise<EKit & { stop(): Promise<void>; log: string }> {
  const ms = msCtl();
  await ms.tenant(T1, { assigned: [] });
  const log = path.join(import.meta.dirname, 'artifacts', `${label}.log`);
  const server = await startServer(entraServerEnv(ms.origin, overrides), log);
  const w = new World(server);
  await w.bootstrap();
  const mgr = await w.person('Isolated manager');
  const space = await w.space(w.admin, 'Isolated space');
  await w.grant(space, 'user', mgr.id, 'manager');

  return {
    w,
    ms,
    space,
    mgr,
    mgrToken: await w.pat(mgr),
    log,
    stop: async () => {
      await w.close();
      await server.stop();
    },
  };
}
