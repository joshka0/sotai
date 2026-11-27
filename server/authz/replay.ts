/** Pure port of authz/kernel/replay.bend. */
import type * as T from './types.js';
import type { Maybe } from './types.js';
import * as F from './facts.js';
import * as S from './subjects.js';
import * as A from './allocation.js';
import * as M from './mutations.js';
import * as Users from './users.js';
import * as Admission from './admission.js';
// Actor ownership is optional: Sync can never create a user-0 grant.

export function actorUser(xs: T.Fact[], actor: T.Actor): Maybe<number> {
  return S.actorOwner(xs, actor);
}

export function directoryFacts(users: number[]): T.Fact[] {
  return users.flatMap(u => [{ $: 'Fact', relation: { $: 'KnownUser' }, object: u, subject: 0, value: 0 }, { $: 'Fact', relation: { $: 'Active' }, object: u, subject: 0, value: 0 }] as T.Fact[]);
}

export function expiryFact(l: number, expiry: Maybe<number>): Maybe<T.Fact> {
  if (expiry.$ === 'None') {
    return { $: 'None' };
  }

  if (expiry.$ === 'Some') {
    const d = expiry.value;

    return { $: 'Some', value: { $: 'Fact', relation: { $: 'LinkExpiry' }, object: l, subject: d, value: 0 } };
  }

  throw new Error('Unreachable Bend pattern');
}

export function scopeEntries(ss: number[], a: number): T.Fact[] {
  let result: T.Fact[] = [];

  for (let i = ss.length - 1; i >= 0; i--) result = F.put(result, { $: 'Fact', relation: { $: 'AgentScope' }, object: a, subject: ss[i], value: 0 });

  return result;
}

export function scopeFacts(a: number, scopes: Maybe<number[]>): T.Fact[] {
  if (scopes.$ === 'None') {
    return [];
  }

  if (scopes.$ === 'Some') {
    const ss = scopes.value;

    return [{ $: 'Fact', relation: { $: 'AgentBounded' }, object: a, subject: 0, value: 0 }, ...scopeEntries(ss, a)];
  }

  throw new Error('Unreachable Bend pattern');
}

// Rule 138: only a person is the creator of a folder; a token's owner is not.
export function folderCreator(f: number, actor: T.Actor): Maybe<T.Fact> {
  if (actor.$ === 'Person') {
    return { $: 'Some', value: { $: 'Fact', relation: { $: 'FolderCreator' }, object: f, subject: actor.id, value: 0 } };
  }

  return { $: 'None' };
}

export function creatorFact(l: number, owner: Maybe<number>): Maybe<T.Fact> {
  if (owner.$ === 'None') {
    return { $: 'None' };
  }

  if (owner.$ === 'Some') {
    const u = owner.value;

    return { $: 'Some', value: { $: 'Fact', relation: { $: 'LinkCreator' }, object: l, subject: u, value: 0 } };
  }

  throw new Error('Unreachable Bend pattern');
}

export function agentCeiling(xs: T.Fact[], a: number, maximum: number, scopes: Maybe<number[]>): T.Fact[] {
  return [...scopeFacts(a, scopes), ...F.setField(F.dropField(F.dropField(xs, { $: 'AgentScope' }, a), { $: 'AgentBounded' }, a), { $: 'AgentMaximum' }, a, maximum, 0)];
}

export function creatorPermission(g: T.Subject): Maybe<T.Fact> {
  const _matchedG = g;

  if (_matchedG.$ === 'User') {
    const u = _matchedG.id;

    return { $: 'Some', value: { $: 'Fact', relation: { $: 'CreatorUser' }, object: u, subject: 0, value: 0 } };
  }

  if (_matchedG.$ === 'Group') {
    const g = _matchedG.id;

    return { $: 'Some', value: { $: 'Fact', relation: { $: 'CreatorGroup' }, object: g, subject: 0, value: 0 } };
  }

  return { $: 'None' };
}

