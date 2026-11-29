// The gate's model of one server instance: the kernel state the oracle
// holds, the server ids and credentials that realize it, and the code that
// sends each kernel command and view as HTTP (CONTRACT.md) and compares the
// answer with the oracle.

import * as auth from '../auth/client.ts';
import type { Value } from '../authz/encoding.ts';
import type { Oracle } from '../authz/oracle.ts';
import { emailOf, ok, routeMissing, type UserRec } from './answers.ts';
import { sendCommand } from './commands.ts';
import { NotExpressible } from './expressible.ts';
import { SCIM_TOKEN, type Target } from './harness.ts';
import { withHome } from './homes.ts';
import { Facts, type IdMap, type Obj } from './model.ts';
import type { Results } from './results.ts';
import { sendView } from './views.ts';

export { inexpressible, NotExpressible } from './expressible.ts';

const { http, bootstrapEmail } = auth;

type Auth = auth.Auth;

const enc = encodeURIComponent;

export class World {
  users = new Map<number, UserRec>();
  nodes = new Map<number, string>([[0, 'instance']]);
  // Kernel space -> server id of the home page that the server wrote with it (homes.ts).
  homes = new Map<number, string>();
  links = new Map<number, { id: string; token: string }>();
  agents = new Map<number, { id: string; token: string }>();
  state!: Value;
  facts!: Facts;
  desync: string | undefined;
  private clock: number | undefined;
  counter = 0;

  constructor(
    readonly oracle: Oracle,
    readonly target: Target,
    readonly results: Results,
    // Server time (ms since epoch) of kernel time 0. One kernel tick is one second.
    readonly base: number,
  ) {}

  readonly ids: IdMap = {
    user: (n) => this.users.get(n)?.id ?? `absent-user-${n}`,
    node: (n) => this.nodes.get(n) ?? `absent-node-${n}`,
    group: (n) => (n === 0 ? 'everyone' : `g${n}`),
    agent: (n) => this.agents.get(n)?.id ?? `absent-agent-${n}`,
    link: (n) => this.links.get(n)?.id ?? `absent-link-${n}`,
    time: (n) => this.base + n * 1000,
  };

  // `state` with the home page of every space this server made: the oracle side of
  // the page that CreateSpace writes on the server (homes.ts). The pages get kernel
  // ids above every id of `state`; `ids` gives their server ids.
  withHomes(state: Value, now: number): { state: Value; ids: Map<number, string> } {
    const kernel = {
      facts: (s: Value) => new Facts(this.oracle.snapshot(s) as Obj[]),
      check: (s: Value, request: Obj, action: Obj, resource: number) => this.oracle.call('check', [s, request, action, resource]) === true,
      apply: (s: Value, actor: Obj, command: Obj, at: number) => this.oracle.call('apply', [s, actor, command, at]) as Obj,
    };

    const ids = new Map<number, string>();
    let current = state;

    for (const [space, server] of this.homes) {
      if (!kernel.facts(current).alive(space)) continue;
      const next = withHome(kernel, current, space, now);

      if (!next) throw new NotExpressible(`nobody may create in space ${space}, so the oracle cannot add its home page`);
      current = next.state;
      ids.set(next.home, server);
    }

    return { state: current, ids };
  }

  linkToken(n: number) {
    return this.links.get(n)?.token ?? `absent-link-token-${n}`;
  }
  agentToken(n: number) {
    return this.agents.get(n)?.token ?? `folio_pat_absent${n}`;
  }

  async setClock(kernelNow: number) {
    const ms = this.ids.time(kernelNow);

    if (this.clock === ms) return;
    await this.target.setClock(ms);
    this.clock = ms;
  }

  adopt(state: Value) {
    this.state = state;
    this.facts = new Facts(this.oracle.snapshot(state) as Obj[]);

    for (const [u, rec] of this.users) if (!this.facts.active(u)) rec.stale = true;
  }

  async userId(cookie: string): Promise<string | undefined> {
    const r = await http('/api/auth/get-session', 'GET', undefined, { cookie });
    const id = r.body?.user?.id;

    return typeof id === 'string' ? id : undefined;
  }

