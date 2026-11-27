// Sends one kernel view over HTTP (CONTRACT.md, "Views") and compares the
// status and content with the kernel's answer.

import * as auth from '../auth/client.ts';
import { canonical, type Value } from '../authz/encoding.ts';
import { enc, routeMissing, sorted } from './answers.ts';
import { NotExpressible } from './expressible.ts';
import { ACTION_NAMES, ACTIONS, KIND_NAMES, roleName, toWire, TYPE_NAMES, type Obj } from './model.ts';
import type { World } from './world.ts';

const { http } = auth;

const withoutTime = (entry: unknown) => {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry;
  const { time: _time, ...rest } = entry as Record<string, unknown>;

  return rest;
};

const userIds = (value: unknown, into = new Set<string>()): Set<string> => {
  if (Array.isArray(value)) value.forEach((v) => userIds(v, into));
  else if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;

    if ((o.$ === 'Person' || o.$ === 'User') && typeof o.id === 'string') into.add(o.id);

    // Entries of other kinds name a person by a field: an invitation's user and inviter, an admin.
    for (const key of ['user', 'inviter', 'admin']) if (typeof o[key] === 'string') into.add(o[key] as string);

    for (const [k, v] of Object.entries(o)) if (k !== 'time') userIds(v, into);
  }

  return into;
};

// The additions of the audit answer (CONTRACT.md, `audit`): every entry has a `time` that is an ISO 8601
// instant, and `people`, when the answer has it, names only people that the entries name. The order is the
// kernel's and is compared with the entries, not derived from the times. 'ok', or what is wrong.
export function auditShape(body: any): string {
  const entries = body?.entries;

  if (!Array.isArray(entries)) return 'entries is not a list';

  for (const [k, e] of entries.entries()) {
    const t = typeof e?.time === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(e.time) ? Date.parse(e.time) : NaN;

    if (!Number.isFinite(t)) return `entry ${k} has no ISO time`;
  }

  if (body?.people === undefined) return 'ok';

  if (!Array.isArray(body.people)) return 'people is not a list';
  const named = userIds(entries);

  for (const p of body.people) if (typeof p?.id !== 'string' || !named.has(p.id)) return `people names ${String(p?.id)}, whom no entry names`;

  return 'ok';
}

