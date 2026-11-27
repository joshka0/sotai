/** Pure port of authz/kernel/lifecycle.bend. */
import type * as T from './types.js';
import * as F from './facts.js';
import * as S from './subjects.js';
import * as A from './agents.js';
import * as D from './delegation.js';

export function groupFresh(xs: T.Fact[], g: number): boolean {
  return g > 0 && !S.groupExists(xs, g) && !F.flag(xs, { $: 'GroupDeleted' }, g);
}

export function creatorTarget(xs: T.Fact[], g: T.Subject): boolean {
  if (g.$ === 'User') {
    const u = g.id;

    return F.flag(xs, { $: 'KnownUser' }, u);
  }

  if (g.$ === 'Group') {
    const h = g.id;

    return S.groupExists(xs, h);
  }

  return false;
}

export function managerChange(xs: T.Fact[], u: number, g: number, v: number): T.Decision {
  return S.admin(xs, u) ? D.validThen(S.groupExists(xs, g) && F.flag(xs, { $: 'KnownUser' }, v), { $: 'Permit' }) : { $: 'Reject', reason: { $: 'Forbidden' } };
}

export function person(xs: T.Fact[], u: number, cmd: T.Command): T.Decision {
  if (cmd.$ === 'CreateGroup') {
    const g = cmd.id;
    const sync = cmd.synced;

    return S.admin(xs, u) ? D.validThen(groupFresh(xs, g) && !sync, { $: 'Permit' }) : { $: 'Reject', reason: { $: 'Forbidden' } };
  }

  if (cmd.$ === 'RenameGroup') {
    const g = cmd.group;
    const name = cmd.name;

    return S.admin(xs, u) ? F.flag(xs, { $: 'SyncedGroup' }, g) ? { $: 'Reject', reason: { $: 'SyncOnly' } } : D.validThen(F.flag(xs, { $: 'LocalGroup' }, g), { $: 'Permit' }) : { $: 'Reject', reason: { $: 'Forbidden' } };
  }

  if (cmd.$ === 'DeleteGroup') {
    const g = cmd.group;

    return S.admin(xs, u) ? F.flag(xs, { $: 'SyncedGroup' }, g) ? { $: 'Reject', reason: { $: 'SyncOnly' } } : D.validThen(F.flag(xs, { $: 'LocalGroup' }, g), { $: 'Permit' }) : { $: 'Reject', reason: { $: 'Forbidden' } };
  }

  if (cmd.$ === 'AppointManager') {
    const g = cmd.group;
    const v = cmd.user;

    return managerChange(xs, u, g, v);
  }

  if (cmd.$ === 'RemoveManager') {
    const g = cmd.group;
    const v = cmd.user;

    return managerChange(xs, u, g, v);
  }

  if (cmd.$ === 'EnableUser') {
    const v = cmd.user;

    return D.validThen(F.flag(xs, { $: 'KnownUser' }, v), D.requireAuthority(S.admin(xs, u) && !F.flag(xs, { $: 'SyncDisabled' }, v)));
  }

  if (cmd.$ === 'DisableUser') {
    const v = cmd.user;

    return S.admin(xs, u) ? D.removal(xs, v) : { $: 'Reject', reason: { $: 'Forbidden' } };
  }

  if (cmd.$ === 'DeleteUser') {
    const v = cmd.user;

    return S.admin(xs, u) ? D.removal(xs, v) : { $: 'Reject', reason: { $: 'Forbidden' } };
  }

  if (cmd.$ === 'AddAdmin') {
    const v = cmd.user;

    return D.validThen(F.flag(xs, { $: 'KnownUser' }, v), D.requireAuthority(S.admin(xs, u)));
  }

  if (cmd.$ === 'RemoveAdmin') {
    const v = cmd.user;

    return S.admin(xs, u) ? D.removal(xs, v) : { $: 'Reject', reason: { $: 'Forbidden' } };
  }

  if (cmd.$ === 'GrantCreator') {
    const g = cmd.grantee;

    return S.admin(xs, u) ? D.validThen(creatorTarget(xs, g), { $: 'Permit' }) : { $: 'Reject', reason: { $: 'Forbidden' } };
  }

  if (cmd.$ === 'RevokeCreator') {
    const g = cmd.grantee;

    return S.admin(xs, u) ? D.validThen(creatorTarget(xs, g), { $: 'Permit' }) : { $: 'Reject', reason: { $: 'Forbidden' } };
  }

  if (cmd.$ === 'CreateAgent') {
    const maximum = cmd.maximum;
    const scopes = cmd.scopes;

    return D.validThen(D.ceilingValid(xs, maximum, scopes) && D.ceilingVisible(xs, u, scopes), { $: 'Permit' });
  }

  if (cmd.$ === 'EditAgent') {
    const a = cmd.id;
    const maximum = cmd.maximum;
    const scopes = cmd.scopes;

    return D.agentKnownTo(xs, u, a) ? D.validThen(A.live(xs, a) && D.ceilingValid(xs, maximum, scopes) && D.ceilingVisible(xs, u, scopes), D.requireAuthority(F.numberValue(F.field(xs, { $: 'AgentOwner' }, a)) === u)) : { $: 'Reject', reason: { $: 'NotFoundReason' } };
  }

  if (cmd.$ === 'RevokeAgent') {
    const a = cmd.id;

    return D.agentKnownTo(xs, u, a) ? { $: 'Permit' } : { $: 'Reject', reason: { $: 'NotFoundReason' } };
  }

  return { $: 'Reject', reason: { $: 'Forbidden' } };
}

