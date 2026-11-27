// Self-check targets: an in-process HTTP server on 127.0.0.1:4880 that
// implements CONTRACT.md on top of a compiled kernel. It is gate scaffolding,
// not layer 2: no database, no Better Auth, no Git, one process.
//
// - mode "reference" with the proven kernel must pass the gate (failure list
//   item 24).
// - mode "permit-all" accepts every command and shows every node (item 22).
// - mode "reference" with a mutant kernel (one changed rule) must fail
//   (item 23).

import http from 'node:http';
import * as auth from '../auth/client.ts';
import type { Value } from '../authz/encoding.ts';
import { ROOT } from '../authz/oracle.ts';
import { SCIM_TOKEN, type Target } from './harness.ts';
import { Facts, REASONS, roleNat, toWire, type Obj } from './model.ts';
import type { Kernel } from './mutants.ts';
import { withHome } from './homes.ts';
import { identityRoutes } from './stub-identity-routes.ts';
import { nodeRoutes } from './stub-node-routes.ts';
import { HttpError, Instance, type Ctx, type Handler, type Who } from './stub-state.ts';

export { BEHAVIOUR_MUTANTS, buildMutant, loadKernel, MUTANTS } from './mutants.ts';

export class StubTarget implements Target {
  label: string;
  private server: http.Server | undefined;
  i = new Instance();
  private clock = Date.now();
  private routes: Array<{ method: string; parts: string[]; handler: Handler }> = [];

  constructor(readonly kernel: Kernel, readonly mode: 'reference' | 'permit-all' | 'batch-partial' | 'audit-person-duplicate', label: string, readonly note: string) {
    this.label = label;
    this.register();
  }

  describe() {
    return [`Target: in-process stub \`${this.label}\` (${this.note}), kernel build \`${this.kernel.file.replace(ROOT + '/', '')}\`.`];
  }

