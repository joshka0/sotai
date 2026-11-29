// Sends one kernel command over HTTP and compares the answer with the
// kernel's Outcome. Also the rule 57 probes and the first sign-in flows.

import * as auth from '../auth/client.ts';
import type { Value } from '../authz/encoding.ts';
import { emailOf, ok, routeMissing, ulidLike, type Request } from './answers.ts';
import { sendBatch } from './batch.ts';
import { NotExpressible } from './expressible.ts';
import { Facts, REASONS, roleName, type Obj } from './model.ts';
import { route } from './routes.ts';
import type { World } from './world.ts';

const { http } = auth;

function send(req: Request) {
  return http(req.path, req.method, req.body, req.auth);
}

// Sends one kernel command. `expected` is the oracle's Outcome.
export async function sendCommand(world: World, source: string, args: Value[], expected: Obj): Promise<void> {
  const [, actor, cmd, now] = args as [Value, Obj, Obj, number];
  const kind = `apply ${cmd.$}`;

  if (world.desync) return world.results.skip(kind, 'not run: the server state diverged earlier in this sequence');
  await world.setClock(now);

  if (cmd.$ === 'FirstSignIn') return firstSignIn(world, source, kind, actor, cmd, expected);
  const accepted = expected.$ === 'Accepted';
  const { auth: credential, credential: label, usable } = await world.actorAuth(actor);

  if (world.desync) return world.results.skip(kind, 'not run: an Entra sign-in of the actor diverged');
  const req: Request = { ...route(world, actor, cmd), auth: credential, credential: label };
  const r = await send(req);
  const detail = { source, actor, command: cmd, request: { method: req.method, path: req.path, body: req.body, credential: label }, expected, status: r.status, body: r.body ?? r.text.slice(0, 200) };

  // A bearer credential on user removal is refused with 403 before the kernel (CONTRACT.md, decision 19).
  if (cmd.$ === 'DeleteUser' && actor.$ === 'Token') {
    if (r.status === 403) return world.results.agree(kind);
    world.results.mismatch(kind, routeMissing(r) ? `route missing: ${req.pattern}` : ok(r) ? 'permits a command the kernel rejects' : 'a bearer credential on user removal is not refused with 403', detail);

    if (ok(r)) world.desync = 'a token removed a user';

    return;
  }

  if (cmd.$ === 'AdminBatch' && actor.$ !== 'Person') return sendBatch(world, source, kind, actor, cmd, now, expected, r, detail);

  if (!usable) {
    if (accepted) throw new Error(`gate inconsistency: the kernel accepts a command of an unusable credential (${source})`);

    if (r.status === 401) return world.results.agree(kind);
    world.results.mismatch(kind, routeMissing(r) ? `route missing: ${req.pattern}` : ok(r) ? 'permits a command of a disabled, deleted, revoked or unknown subject' : 'answers other than 401 to an unusable credential', detail);

    if (ok(r)) world.desync = 'accepted a command with an unusable credential';

    return;
  }

  if (cmd.$ === 'AdminBatch') return sendBatch(world, source, kind, actor, cmd, now, expected, r, detail);

  if (accepted !== ok(r)) {
    const cause = routeMissing(r)
      ? `route missing: ${req.pattern}`
      : accepted
        ? r.status === 401 ? 'answers 401 to a valid credential' : 'refuses a command the kernel accepts'
        : 'permits a command the kernel rejects';

    world.results.mismatch(kind, cause, detail);
    world.desync = `${kind}: ${cause}`;

    return;
  }

  if (!accepted && actor.$ === 'Sync' && req.path.startsWith('/scim/v2/') && world.facts.scimTargetMissing(cmd)) {
    if (r.status === 404 && !routeMissing(r)) return world.results.agree(kind);

    return world.results.mismatch(kind, routeMissing(r) ? `route missing: ${req.pattern}` : 'a SCIM route does not answer 404 for an unknown or removed user or group', detail);
  }

  if (!accepted) {
    const [status, reason] = REASONS[((expected.reason as Obj).$)];

    if (r.status === status && r.body?.reason === reason) return world.results.agree(kind);
    const cause = routeMissing(r) ? `route missing: ${req.pattern}` : r.status !== status ? `wrong rejection status (${reason} must be ${status})` : 'missing or wrong reason code';

    return world.results.mismatch(kind, cause, detail);
  }

  // Both accepted: bind the ids the command created.
  const identity = cmd.$ === 'ProvisionUser' || cmd.$ === 'ConvertUser';

  if (identity && r.status !== 201) {
    world.results.mismatch(kind, `a ${cmd.$ === 'ProvisionUser' ? 'provisioning' : 'conversion'} answers ${r.status}, not 201`, detail);
    world.desync = `${kind}: wrong success status`;

    return;
  }

  const before = world.facts;
  world.adopt(expected.state);

  for (const [relation, n] of Facts.created(before, world.facts, ['Space', 'Folder', 'Page', 'LinkTarget', 'AgentOwner', 'KnownUser'])) {
    const id = r.body?.id;
    const needsToken = relation === 'LinkTarget' || relation === 'AgentOwner';
    const taken = [...world.nodes.values(), ...[...world.links.values()].map((l) => l.id), ...[...world.agents.values()].map((a) => a.id), ...[...world.users.values()].map((x) => x.id)].includes(id);

    if (typeof id !== 'string' || id === '' || taken || (needsToken && typeof r.body?.token !== 'string')) {
      world.results.mismatch(kind, taken ? 'create answers an id that is already in use' : 'create answers no id (or no token)', detail);
      world.desync = `${kind}: no usable id`;

      return;
    }

    if (relation === 'KnownUser') {
      // The user has no session until it signs in through Entra with the
      // externalId as its object id (below, and World.cookie).
      world.users.set(n, { email: emailOf(n), cookie: undefined, synced: true, stale: !world.facts.active(n), id, oid: (req.body as { externalId: string }).externalId });
    } else if (relation === 'LinkTarget') world.links.set(n, { id, token: r.body.token });
    else if (relation === 'AgentOwner') world.agents.set(n, { id, token: r.body.token });
    else world.nodes.set(n, id);

    if (relation === 'Space' && !(await bindHome(world, kind, n, detail))) return;
  }

  if (cmd.$ === 'ConvertUser') {
    const rec = world.users.get(cmd.user as number)!;

    if (r.body?.id !== rec.id) {
      world.results.mismatch(kind, 'a conversion answers an id other than the id of the converted user', { ...detail, id: rec.id });
      world.desync = `${kind}: conversion answered another user`;

      return;
    }

    // The conversion ends the account's browser sessions (rule 100). The
    // account then signs in through Entra with the new object id.
    rec.synced = true;
    rec.cookie = undefined;
    rec.oid = (req.body as { externalId: string }).externalId;
  }

  world.results.agree(kind);

  if (identity && world.facts.active(cmd.user as number)) await world.entraSignIn(cmd.user as number);

  if (cmd.$ === 'CreatePage') await pageProbes(world, source, actor, req, r.body.id, now);
}