export function sync(xs: T.Fact[], cmd: T.Command): T.Decision {
  if (cmd.$ === 'CreateGroup') {
    const g = cmd.id;
    const synced = cmd.synced;

    return D.validThen(groupFresh(xs, g) && synced, { $: 'Permit' });
  }

  if (cmd.$ === 'RenameGroup') {
    const g = cmd.group;
    const name = cmd.name;

    return D.validThen(g > 0 && F.flag(xs, { $: 'SyncedGroup' }, g), { $: 'Permit' });
  }

  if (cmd.$ === 'DeleteGroup') {
    const g = cmd.group;

    return D.validThen(g > 0 && F.flag(xs, { $: 'SyncedGroup' }, g), { $: 'Permit' });
  }

  if (cmd.$ === 'SetMembers') {
    const g = cmd.group;
    const members = cmd.members;

    return D.validThen(g > 0 && F.flag(xs, { $: 'SyncedGroup' }, g) && D.membersValid(xs, g, members), { $: 'Permit' });
  }

  if (cmd.$ === 'AddMember') {
    const g = cmd.group;
    const m = cmd.member;

    return D.membership(xs, g, m, true, true, true);
  }

  if (cmd.$ === 'RemoveMember') {
    const g = cmd.group;
    const m = cmd.member;

    return D.membership(xs, g, m, false, true, true);
  }

  if (cmd.$ === 'EnableUser') {
    const u = cmd.user;

    return D.validThen(F.flag(xs, { $: 'KnownUser' }, u) && F.flag(xs, { $: 'SyncedUser' }, u), { $: 'Permit' });
  }

  if (cmd.$ === 'DisableUser') {
    const u = cmd.user;

    return D.validThen(F.flag(xs, { $: 'SyncedUser' }, u), D.removal(xs, u));
  }

  if (cmd.$ === 'DeleteUser') {
    const u = cmd.user;

    return D.validThen(F.flag(xs, { $: 'SyncedUser' }, u), D.removal(xs, u));
  }

  // R95-97: provisioning takes a never-used id; conversion takes a local non-admin.
  if (cmd.$ === 'ProvisionUser') {
    const u = cmd.user;

    return D.validThen(u > 0 && !(F.flag(xs, { $: 'KnownUser' }, u) || F.flag(xs, { $: 'UserDeleted' }, u)), { $: 'Permit' });
  }

  if (cmd.$ === 'ConvertUser') {
    const u = cmd.user;

    return D.validThen(F.flag(xs, { $: 'KnownUser' }, u) && !F.flag(xs, { $: 'SyncedUser' }, u), D.requireAuthority(!F.flag(xs, { $: 'Admin' }, u)));
  }

  return { $: 'Reject', reason: { $: 'Forbidden' } };
}
