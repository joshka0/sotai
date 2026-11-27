// The admin batch (CONTRACT.md, decision 18; rules 108 to 111, 117, 118):
// compares the answer of POST /api/admin/access/batch with the kernel's
// `AdminBatch` outcome, then reads back the grants and the space audit of
// the touched spaces, so that a partial or reordered write shows.

import type { Wire } from '../auth/client.ts';
import { canonical, type Value } from '../authz/encoding.ts';
import { ok, routeMissing } from './answers.ts';
import type { Obj } from './model.ts';
import type { World } from './world.ts';

// The answer of a batch that is accepted or refused by index.
const ANSWERED = 200;

// Compares the answer to one AdminBatch command with the kernel's outcome.
export async function sendBatch(world: World, source: string, kind: string, actor: Obj, cmd: Obj, now: number, expected: Obj, r: Wire, detail: object): Promise<void> {
  if (actor.$ !== 'Person') {
    // Rules 106 and 111. Any Bearer header on this route (an agent token, or the
    // SCIM token) is refused with 403 before authentication, usable or not.
    const label = `${kind} by ${actor.$ === 'Token' ? 'token' : 'sync'}`;

    if (r.status === 403) return world.results.agree(label);
    world.results.mismatch(label, routeMissing(r) ? 'route missing: POST /api/admin/access/batch' : ok(r) ? 'rule 111: an agent or the sync submits an admin batch' : r.status === 401 ? 'a Bearer header on the batch route is answered 401, not refused with 403 before authentication' : 'a Bearer header on the batch route is answered other than 403', detail);

    if (ok(r) && r.body?.ok === true) world.desync = 'a token batch was accepted';

    return;
  }

  if (expected.$ === 'Accepted') {
    if (ok(r) && r.status === ANSWERED && r.body?.ok === true) {
      world.results.agree(`${kind} accepted`);
      world.adopt(expected.state);

      return readBack(world, source, actor, cmd, now);
    }

    const cause = routeMissing(r)
      ? 'route missing: POST /api/admin/access/batch'
      : r.status === 401 ? 'answers 401 to a valid credential'
        : ok(r) ? 'a batch that the kernel accepts is not answered 200 {ok: true}' : 'refuses a batch the kernel accepts';

    world.results.mismatch(`${kind} accepted`, cause, { ...detail, expectedStatus: ANSWERED });
    world.desync = `${kind}: ${cause}`;

    return;
  }

  const reason = expected.reason as Obj;

  if (reason.$ !== 'BatchRefused') {
    // Forbidden (a person who is no admin) is 403; Invalid (an empty batch) is 400.
    const want = reason.$ === 'Forbidden' ? 403 : 400;

    if (r.status === want) return world.results.agree(kind);
    const accepted = ok(r) && r.body?.ok === true;
    world.results.mismatch(kind, routeMissing(r) ? 'route missing: POST /api/admin/access/batch' : accepted ? 'permits a command the kernel rejects' : `wrong rejection status (${reason.$} must be ${want})`, detail);

    if (accepted) world.desync = `${kind}: accepted a rejected batch`;

    return;
  }

  const list = (reason.refusals as Obj[]).map((f) => ({ index: f.index, reason: (f.reason as Obj).$ }));
  const refused = `${kind} refused by index`;

  if (ok(r) && r.body?.ok === true) {
    world.results.mismatch(refused, 'rule 110: a batch with a refused change is accepted', { ...detail, wantRefusals: list });
    world.desync = `${kind}: accepted a refused batch`;

    return;
  }

  if (!ok(r)) {
    const cause = routeMissing(r) ? 'route missing: POST /api/admin/access/batch' : r.status === 401 ? 'answers 401 to a valid credential' : 'a batch with refused changes is answered with an error status, not 200 {ok: false, refusals}';
    world.results.mismatch(refused, cause, { ...detail, wantRefusals: list });

    return;
  }

  if (r.status !== ANSWERED || r.body?.ok !== false) {
    world.results.mismatch(refused, 'a refused batch is not answered 200 {ok: false, refusals}', { ...detail, wantRefusals: list });

    return;
  }

  if (canonical(r.body.refusals as Value) !== canonical(list)) {
    world.results.mismatch(refused, 'rule 110: the refusals differ from the kernel (index, reason or order)', { ...detail, wantRefusals: list, gotRefusals: r.body.refusals });

    return;
  }

  world.results.agree(refused);

  return readBack(world, source, actor, cmd, now);
}

// After a batch of an admin: the grants and the space audit of each touched
// space, as that admin reads them. A refused batch must have changed nothing
// (rule 110); an accepted one must show its changes in list order, one audit
// entry each (rule 118).
async function readBack(world: World, source: string, actor: Obj, cmd: Obj, now: number) {
  if (actor.$ !== 'Person') return;
  const spaces = [...new Set((cmd.changes as Obj[]).map((c) => c.space as number))].slice(0, 3);
  const request = { $: 'Request', subject: { $: 'User', id: actor.id }, now, link: { $: 'None' } };

  for (const space of spaces) {
    for (const fn of ['listGrants', 'audit'] as const) {
      const args = [world.state, request, space];
      await world.view(`${source} after batch`, fn, args, world.oracle.call(fn, args));
    }
  }
}
