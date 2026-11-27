// Revision 15 (access matrix) additions to the seeded generator: admin batch
// commands (rules 108 to 111, 117, 118) and read calls that tell Found,
// FoundByAdminRead and NotFound apart (rules 105 to 107, 112, 114, 115).
// The pools read the same facts as generate.ts; nothing here asks the oracle.

import type { Value } from './encoding.ts';

type Obj = { $: string; [field: string]: Value };

// The draws of CaseGenerator that these helpers need, so one seed stays one stream.
export interface Draw {
  chance(p: number): boolean;
  int(lo: number, hi: number): number;
  pick<T>(xs: readonly T[]): T;
}

// What generate.ts's Pools `users`, `liveGroups`, `agents`, `links` and `owners` hold.
export interface Base {
  users: number[];
  knownUsers: number[];
  liveGroups: number[];
  agents: number[];
  links: number[];
  owners: Array<[number, number]>;
  resources: number[];
}

export interface MatrixPools {
  spaces: number[];
  // Folders and pages: a batch change aimed at one is invalid (rule 109).
  content: number[];
  activeAdmins: number[];
  disabledAdmins: number[];
  // Users that are not an admin (a non-admin person submits a batch: Forbidden).
  plainUsers: number[];
  restricted: number[];
  published: number[];
  linked: number[];
  // Agents whose owner is an admin (rule 106).
  adminAgents: number[];
}

export function matrixPools(facts: Value, base: Base): MatrixPools {
  const all = facts as Obj[];
  const ids = (relations: string[]) => [...new Set(all.filter((f) => relations.includes((f.relation as Obj).$)).map((f) => f.object as number))];
  const dead = ids(['Tombstone']);
  const live = (xs: number[]) => xs.filter((r) => !dead.includes(r));
  const active = ids(['Active']);
  const admins = ids(['Admin']);
  const linkTarget = (l: number) => all.filter((f) => (f.relation as Obj).$ === 'LinkTarget' && f.object === l).map((f) => f.value as number);
  const activeAdmins = admins.filter((u) => active.includes(u));

  return {
    spaces: live(ids(['Space'])),
    content: live(ids(['Folder', 'Page'])),
    activeAdmins,
    disabledAdmins: admins.filter((u) => !active.includes(u)),
    plainUsers: base.users.filter((u) => !admins.includes(u)),
    restricted: live(ids(['Restricted'])),
    published: live(ids(['Published'])),
    linked: [...new Set(base.links.flatMap(linkTarget))].filter((r) => base.resources.includes(r)),
    adminAgents: base.owners.filter(([, owner]) => activeAdmins.includes(owner)).map(([agent]) => agent),
  };
}

// The role of a grant: mostly 1 to 4, sometimes 0 or 5 (invalid).
const role = (d: Draw) => (d.chance(0.9) ? d.int(1, 4) : d.pick([0, 5]));

function grantee(d: Draw, b: Base, valid: boolean): Obj {
  const r = d.int(0, 99);

  if (valid) {
    // A user or group that exists, or `everyone`.
    return r < 55 ? { $: 'User', id: d.pick(b.knownUsers) } : { $: 'Group', id: d.pick([0, ...b.liveGroups]) };
  }

  if (r < 45) return { $: 'User', id: d.pick(b.users) };

  if (r < 62) return { $: 'Group', id: 0 };

  if (r < 85) return { $: 'Group', id: b.liveGroups.length > 0 ? d.pick(b.liveGroups) : d.pick([40, 50]) };

  if (r < 95) return { $: 'Agent', id: d.pick(b.agents) };

  return { $: 'Anonymous' };
}

function change(d: Draw, b: Base, m: MatrixPools, valid: boolean): Obj {
  const target = () => {
    if (valid) return m.spaces.length > 0 ? d.pick(m.spaces) : 1;
    const r = d.int(0, 99);

    if (r < 55 && m.spaces.length > 0) return d.pick(m.spaces);

    if (r < 85 && m.content.length > 0) return d.pick(m.content);

    return d.pick([0, 99, ...b.resources]);
  };

  const subject = grantee(d, b, valid);

  return d.chance(0.65)
    ? { $: 'SpaceGrant', space: target(), grantee: subject, role: valid ? d.int(1, 4) : role(d) }
    : { $: 'SpaceRevoke', space: target(), grantee: subject };
}

// A batch: empty, one change, or several. Repeated changes hit the same space
// and subject. Most batches have only valid changes, so that some are accepted.
export function adminBatch(d: Draw, b: Base, m: MatrixPools): Obj {
  const r = d.int(0, 99);
  const size = r < 8 ? 0 : r < 35 ? 1 : d.int(2, 6);
  const mixed = d.chance(0.2);
  const changes: Obj[] = [];

  for (let i = 0; i < size; i++) {
    const last = changes[changes.length - 1];

    if (last !== undefined && d.chance(0.35)) {
      // Same space and subject: a later change wins (rule 118).
      changes.push(d.chance(0.5)
        ? { $: 'SpaceGrant', space: last.space, grantee: last.grantee, role: d.int(1, 4) }
        : { $: 'SpaceRevoke', space: last.space, grantee: last.grantee });
    } else {
      changes.push(change(d, b, m, !mixed || d.chance(0.8)));
    }
  }

  return { $: 'AdminBatch', changes };
}