export function membershipFact(g: number, member: T.Subject): Maybe<T.Fact> {
  if (member.$ === 'User') {
    const u = member.id;

    return { $: 'Some', value: { $: 'Fact', relation: { $: 'MemberUser' }, object: g, subject: u, value: 0 } };
  }

  if (member.$ === 'Group') {
    const h = member.id;

    return { $: 'Some', value: { $: 'Fact', relation: { $: 'MemberGroup' }, object: g, subject: h, value: 0 } };
  }

  return { $: 'None' };
}

export function members(entries: T.Subject[], xs: T.Fact[], g: number): T.Fact[] {
  for (const h of entries) xs = F.addOptional(xs, membershipFact(g, h));

  return xs;
}

export function agentOwner(xs: T.Fact[], a: number, owner: Maybe<number>): T.Fact[] {
  if (owner.$ === 'None') {
    return xs;
  }

  if (owner.$ === 'Some') {
    const u = owner.value;

    return F.setField(xs, { $: 'AgentOwner' }, a, u, 0);
  }

  throw new Error('Unreachable Bend pattern');
}
// Each case projects exactly its original accepted command.

export function changeCommand(change: T.SpaceChange): T.Command {
  return change.$ === 'SpaceGrant'
    ? { $: 'Grant', resource: change.space, grantee: change.grantee, role: change.role }
    : { $: 'Revoke', resource: change.space, grantee: change.grantee };
}

