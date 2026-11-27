// Closed cases for rules 110, 111 and 116 to 119 of authz/INTENT.md. The pins come from the rule
// text and authz/reading/access-matrix.md, not from the evaluator.

import * as W from './matrix-world.ts';
import { ADMIN_AGENT, BATCHED, FOLDER, PAGE, SEEN, SPACE, THREE, answer, apply, as1, check, entries, outcome, read, then, type Case } from './matrix-kit.ts';
import { agent, batch, grant, group, person, revoke, spaceGrant, spaceRevoke, user, type Obj, type Step } from './matrix-world.ts';

export const BATCH_CASES: Case[] = [
  // Rule 110: a batch applies whole or not at all, and names each refused change.
  { rule: 110, name: 'a batch of three valid changes is accepted', world: W.BARE, fn: 'apply', rest: apply(person(1), batch(...THREE)), pin: 'Accepted', project: outcome },
  { rule: 110, name: 'a batch of one valid change is accepted', world: W.BARE, fn: 'apply', rest: apply(person(1), batch(spaceRevoke(SPACE, user(2)))), pin: 'Accepted', project: outcome },
  {
    rule: 110, name: 'a batch names each refused change and its reason', world: W.BARE, fn: 'apply', pin: 'Refused 1 Invalid, 2 Invalid, 3 NotFoundReason, 4 Invalid, 5 Invalid', project: outcome,
    rest: apply(person(1), batch(spaceGrant(SPACE, user(4), 4), spaceGrant(FOLDER, user(4), 4), spaceGrant(SPACE, user(4), 9), spaceGrant(99, user(4), 1), spaceRevoke(SPACE, agent(ADMIN_AGENT)), spaceGrant(PAGE, group(50), 1))),
  },
  { rule: 110, name: 'a batch with a refused change on a page names only that change', world: W.BARE, fn: 'apply', rest: apply(person(1), batch(spaceGrant(PAGE, user(4), 1), spaceRevoke(SPACE, user(2)))), pin: 'Refused 0 Invalid', project: outcome },
  { rule: 110, name: 'a batch with an anonymous grantee is refused', world: W.BARE, fn: 'apply', rest: apply(person(1), batch(spaceGrant(SPACE, { $: 'Anonymous' }, 1))), pin: 'Refused 0 Invalid', project: outcome },
  { rule: 110, name: 'a batch role above manager is refused', world: W.BARE, fn: 'apply', rest: apply(person(1), batch(spaceGrant(SPACE, user(4), 5))), pin: 'Refused 0 Invalid', project: outcome },
  { rule: 110, name: 'a batch change aimed at the instance (id 0) is invalid', world: W.BARE, fn: 'apply', rest: apply(person(1), batch(spaceGrant(0, user(4), 1))), pin: 'Refused 0 Invalid', project: outcome },
  { rule: 110, name: 'the batch state is reachable', world: BATCHED, fn: 'reachable', rest: [], pin: true },
  { rule: 110, name: 'a batch gives user 4 manager', world: BATCHED, fn: 'check', rest: check(read(4), 'Manage', SPACE), pin: true },
  { rule: 110, name: 'a batch removes the edit right of user 3', world: BATCHED, fn: 'check', rest: check(read(3), 'Edit', SPACE), pin: false },
  { rule: 110, name: 'a batch lets everyone read the space', world: BATCHED, fn: 'check', rest: check(read(4), 'Read', SPACE), pin: true },
  { rule: 110, name: 'a batch gives one audit entry per change, as the changes one by one', world: BATCHED, fn: 'audit', rest: answer(read(4), SPACE), pin: ['Person 1: Grant 1 User 4 role 4', 'Person 1: Revoke 1 User 3', 'Person 1: Grant 1 Group 0 role 1'], project: (v) => (entries(v) as string[]).slice(0, 3) },
  // Rule 111: only an active admin person submits admin changes.
  ...[
    ['the token of admin 1', W.token(ADMIN_AGENT), W.BARE],
    ['another token', W.token(8), W.BARE],
    ['Sync', W.SYNC, W.BARE],
    ['SignIn', W.SIGN_IN, W.BARE],
    ['manager 3', person(3), W.BARE],
    ['commenter 2', person(2), W.BARE],
    ['known user 5', person(5), W.BARE],
    ['a disabled admin', person(4), W.DISABLED_ADMIN],
  ].map(([name, actor, world]): Case => ({ rule: 111, name: `${name as string} cannot submit a batch`, world: world as Step[], fn: 'apply', rest: apply(actor as Obj, batch(...THREE)), pin: 'Forbidden', project: outcome })),
  { rule: 111, name: 'the token of admin 1 cannot grant on a space it sees', world: SEEN, fn: 'apply', rest: apply(W.token(ADMIN_AGENT), grant(SPACE, user(4), 1)), pin: 'Forbidden', project: outcome },
  { rule: 111, name: 'the token of admin 1 cannot revoke on a space it sees', world: SEEN, fn: 'apply', rest: apply(W.token(ADMIN_AGENT), revoke(SPACE, user(2))), pin: 'Forbidden', project: outcome },
  // Rule 116: every admin revoke is audited, at any level.
  { rule: 116, name: 'an admin revoke on the space is the newest audit entry', world: then(W.BARE, as1(revoke(SPACE, user(2)))), fn: 'audit', rest: answer(read(3), SPACE), pin: ['Person 1: Revoke 1 User 2'], project: (v) => (entries(v) as string[]).slice(0, 1) },
  {
    rule: 116, name: 'an admin revoke on a folder is in the audit of its space', fn: 'audit', rest: answer(read(3), SPACE), pin: ['Person 1: Revoke 2 User 2'], project: (v) => (entries(v) as string[]).slice(0, 1),
    world: then(W.BARE, [person(3), grant(FOLDER, user(1), 4)], [person(1), revoke(FOLDER, user(2))]),
  },
  // Rule 117: an empty batch is invalid and records nothing.
  { rule: 117, name: 'an empty batch by admin 1 is invalid', world: W.BARE, fn: 'apply', rest: apply(person(1), batch()), pin: 'Invalid', project: outcome },
  { rule: 117, name: 'an empty batch by a non-admin is forbidden first', world: W.BARE, fn: 'apply', rest: apply(person(3), batch()), pin: 'Forbidden', project: outcome },
  { rule: 117, name: 'an empty batch by a token is forbidden', world: W.BARE, fn: 'apply', rest: apply(W.token(ADMIN_AGENT), batch()), pin: 'Forbidden', project: outcome },
  // Rule 118: changes apply in list order, each gets an entry.
  { rule: 118, name: 'a later grant to the same subject wins', world: then(W.BARE, as1(batch(spaceGrant(SPACE, user(4), 1), spaceGrant(SPACE, user(4), 3)))), fn: 'check', rest: check(read(4), 'Edit', SPACE), pin: true },
  { rule: 118, name: 'a later grant does not exceed the last role', world: then(W.BARE, as1(batch(spaceGrant(SPACE, user(4), 1), spaceGrant(SPACE, user(4), 3)))), fn: 'check', rest: check(read(4), 'Manage', SPACE), pin: false },
  { rule: 118, name: 'a later revoke removes the earlier grant', world: then(W.BARE, as1(batch(spaceGrant(SPACE, user(4), 4), spaceRevoke(SPACE, user(4))))), fn: 'check', rest: check(read(4), 'Read', SPACE), pin: false },
  { rule: 118, name: 'a later grant restores after an earlier revoke', world: then(W.BARE, as1(batch(spaceRevoke(SPACE, user(2)), spaceGrant(SPACE, user(2), 2)))), fn: 'check', rest: check(read(2), 'Comment', SPACE), pin: true },
  {
    rule: 118, name: 'each change in a batch has its own audit entry, newest first', world: then(W.BARE, as1(batch(spaceGrant(SPACE, user(4), 4), spaceRevoke(SPACE, user(4)), spaceGrant(SPACE, user(4), 2)))),
    fn: 'audit', rest: answer(read(3), SPACE), pin: ['Person 1: Grant 1 User 4 role 2', 'Person 1: Revoke 1 User 4', 'Person 1: Grant 1 User 4 role 4', 'Person 1: Revoke 1 User 1'], project: (v) => (entries(v) as string[]).slice(0, 4),
  },
  { rule: 118, name: 'a batch with a repeated space and subject is accepted', world: W.BARE, fn: 'apply', rest: apply(person(1), batch(spaceGrant(SPACE, user(5), 4), spaceGrant(SPACE, user(5), 1), spaceRevoke(SPACE, user(5)))), pin: 'Accepted', project: outcome },
  // Rule 119: an invitation grant on a folder or page needs the inviter to manage it.
  ...[
    ['an admin inviter gives a space grant', 1, SPACE, 3, 'Edit', SPACE, true],
    ['an admin inviter gives no folder grant', 1, FOLDER, 3, 'Read', FOLDER, false],
    ['a manager inviter gives a folder grant', 3, FOLDER, 3, 'Edit', FOLDER, true],
  ].map(([name, inviter, resource, role, a, on, pin]): Case => ({
    rule: 119, name: name as string, fn: 'check', rest: check(read(8), a as string, on as number), pin: pin as boolean,
    world: then(W.BARE, [W.SIGN_IN, { $: 'FirstSignIn', user: 8, synced: false, invitation: { $: 'Some', value: { $: 'Invitation', inviter, grants: [{ $: 'InvitationGrant', resource, role }] } } }]),
  })),
];