  // The cookie of user u, after a fresh sign-in if the user was inactive.
  async cookie(u: number): Promise<string | undefined> {
    const rec = this.users.get(u);

    if (!rec) return undefined;

    // A provisioned or converted user has no session until it signs in through
    // Entra with its object id (rule 98); a converted user lost its sessions (rule 100).
    if (rec.oid !== undefined && (rec.cookie === undefined || rec.stale) && this.facts.active(u)) {
      await this.entraSignIn(u);

      return rec.cookie;
    }

    if (!rec.cookie) return undefined;

    if (rec.stale && this.facts.active(u)) {
      rec.stale = false;

      if (rec.synced) rec.cookie = (await this.target.sso(rec.email)) ?? rec.cookie;
      else {
        const { r, browser } = await auth.login(rec.email);

        if (ok(r) && browser.cookie) rec.cookie = browser.cookie;
        else this.results.note('relogin', `sign-in of active user ${u} refused with ${r.status}`);
      }
    }

    return rec.cookie;
  }

  // Entra sign-in of a provisioned or converted user, with the object id that
  // the sync sent. Rule 98: it opens the Sotai account that the sync made or
  // converted, and no other.
  async entraSignIn(u: number) {
    const rec = this.users.get(u)!;
    const cookie = await this.target.sso(rec.email, rec.oid);
    const id = cookie === undefined ? undefined : await this.userId(cookie);
    const detail = { user: u, email: rec.email, oid: rec.oid, expectedId: rec.id, openedId: id };

    if (cookie !== undefined && id === rec.id) {
      rec.cookie = cookie;
      rec.stale = false;

      return this.results.agree('entra sign-in by object id');
    }

    this.results.mismatch('entra sign-in by object id', cookie === undefined ? 'rule 98: an Entra sign-in with the object id of an active provisioned or converted user is refused' : 'rule 98: an Entra sign-in with the object id opens another account than the provisioned or converted one', detail);
    this.desync = `entra sign-in of user ${u}`;
  }

  async inviteAndAccept(inviterCookie: string | undefined, email: string, grants?: unknown[]) {
    const body = grants === undefined ? { email } : { email, grants };
    const invite = await http('/api/invites', 'POST', body, { cookie: inviterCookie });

    if (!ok(invite) || typeof invite.body?.url !== 'string') return { ok: false, step: 'invite', status: invite.status, body: invite.body };
    const token = new URL(invite.body.url, 'http://127.0.0.1:4880').pathname.split('/').at(-1)!;
    const { r, browser } = await auth.accept(token, email);

    if (!ok(r) || !browser.cookie) return { ok: false, step: 'accept', status: r.status, body: r.body };

    return { ok: true, cookie: browser.cookie };
  }