export function evolve(xs: T.Fact[], actor: T.Actor, cmd: T.Command): T.Fact[] {
  if (cmd.$ === 'AdminBatch') {
    return cmd.changes.reduce((facts, change) => M.writeGrant(facts, change.grantee, change.space, change.$ === 'SpaceGrant' ? change.role : 0), xs);
  }

  if (cmd.$ === 'FirstSignIn') {
    const u = cmd.user;
    const synced = cmd.synced;
    const invitation = cmd.invitation;

    return Admission.admit(xs, u, synced, invitation);
  }

  if (cmd.$ === 'Grant') {
    const r = cmd.resource;
    const g = cmd.grantee;
    const v = cmd.role;

    return M.writeGrant(xs, g, r, v);
  }

  if (cmd.$ === 'Revoke') {
    const r = cmd.resource;
    const g = cmd.grantee;

    return M.writeGrant(xs, g, r, 0);
  }

  if (cmd.$ === 'Restrict') {
    const r = cmd.resource;

    return F.flag(xs, { $: 'Restricted' }, r) ? xs : M.managerGrant(F.put(xs, { $: 'Fact', relation: { $: 'Restricted' }, object: r, subject: 0, value: 0 }), actorUser(xs, actor), r, true);
  }

  if (cmd.$ === 'Unrestrict') {
    const r = cmd.resource;

    return F.flag(xs, { $: 'Restricted' }, r) ? M.unrestrict(xs, r) : xs;
  }

  if (cmd.$ === 'Publish') {
    const r = cmd.resource;

    return F.put(xs, { $: 'Fact', relation: { $: 'Published' }, object: r, subject: 0, value: 0 });
  }

  if (cmd.$ === 'Unpublish') {
    const r = cmd.resource;

    return F.remove(xs, { $: 'Fact', relation: { $: 'Published' }, object: r, subject: 0, value: 0 });
  }

  if (cmd.$ === 'CreateLink') {
    const r = cmd.resource;
    const e = cmd.expiry;

    return F.addOptional(F.addOptional(F.put(A.reserve(xs), { $: 'Fact', relation: { $: 'LinkTarget' }, object: A.nextId(xs), subject: r, value: 0 }), creatorFact(A.nextId(xs), actorUser(xs, actor))), expiryFact(A.nextId(xs), e));
  }

  if (cmd.$ === 'RevokeLink') {
    const l = cmd.id;

    return F.put(xs, { $: 'Fact', relation: { $: 'LinkRevoked' }, object: l, subject: 0, value: 0 });
  }

  if (cmd.$ === 'CreateSpace') {
    return M.managerGrant(F.put(A.reserve(xs), { $: 'Fact', relation: { $: 'Space' }, object: A.nextId(xs), subject: 0, value: 0 }), actorUser(xs, actor), A.nextId(xs), false);
  }

  if (cmd.$ === 'CreateFolder') {
    const p = cmd.parent;

    return F.addOptional(F.put(A.reserve(xs), { $: 'Fact', relation: { $: 'Folder' }, object: A.nextId(xs), subject: p, value: 0 }), folderCreator(A.nextId(xs), actor));
  }

  if (cmd.$ === 'CreatePage') {
    const p = cmd.parent;

    return F.put(A.reserve(xs), { $: 'Fact', relation: { $: 'Page' }, object: A.nextId(xs), subject: p, value: 0 });
  }

  if (cmd.$ === 'DeleteResource') {
    const r = cmd.id;

    return M.deleteSubtree(xs, r);
  }

  if (cmd.$ === 'MoveResource') {
    const r = cmd.id;
    const d = cmd.destination;

    return M.move(xs, r, d);
  }

  if (cmd.$ === 'CreateGroup') {
    const g = cmd.id;
    const sync = cmd.synced;

    return F.put(xs, { $: 'Fact', relation: sync ? { $: 'SyncedGroup' } : { $: 'LocalGroup' }, object: g, subject: 0, value: 0 });
  }

  if (cmd.$ === 'RenameGroup') {
    const g = cmd.group;
    const name = cmd.name;

    return xs;
  }

  if (cmd.$ === 'DeleteGroup') {
    const g = cmd.group;

    return M.deleteGroup(xs, g);
  }

  if (cmd.$ === 'SetMembers') {
    const g = cmd.group;
    const entries = cmd.members;

    return members(entries, M.groupEdges(xs, g), g);
  }

  if (cmd.$ === 'AddMember') {
    const g = cmd.group;
    const m = cmd.member;

    return F.addOptional(xs, membershipFact(g, m));
  }

  if (cmd.$ === 'RemoveMember') {
    const g = cmd.group;
    const m = cmd.member;

    return F.removeOptional(xs, membershipFact(g, m));
  }

  if (cmd.$ === 'AppointManager') {
    const g = cmd.group;
    const u = cmd.user;

    return F.put(xs, { $: 'Fact', relation: { $: 'GroupManager' }, object: g, subject: u, value: 0 });
  }

  if (cmd.$ === 'RemoveManager') {
    const g = cmd.group;
    const u = cmd.user;

    return F.remove(xs, { $: 'Fact', relation: { $: 'GroupManager' }, object: g, subject: u, value: 0 });
  }

  if (cmd.$ === 'EnableUser') {
    const u = cmd.user;

    return Users.enable(xs, actor, u);
  }

  if (cmd.$ === 'DisableUser') {
    const u = cmd.user;

    return Users.disable(xs, actor, u);
  }

  if (cmd.$ === 'DeleteUser') {
    const u = cmd.user;

    return Users.remove(xs, u);
  }

  if (cmd.$ === 'AddAdmin') {
    const u = cmd.user;

    return F.put(xs, { $: 'Fact', relation: { $: 'Admin' }, object: u, subject: 0, value: 0 });
  }

  if (cmd.$ === 'RemoveAdmin') {
    const u = cmd.user;

    return F.remove(xs, { $: 'Fact', relation: { $: 'Admin' }, object: u, subject: 0, value: 0 });
  }

  if (cmd.$ === 'GrantCreator') {
    const g = cmd.grantee;

    return F.addOptional(xs, creatorPermission(g));
  }

  if (cmd.$ === 'RevokeCreator') {
    const g = cmd.grantee;

    return F.removeOptional(xs, creatorPermission(g));
  }

  if (cmd.$ === 'CreateAgent') {
    const maximum = cmd.maximum;
    const scopes = cmd.scopes;

    return agentOwner(agentCeiling(xs, A.nextAgent(xs), maximum, scopes), A.nextAgent(xs), actorUser(xs, actor));
  }

  if (cmd.$ === 'EditAgent') {
    const a = cmd.id;
    const maximum = cmd.maximum;
    const scopes = cmd.scopes;

    return agentCeiling(xs, a, maximum, scopes);
  }

  if (cmd.$ === 'RevokeAgent') {
    const a = cmd.id;

    return F.put(Users.dropAgentGrants(xs, a), { $: 'Fact', relation: { $: 'AgentRevoked' }, object: a, subject: 0, value: 0 });
  }

  if (cmd.$ === 'ProvisionUser') {
    return Users.provision(xs, cmd.user, cmd.active);
  }

  if (cmd.$ === 'ConvertUser') {
    return F.put(xs, { $: 'Fact', relation: { $: 'SyncedUser' }, object: cmd.user, subject: 0, value: 0 });
  }

  throw new Error('Unreachable Bend pattern');
}

