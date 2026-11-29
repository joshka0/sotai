// Fixtures for the revision 15 closed cases (matrix-cases.ts): small builders
// and one world, written from the rules, not from the Bend case files.

import type { Value } from './encoding.ts';
import { GateSetupError } from './differential.ts';
import { SEED_STATE } from './generate.ts';
import type { Oracle } from './oracle.ts';

export type Obj = { $: string; [field: string]: Value };

export type Step = [actor: Obj, command: Obj];

export const person = (id: number): Obj => ({ $: 'Person', id });

export const token = (id: number): Obj => ({ $: 'Token', id });

export const SYNC: Obj = { $: 'Sync' };

export const SIGN_IN: Obj = { $: 'SignIn' };

export const user = (id: number): Obj => ({ $: 'User', id });

export const group = (id: number): Obj => ({ $: 'Group', id });

export const agent = (id: number): Obj => ({ $: 'Agent', id });

export const EVERYONE = group(0);

export const request = (subject: Obj, link?: number): Obj => ({ $: 'Request', subject, now: 0, link: link === undefined ? { $: 'None' } : { $: 'Some', value: link } });

export const grant = (resource: number, grantee: Obj, role: number): Obj => ({ $: 'Grant', resource, grantee, role });

export const revoke = (resource: number, grantee: Obj): Obj => ({ $: 'Revoke', resource, grantee });

export const spaceGrant = (space: number, grantee: Obj, role: number): Obj => ({ $: 'SpaceGrant', space, grantee, role });

export const spaceRevoke = (space: number, grantee: Obj): Obj => ({ $: 'SpaceRevoke', space, grantee });

export const batch = (...changes: Obj[]): Obj => ({ $: 'AdminBatch', changes });

export const action = (name: string): Obj => ({ $: name });

// Replays steps on the oracle from the seed state (instance admin 1; users 2
// to 4; known user 5; synced group 50). A step that the oracle refuses is a
// broken fixture, not a finding.
export function build(oracle: Oracle, steps: Step[]): Value {
  let state: Value = SEED_STATE;

  for (const [actor, command] of steps) {
    const out = oracle.call('apply', [state, actor, command, 0]) as Obj;

    if (out.$ !== 'Accepted') throw new GateSetupError(`matrix fixture: the oracle refuses ${command.$} by ${JSON.stringify(actor)}: ${JSON.stringify(out)}`);
    state = out.state;
  }

  return state;
}

// Ids: space 1; restricted folder 2 with page 3; published page 4; page 5
// with share link 6. Agent 1 (its own id space) belongs to admin 1. User 3 manages space 1, user 2
// comments on it. Admin 1 has no grant after the last step; user 4 is no
// admin yet.
export const SPACE = 1, FOLDER = 2, RESTRICTED_PAGE = 3, PUBLISHED_PAGE = 4, LINKED_PAGE = 5, LINK = 6, ADMIN_AGENT = 1;

export const HOLDING: Step[] = [
  [person(1), { $: 'CreateSpace' }],
  [person(1), grant(SPACE, user(3), 4)],
  [person(1), grant(SPACE, user(2), 2)],
  [person(3), { $: 'CreateFolder', parent: SPACE }],
  [person(3), { $: 'CreatePage', parent: FOLDER }],
  [person(3), { $: 'Restrict', resource: FOLDER }],
  [person(3), { $: 'CreatePage', parent: SPACE }],
  [person(3), { $: 'Publish', resource: PUBLISHED_PAGE }],
  [person(3), { $: 'CreatePage', parent: SPACE }],
  [person(3), { $: 'CreateLink', resource: LINKED_PAGE, expiry: { $: 'None' } }],
  [person(1), { $: 'CreateAgent', maximum: 4, scopes: { $: 'None' } }],
];

// Admin 1 gave up its own manager grant: it holds no role on the space.
export const BARE: Step[] = [...HOLDING, [person(1), revoke(SPACE, user(1))]];

export const SECOND_ADMIN: Step[] = [...BARE, [person(1), { $: 'AddAdmin', user: 4 }]];

export const DISABLED_ADMIN: Step[] = [...SECOND_ADMIN, [person(1), { $: 'DisableUser', user: 4 }]];