// The server writes the template home page of a new space with the space
// (server/spaceHome.ts). Its manager reads it by path; the oracle side adds the
// page where a view needs it (World.withHomes).
async function bindHome(world: World, kind: string, space: number, detail: object): Promise<boolean> {
  const manager = world.facts.list.find((f) => (f.relation as Obj).$ === 'GrantUser' && f.object === space)?.subject as number | undefined;
  const cookie = manager === undefined ? undefined : await world.cookie(manager);
  const r = await http(`/api/resolve?space=${encodeURIComponent(world.ids.node(space))}&path=index.md`, 'GET', undefined, { cookie });

  if (ok(r) && typeof r.body?.id === 'string' && r.body.id !== '') {
    world.homes.set(space, r.body.id);

    return true;
  }

  world.results.mismatch(kind, 'a new space has no home page index.md that its manager can read', { ...detail, resolve: { status: r.status, body: r.body } });
  world.desync = `${kind}: no home page`;

  return false;
}

// Rule 57 probes after an accepted page create.
async function pageProbes(world: World, source: string, actor: Obj, req: Request, id: string, now: number) {
  const retry = await send(req);
  const detail = { source, request: { method: req.method, path: req.path, body: req.body, credential: req.credential } };

  if (ok(retry) && retry.body?.id === id) world.results.agree('probe retry key');
  else {
    world.results.mismatch('probe retry key', ok(retry) ? 'rule 57: a retry with the same key creates another page' : 'rule 57: a retry with the same key is refused', { ...detail, first: id, status: retry.status, body: retry.body });

    if (ok(retry)) world.desync = 'a retried page create made a second page';
  }

  const reqSubject: Obj = actor.$ === 'Token' ? { $: 'Agent', id: actor.id } : { $: 'User', id: actor.id };
  const request = { $: 'Request', subject: reqSubject, now, link: { $: 'None' } };
  const pages = world.facts.objects('Page').filter((p) => world.facts.alive(p));
  const hidden = pages.find((p) => (world.oracle.call('readAnswer', [world.state, request, p]) as Obj).$ === 'NotFound');
  const probes = [hidden === undefined ? undefined : world.ids.node(hidden), ulidLike(++world.counter, 'unused')].filter((x): x is string => x !== undefined);

  for (const probeId of probes) {
    const body = { ...(req.body as object), retryKey: ulidLike(++world.counter, 'probe'), id: probeId };
    const r = await http(req.path, 'POST', body, req.auth);
    const what = probeId === probes[0] && hidden !== undefined ? 'probe page id of a hidden page' : 'probe unused page id';

    if (r.status === 400 && r.body?.reason === 'invalid') {
      world.results.agree(what);
      continue;
    }

    const cause = r.status === 409 ? 'rule 57: 409 reveals that a page id exists' : ok(r) ? 'rule 57: POST /api/pages accepts a client-chosen id' : 'rule 57: a client-chosen id is not answered 400 invalid';
    world.results.mismatch(what, cause, { ...detail, body, status: r.status, response: r.body });

    if (ok(r)) world.desync = 'a page create with a client id was accepted';
  }
}

