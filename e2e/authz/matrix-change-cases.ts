// Closed cases for rules 108, 109 and 113 of authz/INTENT.md. The pins come from the rule
// text and authz/reading/access-matrix.md, not from the evaluator.

import * as W from './matrix-world.ts';
import { ADMIN_AGENT, FOLDER, LINKED_PAGE, PAGE, PUBLISHED_PAGE, SPACE, answer, apply, as1, check, entries, outcome, read, then, type Case } from './matrix-kit.ts';
import { agent, EVERYONE, grant, group, person, revoke, user, type Obj } from './matrix-world.ts';

export const CHANGE_CASES: Case[] = [
  // Rule 108: an admin grants and revokes on a space without a role there.
  ...[
    ['grants everyone viewer', grant(SPACE, EVERYONE, 1)],
    ['grants user 4 manager', grant(SPACE, user(4), 4)],
    ['grants synced group 50 commenter', grant(SPACE, group(50), 2)],
    ['revokes user 3, the only manager', revoke(SPACE, user(3))],
    ['revokes user 2', revoke(SPACE, user(2))],
    ['revokes everyone with no grant', revoke(SPACE, EVERYONE)],
  ].map(([name, command]): Case => ({ rule: 108, name: `admin 1 without a role ${name}`, world: W.BARE, fn: 'apply', rest: apply(person(1), command as Obj), pin: 'Accepted', project: outcome })),
  { rule: 108, name: 'admin 1 cannot grant a role to an agent', world: W.BARE, fn: 'apply', rest: apply(person(1), grant(SPACE, agent(ADMIN_AGENT), 1)), pin: 'Forbidden', project: outcome },
  { rule: 108, name: 'admin 1 cannot grant a role above manager', world: W.BARE, fn: 'apply', rest: apply(person(1), grant(SPACE, user(4), 5)), pin: 'Invalid', project: outcome },
  { rule: 108, name: 'a grant to everyone lets an active user without grants read the space', world: then(W.BARE, as1(grant(SPACE, EVERYONE, 1))), fn: 'check', rest: check(read(4), 'Read', SPACE), pin: true },
  { rule: 108, name: 'a grant to everyone gives viewer only', world: then(W.BARE, as1(grant(SPACE, EVERYONE, 1))), fn: 'check', rest: check(read(4), 'Comment', SPACE), pin: false },
  { rule: 108, name: 'a grant to everyone does not open the restricted page', world: then(W.BARE, as1(grant(SPACE, EVERYONE, 1))), fn: 'check', rest: check(read(4), 'Read', PAGE), pin: false },
  { rule: 108, name: 'a revoke of everyone removes the read', world: then(W.BARE, as1(grant(SPACE, EVERYONE, 1)), as1(revoke(SPACE, EVERYONE))), fn: 'check', rest: check(read(4), 'Read', SPACE), pin: false },
  { rule: 108, name: 'a revoke of user 3 removes the manager role', world: then(W.BARE, as1(revoke(SPACE, user(3)))), fn: 'check', rest: check(read(3), 'Manage', SPACE), pin: false },
  { rule: 108, name: 'both admin changes are in the space audit', world: then(W.BARE, as1(grant(SPACE, user(4), 4)), as1(grant(SPACE, EVERYONE, 1)), as1(revoke(SPACE, user(3)))), fn: 'audit', rest: answer(read(4), SPACE), pin: ['Person 1: Revoke 1 User 3', 'Person 1: Grant 1 Group 0 role 1'], project: (v) => (entries(v) as string[]).slice(0, 2) },
  // Rule 113: the last manager can go; an admin can grant a manager again.
  { rule: 113, name: 'with no manager left, the space has none', world: then(W.BARE, as1(revoke(SPACE, user(3)))), fn: 'check', rest: check(read(2), 'Manage', SPACE), pin: false },
  { rule: 113, name: 'an admin grants a manager again after the last one went', world: then(W.BARE, as1(revoke(SPACE, user(3))), as1(grant(SPACE, user(4), 4))), fn: 'check', rest: check(read(4), 'Manage', SPACE), pin: true },
  { rule: 113, name: 'a state without a manager is reachable', world: then(W.BARE, as1(revoke(SPACE, user(3)))), fn: 'reachable', rest: [], pin: true },
  // Rule 109: folders and pages, restriction and publication still need manager.
  ...[
    ['grant on a folder', grant(FOLDER, user(4), 1)],
    ['revoke on a folder', revoke(FOLDER, user(3))],
    ['grant on a restricted page', grant(PAGE, user(4), 1)],
    ['revoke on a page', revoke(PUBLISHED_PAGE, user(2))],
    ['restrict of a page', { $: 'Restrict', resource: LINKED_PAGE }],
    ['unrestrict of a folder', { $: 'Unrestrict', resource: FOLDER }],
    ['publish of a page', { $: 'Publish', resource: LINKED_PAGE }],
    ['unpublish of a page', { $: 'Unpublish', resource: PUBLISHED_PAGE }],
    ['publish of the space', { $: 'Publish', resource: SPACE }],
  ].map(([name, command]): Case => ({ rule: 109, name: `admin 1 without a role: ${name} is refused`, world: W.BARE, fn: 'apply', rest: apply(person(1), command as Obj), pin: 'Forbidden', project: outcome })),
  { rule: 109, name: 'manager 3 grants on the folder', world: W.BARE, fn: 'apply', rest: apply(person(3), grant(FOLDER, user(4), 1)), pin: 'Accepted', project: outcome },
];