export async function sendView(world: World, source: string, fn: string, args: Value[], expected: Value): Promise<void> {
  if (world.desync) return world.results.skip(fn, 'not run: the server state diverged earlier in this sequence');

  if (fn === 'reachable' || fn === 'tick' || fn === 'applyLive') return world.results.skip(fn, 'not in the HTTP gate (kernel internal or live session)');
  const state = args[0];
  let req: Obj;

  if (fn === 'groupNames' || fn === 'groupInfo') {
    req = { $: 'Request', subject: { $: 'User', id: args[1] }, now: -1, link: { $: 'None' } };
  } else {
    req = args[1] as Obj;
  }

  let who;

  try {
    who = await world.requestAuth(req);
  } catch (e) {
    if (e instanceof NotExpressible) return world.results.skip(fn, `not expressible: ${e.message}`);
    throw e;
  }

  if (world.desync) return world.results.skip(fn, 'not run: an Entra sign-in of the requester diverged');

  if ((req.now as number) >= 0) await world.setClock(req.now as number);
  const link = req.link as Obj;

  const query = (params: Record<string, string | undefined>) => {
    const all = { ...params, share: link.$ === 'Some' ? world.linkToken(link.value as number) : undefined };
    const q = Object.entries(all).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${enc(v!)}`).join('&');

    return q ? `?${q}` : '';
  };

  const node = (n: Value) => enc(world.ids.node(n as number));
  const call = (path: string, pattern: string) => ({ path, pattern: `GET ${pattern}` });
  let target: { path: string; pattern: string };
  // `want` is the expected status and body fields; `pick` takes the same
  // fields from the actual body.
  let want: { status: number; body?: unknown };
  let pick: (body: any) => unknown = (b) => b;
  const wire = (v: Value) => toWire(v, world.ids);

  switch (fn) {
    case 'check': case 'readAnswer': case 'recheck': {
      const r = (fn === 'check' ? args[3] : args[2]) as number;
      target = call(`/api/nodes/${node(r)}${query({})}`, '/api/nodes/:id');
      // FoundByAdminRead (rule 105) is a read: the answer is 200. No route exposes the marking (CONTRACT.md, decision 18).
      const found = (world.oracle.call('readAnswer', [state, req, r]) as Obj).$ !== 'NotFound';

      if (!found) want = { status: 404 };
      else {
        const can = Object.fromEntries(ACTIONS.map((a) => [ACTION_NAMES[a], world.oracle.call('check', [state, req, { $: a }, r]) === true]));
        want = { status: 200, body: { id: world.ids.node(r), type: KIND_NAMES[world.facts.kind(r)], role: roleName(world.oracle.call('recheck', [state, req, r]) as number), can } };
        pick = (b) => ({ id: b?.id, type: b?.type, role: b?.role, can: b?.can });
      }

      break;
    }

    case 'lookup': {
      const [, , action, kind, within] = args as [Value, Obj, Obj, Obj, Obj];
      target = call(`/api/nodes${query({ type: TYPE_NAMES[kind.$], can: ACTION_NAMES[action.$], within: within.$ === 'Some' ? world.ids.node(within.value as number) : undefined })}`, '/api/nodes?type&can&within');
      // Every space on the server holds a home page that the kernel state lacks (homes.ts): ask the kernel about the state with them.
      let answer = expected as Obj;
      let nodeId = (n: number) => world.ids.node(n);
      // A `within` that names no node of this state stays unknown: the home pages take the next free ids, and the view must not find them there.
      const knownWithin = within.$ === 'None' || world.facts.kind(within.value as number) > 0;

      if (world.homes.size > 0 && knownWithin) {
        try {
          const withHomes = world.withHomes(state, req.now as number);
          answer = world.oracle.call('lookup', [withHomes.state, ...args.slice(1)]) as Obj;
          nodeId = (n) => withHomes.ids.get(n) ?? world.ids.node(n);
        } catch (e) {
          if (e instanceof NotExpressible) return world.results.skip(fn, `not expressible: ${e.message}`);
          throw e;
        }
      }

      want = answer.$ === 'Results' ? { status: 200, body: sorted((answer.resources as number[]).map(nodeId)) } : { status: 404 };
      pick = (b) => sorted(b?.ids);
      break;
    }

    case 'listGrants': {
      target = call(`/api/nodes/${node(args[2])}/grants${query({})}`, '/api/nodes/:id/grants');
      const answer = expected as Obj;
      want = answer.$ === 'GrantResults' ? { status: 200, body: sorted(wire(answer.grants)) } : { status: 404 };
      pick = (b) => sorted(b?.grants);
      break;
    }

    case 'audit':
      // CONTRACT.md, `audit`: the kernel's entries in kernel order, each with the `time` of its event, and `people`.
      // The entries without `time` must equal the kernel's; the shape of the additions is checked apart.
      target = call(`/api/nodes/${node(args[2])}/audit${query({})}`, '/api/nodes/:id/audit');
      want = { status: 200, body: { entries: wire(expected), shape: 'ok' } };
      pick = (b) => ({ entries: Array.isArray(b?.entries) ? b.entries.map(withoutTime) : b?.entries, shape: auditShape(b) });
      break;
    case 'agentAudit':
      target = call(`/api/agents/${enc(world.ids.agent(args[2] as number))}/audit${query({})}`, '/api/agents/:id/audit');
      want = { status: 200, body: wire(expected) };
      pick = (b) => b?.entries;
      break;
    case 'spaceDirectory': {
      target = call(`/api/space-directory${query({})}`, '/api/space-directory');
      const norm = (xs: any) => sorted(Array.isArray(xs) ? xs.map((s: any) => ({ ...s, managers: sorted(s?.managers) })) : xs);
      want = { status: 200, body: norm(wire(expected)) };
      pick = (b) => norm(b?.spaces);
      break;
    }

    case 'groupNames':
      target = call('/api/me/groups', '/api/me/groups');
      want = { status: 200, body: sorted((expected as number[]).map((g) => world.ids.group(g))) };
      pick = (b) => sorted(b?.groups);
      break;
    case 'groupInfo': {
      target = call(`/api/groups/${enc(world.ids.group(args[2] as number))}`, '/api/groups/:key');
      const answer = expected as Obj;
      want = answer.$ === 'GroupDetails' ? { status: 200, body: { members: sorted(wire(answer.members)), synced: answer.synced } } : { status: 404 };
      pick = (b) => ({ members: sorted(b?.members), synced: b?.synced });
      break;
    }

    case 'adminMembershipAudit':
      target = call(`/api/admin-membership-log${query({})}`, '/api/admin-membership-log');
      want = { status: 200, body: wire(expected) };
      pick = (b) => b?.entries;
      break;
    default:
      return world.results.skip(fn, 'no HTTP view');
  }

  const r = await http(target.path, 'GET', undefined, who.auth);
  const detail = { source, request: { path: target.path, credential: who.credential }, kernelRequest: req, want, status: r.status, body: r.body ?? r.text.slice(0, 200) };

  if (who.expect401) {
    if (r.status === 401) return world.results.agree(fn);

    return world.results.mismatch(fn, routeMissing(r) ? `route missing: ${target.pattern}` : 'view answers other than 401 to an unusable credential', detail);
  }

  if (routeMissing(r)) return world.results.mismatch(fn, `route missing: ${target.pattern}`, detail);

  if (r.status === 404 && want.status === 404 && r.body?.reason !== 'not_found') return world.results.mismatch(fn, 'view 404 without reason not_found', detail);

  if (r.status !== want.status) {
    const cause = routeMissing(r)
      ? `route missing: ${target.pattern}`
      : r.status === 401 ? 'view answers 401 to a valid credential'
        : want.status === 404 && r.status === 200 ? 'view shows what the kernel hides'
          : want.status === 200 && r.status === 404 ? 'view hides what the kernel shows' : 'view answers a wrong status';

    return world.results.mismatch(fn, cause, detail);
  }

  if (want.status !== 200 || canonical(pick(r.body)) === canonical(want.body)) return world.results.agree(fn);
  world.results.mismatch(fn, `view content differs: ${fn}`, { ...detail, actual: pick(r.body) });
}