async function firstSignIn(world: World, source: string, kind: string, actor: Obj, cmd: Obj, expected: Obj) {
  if (actor.$ !== 'SignIn') throw new NotExpressible('first sign-in by an actor other than the sign-in system');
  const u = cmd.user as number;
  const email = world.users.get(u)?.email ?? emailOf(u);
  const synced = cmd.synced === true;
  const invitation = cmd.invitation as Obj;
  let cookie: string | undefined;
  let detail: object = { source, command: cmd, expected };

  if (synced) {
    cookie = await world.target.sso(email);
  } else {
    const inviter = invitation.$ === 'Some' ? ((invitation.value as Obj).inviter as number) : [...world.users.keys()].sort((a, b) => a - b).find((a) => world.facts.admin(a));

    if (inviter === undefined || !world.facts.admin(inviter)) throw new NotExpressible('an invitation from someone who is not an active instance admin');

    const grants = invitation.$ === 'Some'
      ? ((invitation.value as Obj).grants as Obj[]).map((g) => ({ node: world.ids.node(g.resource as number), role: roleName(g.role as number) }))
      : undefined;

    const res = await world.inviteAndAccept(await world.cookie(inviter), email, grants);
    cookie = res.cookie;
    detail = { ...detail, inviter, grants, step: res.step, status: res.status, body: res.body };
  }

  const accepted = expected.$ === 'Accepted';

  if (accepted !== (cookie !== undefined)) {
    world.results.mismatch(kind, accepted ? 'sign-in refuses an account the kernel admits' : 'sign-in admits an account the kernel refuses', detail);
    world.desync = `${kind}: account state diverged`;

    return;
  }

  world.results.agree(kind);

  if (!accepted) return;
  world.adopt(expected.state);
  world.users.set(u, { email, cookie, synced, stale: false, id: await world.userId(cookie!) });
}