  // Realizes a kernel Genesis over HTTP on a freshly reset target.
  async setup(genesis: Obj) {
    const seed = new Facts(genesis.seed as Obj[]);
    const admin = genesis.admin as number;
    const directory = genesis.directory as number[];
    const knownOnly = seed.objects('KnownUser').filter((u) => u !== admin && !directory.includes(u));

    if (seed.synced(admin)) throw new NotExpressible('the bootstrap admin is a synced user');

    if (knownOnly.some((u) => seed.synced(u))) throw new NotExpressible('a known, never active, synced user');
    this.adopt(genesis);
    await this.setClock(0);

    const { r, browser } = await auth.signup(bootstrapEmail);
    const adminCookie = ok(r) && browser.cookie ? browser.cookie : undefined;

    if (!adminCookie) this.results.setup('bootstrap admin sign-up refused', { status: r.status, body: r.body });
    this.users.set(admin, { email: bootstrapEmail, cookie: adminCookie, synced: false, stale: false, id: adminCookie && (await this.userId(adminCookie)) });

    for (const u of [...directory, ...knownOnly]) {
      const email = emailOf(u);
      let cookie: string | undefined;

      if (seed.synced(u)) {
        cookie = await this.target.sso(email);

        if (!cookie) this.results.setup('Entra SSO first sign-in refused', { user: u });
      } else {
        const res = await this.inviteAndAccept(adminCookie, email);
        cookie = res.cookie;

        if (!res.ok) this.results.setup(`invitation ${res.step} refused`, { user: u, status: res.status, body: res.body });
      }

      const rec: UserRec = { email, cookie, synced: seed.synced(u), stale: false, id: cookie && (await this.userId(cookie)) };
      this.users.set(u, rec);

      if (!rec.id) continue;

      // A known user who is not active: the only HTTP form is an account that
      // an admin disabled (CONTRACT.md, decision 5).
      const disable = seed.flag('SyncDisabled', u)
        ? await http(`/scim/v2/Users/${enc(rec.id)}`, 'PATCH', { Operations: [{ op: 'replace', path: 'active', value: false }] }, { token: SCIM_TOKEN })
        : seed.flag('LocalDisabled', u) || knownOnly.includes(u)
          ? await http(`/api/users/${enc(rec.id)}`, 'PATCH', { disabled: true }, { cookie: adminCookie })
          : undefined;

      if (disable && !ok(disable)) this.results.setup(routeMissing(disable) ? 'route missing: SCIM user status' : 'disabling a seed user refused', { user: u, status: disable.status });

      if (disable) rec.stale = true;
    }

    for (const g of seed.objects('SyncedGroup')) {
      const res = await http('/scim/v2/Groups', 'POST', { externalId: this.ids.group(g), displayName: this.ids.group(g) }, { token: SCIM_TOKEN });

      if (!ok(res)) this.results.setup(routeMissing(res) ? 'route missing: POST /scim/v2/Groups' : 'SCIM group create refused', { group: g, status: res.status });
    }
  }

  async actorAuth(actor: Obj): Promise<{ auth: Auth; credential: string; usable: boolean }> {
    switch (actor.$) {
      case 'Person': {
        const u = actor.id as number;

        return { auth: { cookie: await this.cookie(u) }, credential: `session of user ${u}`, usable: this.facts.active(u) };
      }

      case 'Token': {
        const a = actor.id as number;

        return { auth: { token: this.agentToken(a) }, credential: `token of agent ${a}`, usable: this.facts.agentUsable(a) };
      }

      case 'Sync': return { auth: { token: SCIM_TOKEN }, credential: 'SCIM token', usable: true };
      default: throw new NotExpressible(`actor ${actor.$}`);
    }
  }

  // Why user u has no session to send. An active user gets one through a
  // sign-in flow (cookie), so only users who cannot sign in reach here.
  private noSession(u: number): string {
    if (!this.facts.known(u)) return 'a request by an unknown user id (no account, so no credential exists)';

    if (this.facts.flag('UserDeleted', u)) return 'a request by a removed user who has no session';

    if (!this.facts.active(u)) return 'a request by a user who cannot sign in (provisioned inactive, or disabled by the sync) and has no session';

    return 'a request by an active user whose sign-in opened no session';
  }

  // Credentials of a view request, or undefined when HTTP cannot express it.
  async requestAuth(req: Obj): Promise<{ auth: Auth; credential: string; expect401: boolean }> {
    const s = req.subject as Obj;

    switch (s.$) {
      case 'User': {
        const u = s.id as number;
        const cookie = await this.cookie(u);

        if (!cookie) throw new NotExpressible(this.noSession(u));

        return { auth: { cookie }, credential: `session of user ${u}`, expect401: !this.facts.active(u) };
      }

      case 'Agent': {
        const a = s.id as number;

        return { auth: { token: this.agentToken(a) }, credential: `token of agent ${a}`, expect401: !this.facts.agentUsable(a) };
      }

      case 'Anonymous': return { auth: {}, credential: 'none', expect401: false };
      default: throw new NotExpressible('a request by a group');
    }
  }

  // Sends one kernel command. `expected` is the oracle's Outcome.
  apply(source: string, args: Value[], expected: Obj): Promise<void> {
    return sendCommand(this, source, args, expected);
  }

  view(source: string, fn: string, args: Value[], expected: Value): Promise<void> {
    return sendView(this, source, fn, args, expected);
  }
}
