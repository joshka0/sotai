// Shared parts of the revision 15 closed cases: the case type, projections of
// answers into short words, and call builders. The tables are in
// matrix-read-cases.ts, matrix-change-cases.ts and matrix-batch-cases.ts.

import type { Value } from './encoding.ts';
import type { FunctionName } from './oracle.ts';
import * as W from './matrix-world.ts';
import { action, agent, batch, EVERYONE, grant, group, person, request, revoke, spaceGrant, spaceRevoke, user, type Obj, type Step } from './matrix-world.ts';

export type Projection = (answer: Value) => Value;

export interface Case {
  rule: number;
  name: string;
  world: Step[];
  fn: FunctionName;
  // The arguments after the state.
  rest: Value[];
  pin: Value;
  project?: Projection;
}

// The answer of `apply`, `readAnswer` and the other tagged answers, as a short word.
export const tag: Projection = (v) => (v as Obj).$;

export const outcome: Projection = (v) => {
  const out = v as Obj;

  if (out.$ === 'Accepted') return 'Accepted';
  const reason = out.reason as Obj;

  if (reason.$ !== 'BatchRefused') return reason.$;

  return 'Refused ' + (reason.refusals as Obj[]).map((r) => `${r.index} ${(r.reason as Obj).$}`).join(', ');
};

export const entries: Projection = (v) =>
  (v as Obj[]).map((e) => {
    const a = e.actor as Obj;
    const c = e.command as Obj;
    const who = a.id === undefined ? a.$ : `${a.$} ${a.id}`;
    const to = c.grantee === undefined ? '' : ` ${(c.grantee as Obj).$} ${(c.grantee as Obj).id ?? ''}`.trimEnd();

    return `${who}: ${c.$}${c.resource === undefined ? '' : ` ${c.resource}`}${to}${c.role === undefined ? '' : ` role ${c.role}`}`;
  });

export const sessions: Projection = (v) => (v as Obj[]).map((s) => `${s.rank}@${s.resource}`);

export const { SPACE, FOLDER, RESTRICTED_PAGE: PAGE, PUBLISHED_PAGE, LINKED_PAGE, LINK, ADMIN_AGENT } = W;

export const ADMIN = request(user(1));

export const read = (id: number, link?: number) => request(user(id), link);

export const apply = (actor: Obj, command: Obj): Value[] => [actor, command, 0];

export const check = (req: Obj, a: string, resource: number): Value[] => [req, action(a), resource];

export const answer = (req: Obj, resource: number): Value[] => [req, resource];

export const ANONYMOUS = request({ $: 'Anonymous' });

export const then = (world: Step[], ...steps: Step[]): Step[] => [...world, ...steps];

export const as1 = (command: Obj): Step => [person(1), command];

// The three changes of rule 108, as one batch.
export const THREE = [spaceGrant(SPACE, EVERYONE, 1), spaceRevoke(SPACE, user(3)), spaceGrant(SPACE, user(4), 4)];

export const BATCHED = then(W.BARE, as1(batch(...THREE)));

// Admin 1 manages the space and gave its agent a role there, so that the agent sees it.
export const SEEN = then(W.HOLDING, as1(grant(SPACE, agent(ADMIN_AGENT), 4)));

export const ALL_ACTIONS = ['Comment', 'Create', 'Edit', 'MoveContent', 'Delete', 'Share', 'Manage', 'Audit'];

// Rules 42 and 105: after the last membership grant goes, an admin still reads.
export const GROUPED = then([as1({ $: 'CreateSpace' }), as1(revoke(1, user(1)))], [W.SYNC, { $: 'AddMember', group: 50, member: user(4) }], as1(grant(1, group(50), 1)));

export const REMOVED = then(GROUPED, [W.SYNC, { $: 'RemoveMember', group: 50, member: user(4) }]);