  async open() {
    this.server = http.createServer((req, res) => void this.serve(req, res));
    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject);
      this.server!.listen(4880, '127.0.0.1', () => resolve());
    });
  }
  async reset() {
    this.i = new Instance();
  }
  async setClock(ms: number) {
    this.clock = ms;
  }
  async sso(email: string, oid?: string) {
    const browser = new auth.Browser();
    const r = await auth.http('/stub/sso', 'POST', { email, oid }, {}, browser);

    return r.status === 201 && browser.cookie ? browser.cookie : undefined;
  }
  async close() {
    if (!this.server) return;
    this.server.closeAllConnections();
    await new Promise<void>((resolve) => this.server!.close(() => resolve()));
  }

  // ---- kernel access ----

  facts(): Facts {
    return new Facts(this.i.state === undefined ? [] : (this.kernel.call('kernel/replay:snapshot', [this.i.state]) as Obj[]));
  }

  actor(who: Who): Obj {
    const facts = this.facts();

    switch (who.kind) {
      case 'user':
        if (!facts.active(who.nat)) throw new HttpError(401, 'unauthenticated');

        return { $: 'Person', id: who.nat };
      case 'agent':
        if (!facts.agentUsable(who.nat)) throw new HttpError(401, 'unauthenticated');

        return { $: 'Token', id: who.nat };
      case 'sync':
        return { $: 'Sync' };
      default:
        throw new HttpError(401, 'unauthenticated');
    }
  }

  request(ctx: Ctx): Obj {
    const facts = this.facts();
    const share = ctx.query.get('share');
    const link: Obj = share === null ? { $: 'None' } : { $: 'Some', value: this.i.linkTokens.get(share) ?? this.i.link.kernel(`token:${share}`) };
    let subject: Obj;

    switch (ctx.who.kind) {
      case 'user':
        if (!facts.active(ctx.who.nat)) throw new HttpError(401, 'unauthenticated');
        subject = { $: 'User', id: ctx.who.nat };
        break;
      case 'agent':
        if (!facts.agentUsable(ctx.who.nat)) throw new HttpError(401, 'unauthenticated');
        subject = { $: 'Agent', id: ctx.who.nat };
        break;
      case 'anon':
        subject = { $: 'Anonymous' };
        break;
      default:
        throw new HttpError(401, 'unauthenticated');
    }

    return { $: 'Request', subject, now: this.clock, link };
  }

  decide(actor: Obj, command: Obj): Obj {
    if (this.i.state === undefined) throw new HttpError(401, 'unauthenticated');

    return this.mode === 'permit-all'
      ? { $: 'Accepted', state: { $: 'Event', before: this.i.state, actor, command, now: this.clock } }
      : (this.kernel.call('apply', [this.i.state, actor, command, this.clock]) as Obj);
  }

  // The admin batch (CONTRACT.md, decision 18): 200 {ok: true}, or 200 with the
  // refusals by index. Any other rejection keeps the generic status and reason.
  batch(ctx: Ctx, changes: Obj[]): { status: number; body: unknown } {
    const actor = this.actor(ctx.who);
    const command: Obj = { $: 'AdminBatch', changes };
    const outcome = this.decide(actor, command);

    if (outcome.$ === 'Accepted') {
      this.i.state = outcome.state;

      return { status: 200, body: { ok: true } };
    }

    const reason = outcome.reason as Obj;

    if (reason.$ !== 'BatchRefused') throw new HttpError(reason.$ === 'Forbidden' ? 403 : 400, reason.$ === 'Forbidden' ? 'forbidden' : 'invalid');
    const refusals = reason.refusals as Obj[];

    if (this.mode === 'batch-partial') {
      // The fault: the changes that were allowed apply although another was refused.
      const refused = new Set(refusals.map((f) => f.index));
      const allowed = changes.filter((_, k) => !refused.has(k));
      const partial = allowed.length === 0 ? undefined : (this.kernel.call('apply', [this.i.state!, actor, { $: 'AdminBatch', changes: allowed }, this.clock]) as Obj);

      if (partial?.$ === 'Accepted') this.i.state = partial.state;
    }

    return { status: 200, body: { ok: false, refusals: refusals.map((f) => ({ index: f.index, reason: (f.reason as Obj).$ })) } };
  }

  // Applies a command. Returns the (relation, kernel id) pairs it created.
  run(actor: Obj, command: Obj): Array<[string, number]> {
    const outcome = this.decide(actor, command);

    if (outcome.$ === 'Rejected') {
      const [status, reason] = REASONS[(outcome.reason as Obj).$];
      throw new HttpError(status, reason);
    }

    const before = this.facts();
    this.i.state = outcome.state;

    return Facts.created(before, this.facts(), ['Space', 'Folder', 'Page', 'LinkTarget', 'AgentOwner']);
  }

  // The real server writes the template home page in the transaction that creates the space (server/spaceHome.ts).
  addHome(space: number) {
    const next = withHome(
      {
        facts: (state) => new Facts(this.kernel.call('kernel/replay:snapshot', [state]) as Obj[]),
        check: (state, request, action, resource) => this.kernel.call('check', [state, request, action, resource]) === true,
        apply: (state, actor, command, now) => this.kernel.call('apply', [state, actor, command, now]) as Obj,
      },
      this.i.state!,
      space,
      this.clock,
    );

    if (next === undefined) throw new Error('stub: nobody may create the home page of a new space');
    this.i.state = next.state;
    this.i.homes.set(space, next.home);
  }

  exec(ctx: Ctx, command: Obj, status = 200): { status: number; body?: unknown } {
    const created = this.run(this.actor(ctx.who), command);
    const body: Record<string, unknown> = { ok: true };

    for (const [relation, n] of created) {
      if (relation === 'LinkTarget') {
        const token = this.i.secret('lt_');
        this.i.linkTokens.set(token, n);
        Object.assign(body, { id: this.i.link.server(n), token });
      } else if (relation === 'AgentOwner') {
        const token = this.i.secret('sotai_pat_stub');
        this.i.tokens.set(token, n);
        Object.assign(body, { id: this.i.agent.server(n), token });
      } else body.id = this.i.node.server(n);
    }

    return { status: created.length > 0 ? 201 : status, body };
  }

  subject(type: string, id: string): Obj {
    switch (type) {
      case 'user': return { $: 'User', id: this.i.user.kernel(id) };
      case 'group': return { $: 'Group', id: this.i.group.kernel(id) };
      case 'agent': return { $: 'Agent', id: this.i.agent.kernel(id) };
      case 'anonymous': return { $: 'Anonymous' };
    }

    throw new HttpError(400, 'invalid');
  }
  role(name: unknown): number {
    const n = roleNat(name);

    if (n < 1) throw new HttpError(400, 'invalid');

    return n;
  }
  scopes(value: unknown): Obj {
    if (value === null || value === undefined) return { $: 'None' };

    if (!Array.isArray(value)) throw new HttpError(400, 'invalid');

    return { $: 'Some', value: value.map((s) => this.i.node.kernel(String(s))) };
  }
  wire(v: Value) {
    return toWire(v, this.i.idMap);
  }
  // For each entry of the kernel's `space_events(state, space)`, newest first, the time of the event that wrote
  // it: an event wrote the entries by which its state's list is longer than the list of the state before it.
  auditTimes(state: Value, space: number): string[] {
    const times: string[] = [];
    let at = state as Obj;
    let count = (this.kernel.call('kernel/audits:space_events', [at, space]) as Value[]).length;

    while (at.$ === 'Event') {
      const before = at.before as Obj;
      const earlier = (this.kernel.call('kernel/audits:space_events', [before, space]) as Value[]).length;

      for (let k = earlier; k < count; k++) times.push(new Date(at.now as number).toISOString());
      at = before;
      count = earlier;
    }

    return times;
  }
  session(n: number) {
    const token = this.i.secret('s_');
    this.i.sessions.set(token, n);

    return `stub_session=${token}; Path=/; HttpOnly; SameSite=Lax`;
  }

  // ---- routes (CONTRACT.md) ----

  on(method: string, path: string, handler: Handler) {
    this.routes.push({ method, parts: path.split('/').filter(Boolean), handler });
  }

  private register() {
    identityRoutes(this);
    nodeRoutes(this);
  }

  private who(req: http.IncomingMessage): { who: Who; cookie?: string } {
    const header = req.headers.authorization;

    if (header !== undefined) {
      const token = /^Bearer (.+)$/.exec(header)?.[1];

      if (token === SCIM_TOKEN) return { who: { kind: 'sync' } };
      const agent = token === undefined ? undefined : this.i.tokens.get(token);

      if (agent === undefined) throw new HttpError(401, 'unauthenticated');

      return { who: { kind: 'agent', nat: agent } };
    }

    const cookie = /(?:^|;\s*)stub_session=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];

    if (cookie === undefined) return { who: { kind: 'anon' } };
    const user = this.i.sessions.get(cookie);

    if (user === undefined) throw new HttpError(401, 'unauthenticated');

    return { who: { kind: 'user', nat: user }, cookie };
  }

  private async serve(req: http.IncomingMessage, res: http.ServerResponse) {
    let text = '';

    for await (const chunk of req) text += chunk;

    const reply = (status: number, body: unknown, cookie?: string) => {
      const headers: Record<string, string> = { 'content-type': 'application/json', connection: 'close' };

      if (cookie) headers['set-cookie'] = cookie;
      res.writeHead(status, headers).end(JSON.stringify(body));
    };

    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1:4880');
      // Any Bearer header on the batch route is refused before authentication (CONTRACT.md, decision 18).
      // The same holds for DELETE /api/users/:id (decision 19).
      const bearerRefused = url.pathname === '/api/admin/access/batch' || (req.method === 'DELETE' && url.pathname.startsWith('/api/users/'));

      if (bearerRefused && req.headers.authorization !== undefined) return reply(403, { error: 'forbidden', reason: 'forbidden' });
      const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
      const route = this.routes.find((r) => r.method === req.method && r.parts.length === parts.length && r.parts.every((p, k) => p.startsWith(':') || p === parts[k]));

      if (!route) return reply(404, { message: `Route ${req.method}:${url.pathname} not found`, error: 'Not Found', statusCode: 404 });
      const params = Object.fromEntries(route.parts.flatMap((p, k) => (p.startsWith(':') ? [[p.slice(1), parts[k]]] : [])));
      const identity = url.pathname.startsWith('/api/auth/') || url.pathname === '/stub/sso' || url.pathname.startsWith('/api/invite/') ? { who: { kind: 'anon' } as Who, cookie: undefined } : this.who(req);
      const cookie = /(?:^|;\s*)stub_session=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];
      const out = route.handler({ who: identity.who, body: text ? JSON.parse(text) : undefined, query: url.searchParams, params, cookie });
      reply(out.status, out.body ?? {}, out.cookie);
    } catch (e) {
      if (e instanceof HttpError) return reply(e.status, { error: e.reason, reason: e.status === 401 ? undefined : e.reason });
      reply(500, { error: e instanceof Error ? e.message : String(e) });
    }
  }
}