// Rule 110, gate failure list item 38: a batch of an active admin in which
// one to three changes are allowed on their own and one or two are refused.
// The batch is refused as a whole, so the state does not change. `fresh` is
// an id that no resource holds (a target nobody can read). Returns the
// changes and the indices of the planted refusals.
export function partialBatch(d: Draw, b: Base, m: MatrixPools, fresh: number): { changes: Obj[]; refused: number[] } | undefined {
  if (m.spaces.length === 0 || b.knownUsers.length === 0) return undefined;

  const allowed = (): Obj => {
    const space = d.pick(m.spaces);
    const subject = d.chance(0.6) ? { $: 'User', id: d.pick(b.knownUsers) } : { $: 'Group', id: d.pick([0, ...b.liveGroups]) };

    return d.chance(0.7) ? { $: 'SpaceGrant', space, grantee: subject, role: d.int(1, 4) } : { $: 'SpaceRevoke', space, grantee: subject };
  };

  const refusal = (): Obj => {
    const r = d.int(0, 99);

    // A folder or page target is Invalid (rule 109).
    if (r < 35 && m.content.length > 0) return { $: 'SpaceGrant', space: d.pick(m.content), grantee: { $: 'User', id: d.pick(b.knownUsers) }, role: d.int(1, 4) };

    // A recipient that is no user and no group is Invalid (rule 109).
    if (r < 65) return { $: 'SpaceGrant', space: d.pick(m.spaces), grantee: d.chance(0.5) ? { $: 'Agent', id: d.pick(b.agents) } : { $: 'Anonymous' }, role: d.int(1, 4) };

    // A target that no resource holds is NotFoundReason.
    return d.chance(0.6) ? { $: 'SpaceGrant', space: fresh, grantee: { $: 'User', id: d.pick(b.knownUsers) }, role: d.int(1, 4) } : { $: 'SpaceRevoke', space: fresh, grantee: { $: 'Group', id: 0 } };
  };

  // An allowed change comes first, so that the read back reads a space it would change.
  const changes = Array.from({ length: d.int(1, 3) }, allowed);
  const refused: number[] = [];

  for (let k = d.int(1, 2); k > 0; k--) {
    const at = d.int(1, changes.length);
    changes.splice(at, 0, refusal());

    for (let i = 0; i < refused.length; i++) if (refused[i] >= at) refused[i]++;
    refused.push(at);
  }

  return { changes, refused: refused.sort((x, y) => x - y) };
}

// Who submits `kind`: admins, a disabled admin, a plain person, a token, Sync
// and SignIn all try a batch. Space grants and revokes, and other commands that
// rule 105 must not widen, get an admin more often.
const ADMIN_TRIES = ['Grant', 'Revoke', 'Restrict', 'Unrestrict', 'Publish', 'Unpublish', 'CreateFolder', 'CreatePage', 'DeleteResource', 'CreateLink'];

export function matrixActor(d: Draw, b: Base, m: MatrixPools, kind: string): Obj | undefined {
  const person = (xs: number[]): Obj => ({ $: 'Person', id: d.pick(xs.length > 0 ? xs : b.users) });

  if (kind === 'AdminBatch') {
    const r = d.int(0, 99);

    if (r < 55) return person(m.activeAdmins);

    if (r < 63) return person(m.disabledAdmins);

    if (r < 78) return person(m.plainUsers);

    if (r < 86) return { $: 'Token', id: d.pick(m.adminAgents.length > 0 && d.chance(0.5) ? m.adminAgents : b.agents) };

    return r < 93 ? { $: 'Sync' } : { $: 'SignIn' };
  }

  if (ADMIN_TRIES.includes(kind) && d.chance(0.3)) return person(d.chance(0.9) ? m.activeAdmins : m.disabledAdmins);

  return undefined;
}

// A request and resource for a read check. The subject is mostly an admin
// (active, disabled, or an agent of one) beside the readers that rule 105
// must not change; the resource is mostly one a grant does not reach.
export function matrixRead(d: Draw, b: Base, m: MatrixPools, now: number): { request: Obj; resource: number } {
  const r = d.int(0, 99);
  const user = (xs: number[]) => ({ $: 'User', id: d.pick(xs.length > 0 ? xs : b.users) });

  const subject: Obj =
    r < 38 ? user(m.activeAdmins)
    : r < 46 ? user(m.disabledAdmins)
    : r < 58 ? { $: 'Agent', id: d.pick(m.adminAgents.length > 0 ? m.adminAgents : b.agents) }
    : r < 80 ? user(m.plainUsers)
    : r < 88 ? { $: 'Anonymous' }
    : { $: 'Group', id: d.pick([0, ...b.liveGroups]) };

  const pool = d.pick([m.restricted, m.restricted, m.published, m.linked, m.spaces, m.content, b.resources]);
  const resource = pool.length > 0 ? d.pick(pool) : d.pick(b.resources);

  return {
    request: { $: 'Request', subject, now: Math.max(0, now + d.int(-3, 6)), link: d.chance(0.3) ? { $: 'Some', value: d.pick(b.links) } : { $: 'None' } },
    resource,
  };
}