function genesisFacts(state: Extract<T.State, { $: 'Genesis' }>): T.Fact[] {
  return [{ $: 'Fact', relation: { $: 'Admin' }, object: state.admin, subject: 0, value: 0 }, { $: 'Fact', relation: { $: 'KnownUser' }, object: state.admin, subject: 0, value: 0 }, { $: 'Fact', relation: { $: 'Active' }, object: state.admin, subject: 0, value: 0 }, ...directoryFacts(state.directory), ...state.seed];
}

/** Events from the oldest to the newest, and the genesis they start from. */
function chain(state: T.State, stop: (state: T.State) => boolean): { base: T.State; events: Extract<T.State, { $: 'Event' }>[] } {
  const events: Extract<T.State, { $: 'Event' }>[] = [];
  let cursor = state;

  while (!stop(cursor)) {
    if (cursor.$ === 'Genesis') break;

    if (cursor.$ !== 'Event') throw new Error('Unreachable Bend pattern');
    events.push(cursor);
    cursor = cursor.before;
  }

  return { base: cursor, events: events.reverse() };
}

// Every state links to all older states, so a cache entry per state would keep
// one full fact array per event. Keep only the most recently used states: the
// committed head, an open transaction's state, and the states a check just read.
const KEPT = 8;

const kept = new Map<T.State, T.Fact[]>();

function keep(state: T.State, facts: T.Fact[]): void {
  kept.delete(state);
  kept.set(state, facts);

  if (kept.size > KEPT) kept.delete(kept.keys().next().value!);
}

export function snapshot(state: T.State): T.Fact[] {
  const hit = kept.get(state);

  if (hit) {
    keep(state, hit);

    return hit;
  }

  const { base, events } = chain(state, s => kept.has(s));
  let facts = kept.get(base) ?? (base.$ === 'Genesis' ? genesisFacts(base) : undefined);

  if (!facts) throw new Error('Unreachable Bend pattern');

  for (const event of events) facts = evolve(facts, event.actor, event.command);
  keep(state, facts);

  return facts;
}

/**
 * Yield each event from the oldest, with the facts before it. The next event's
 * facts are computed only when the caller resumes, so a caller may stop at a
 * rejected event. History facts are not cached.
 */
export function* history(state: T.State): Generator<{ event: Extract<T.State, { $: 'Event' }>; before: T.Fact[] }> {
  const { base, events } = chain(state, () => false);

  if (base.$ !== 'Genesis') throw new Error('Unreachable Bend pattern');
  let facts = genesisFacts(base);

  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    yield { event, before: facts };

    if (i + 1 < events.length) facts = evolve(facts, event.actor, event.command);
  }
}
