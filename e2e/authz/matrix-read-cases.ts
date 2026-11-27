// Closed cases for rules 105 to 107, 114 and 115 of authz/INTENT.md. The pins come from the rule
// text and authz/reading/access-matrix.md, not from the evaluator.

import * as W from './matrix-world.ts';
import { ADMIN, ADMIN_AGENT, ALL_ACTIONS, ANONYMOUS, FOLDER, GROUPED, LINK, LINKED_PAGE, PAGE, PUBLISHED_PAGE, REMOVED, SPACE, answer, check, read, sessions, tag, type Case } from './matrix-kit.ts';
import { action, agent, grant, group, request, user, type Obj } from './matrix-world.ts';

export const READ_CASES: Case[] = [
  ...[SPACE, FOLDER, PAGE].map((id): Case => ({ rule: 105, name: `admin 1 without a grant reads resource ${id}, marked`, world: W.BARE, fn: 'readAnswer', rest: answer(ADMIN, id), pin: 'FoundByAdminRead', project: tag })),
  { rule: 105, name: 'admin 1 checks Read on restricted page', world: W.BARE, fn: 'check', rest: check(ADMIN, 'Read', PAGE), pin: true },
  ...ALL_ACTIONS.map((a): Case => ({ rule: 105, name: `admin 1 without a grant fails ${a} on restricted page`, world: W.BARE, fn: 'check', rest: check(ADMIN, a, PAGE), pin: false })),
  ...['Manage', 'Audit', 'Comment'].map((a): Case => ({ rule: 105, name: `admin 1 without a grant fails ${a} on the space`, world: W.BARE, fn: 'check', rest: check(ADMIN, a, SPACE), pin: false })),
  { rule: 105, name: 'admin 1 looks up restricted page 3 with every page it reads', world: W.BARE, fn: 'lookup', rest: [ADMIN, action('Read'), { $: 'PageType' }, { $: 'None' }], pin: [5, 4, 3], project: (v) => (v as Obj).resources },
  { rule: 105, name: 'second admin 4 without a grant reads restricted page, marked', world: W.SECOND_ADMIN, fn: 'readAnswer', rest: answer(read(4), PAGE), pin: 'FoundByAdminRead', project: tag },
  { rule: 105, name: 'a disabled admin reads nothing', world: W.DISABLED_ADMIN, fn: 'readAnswer', rest: answer(read(4), PAGE), pin: 'NotFound', project: tag },
  { rule: 105, name: 'a disabled admin fails Read', world: W.DISABLED_ADMIN, fn: 'check', rest: check(read(4), 'Read', SPACE), pin: false },
  { rule: 105, name: 'non-admin commenter 2 does not read the restricted page', world: W.BARE, fn: 'readAnswer', rest: answer(read(2), PAGE), pin: 'NotFound', project: tag },
  { rule: 105, name: 'non-admin manager 3 reads the restricted page, unmarked', world: W.BARE, fn: 'readAnswer', rest: answer(read(3), PAGE), pin: 'Found', project: tag },
  { rule: 105, name: 'known user 5 without grants reads nothing', world: W.BARE, fn: 'readAnswer', rest: answer(read(5), SPACE), pin: 'NotFound', project: tag },
  { rule: 105, name: 'a user who lost the last group grant fails Read', world: REMOVED, fn: 'check', rest: check(read(4), 'Read', 1), pin: false },
  { rule: 105, name: 'a user keeps Read through the group grant before removal', world: GROUPED, fn: 'check', rest: check(read(4), 'Read', 1), pin: true },
  { rule: 105, name: 'admin 1 without any grant left reads the space, marked', world: REMOVED, fn: 'readAnswer', rest: answer(ADMIN, 1), pin: 'FoundByAdminRead', project: tag },
  // Rule 106: an admin's agent gets no admin read.
  { rule: 106, name: 'agent of admin 1 does not read the restricted page', world: W.BARE, fn: 'readAnswer', rest: answer(request(agent(ADMIN_AGENT)), PAGE), pin: 'NotFound', project: tag },
  { rule: 106, name: 'agent of admin 1 fails Read on the space', world: W.BARE, fn: 'check', rest: check(request(agent(ADMIN_AGENT)), 'Read', SPACE), pin: false },
  // Rules 107, 112 and 114: only a read that rule 105 alone allows is marked; lists and refreshes carry no mark.
  { rule: 107, name: 'admin 1 with a manager grant reads, unmarked', world: W.HOLDING, fn: 'readAnswer', rest: answer(ADMIN, PAGE), pin: 'Found', project: tag },
  { rule: 107, name: 'admin 1 with a manager grant reads the space, unmarked', world: W.HOLDING, fn: 'readAnswer', rest: answer(ADMIN, SPACE), pin: 'Found', project: tag },
  { rule: 114, name: 'recheck gives an admin rank viewer', world: W.BARE, fn: 'recheck', rest: answer(ADMIN, PAGE), pin: 1 },
  { rule: 114, name: 'a live session of an admin keeps rank viewer on a tick', world: W.BARE, fn: 'tick', rest: [0, [{ $: 'LiveSession', request: ADMIN, resource: PAGE, rank: 1 }]], pin: ['1@3'], project: sessions },
  { rule: 114, name: 'a live session of an admin on the space survives a later tick', world: W.BARE, fn: 'tick', rest: [5, [{ $: 'LiveSession', request: ADMIN, resource: SPACE, rank: 1 }]], pin: ['1@1'], project: sessions },
  // Rule 115: publication and share links give Found, also to an admin.
  { rule: 115, name: 'admin 1 reads a published page, unmarked', world: W.BARE, fn: 'readAnswer', rest: answer(ADMIN, PUBLISHED_PAGE), pin: 'Found', project: tag },
  { rule: 115, name: 'anonymous reads a published page, unmarked', world: W.BARE, fn: 'readAnswer', rest: answer(ANONYMOUS, PUBLISHED_PAGE), pin: 'Found', project: tag },
  { rule: 115, name: 'admin 1 reads a linked page through the share link, unmarked', world: W.BARE, fn: 'readAnswer', rest: answer(read(1, LINK), LINKED_PAGE), pin: 'Found', project: tag },
  { rule: 115, name: 'anonymous reads a linked page through the share link', world: W.BARE, fn: 'readAnswer', rest: answer(request({ $: 'Anonymous' }, LINK), LINKED_PAGE), pin: 'Found', project: tag },
  { rule: 115, name: 'admin 1 reads the linked page without the link, marked', world: W.BARE, fn: 'readAnswer', rest: answer(ADMIN, LINKED_PAGE), pin: 'FoundByAdminRead', project: tag },
  { rule: 115, name: 'anonymous does not read the linked page without the link', world: W.BARE, fn: 'readAnswer', rest: answer(ANONYMOUS, LINKED_PAGE), pin: 'NotFound', project: tag },
  { rule: 115, name: 'the share link does not open the restricted page', world: W.BARE, fn: 'readAnswer', rest: answer(request({ $: 'Anonymous' }, LINK), PAGE), pin: 'NotFound', project: tag },
];
