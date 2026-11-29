// Seeded random cases: command sequences from the seed state, with view calls
// on every state the sequence reaches. The oracle answers each call, and its
// verdicts steer the sequence toward accepted commands, so that states grow
// deep. The same seed always yields the same cases.

import { canonical, type Value } from './encoding.ts';
import { adminBatch, matrixActor, matrixPools, matrixRead, partialBatch, type Draw, type MatrixPools } from './generate-matrix.ts';
import type { FunctionName, Oracle } from './oracle.ts';

type Obj = { $: string; [field: string]: Value };

export interface GeneratedCase {
  fn: FunctionName;
  args: Value[];
  expected: Value;
  sequence: number;
  step: number;
}

export interface GeneratorStats {
  sequences: number;
  attempts: number;
  accepted: number;
  maxDepth: number;
  acceptedKinds: Record<string, number>;
}

const fact = (relation: string, object: number, subject = 0, value = 0): Obj => ({ $: 'Fact', relation: { $: relation }, object, subject, value });

// The seed state of authz/laws/progress-cases.bend (`initial`): admin 1,
// directory users 2-4, a known user 5, a synced group 50 and a synced user 4.
export const SEED_STATE: Obj = {
  $: 'Genesis',
  admin: 1,
  directory: [2, 3, 4],
  seed: [fact('KnownUser', 5), fact('SyncedGroup', 50), fact('SyncedUser', 4)],
};

const ACTIONS = ['Read', 'Comment', 'Create', 'Edit', 'MoveContent', 'Delete', 'Share', 'Manage', 'Audit'];
const RESOURCE_TYPES = ['InstanceType', 'SpaceType', 'FolderType', 'PageType'];
const COMMANDS = [
  'FirstSignIn', 'Grant', 'Revoke', 'Restrict', 'Unrestrict', 'Publish', 'Unpublish', 'CreateLink', 'RevokeLink',
  'CreateSpace', 'CreateFolder', 'CreatePage', 'DeleteResource', 'MoveResource', 'CreateGroup', 'RenameGroup',
  'DeleteGroup', 'SetMembers', 'AddMember', 'RemoveMember', 'AppointManager', 'RemoveManager', 'EnableUser',
  'DisableUser', 'DeleteUser', 'AddAdmin', 'RemoveAdmin', 'GrantCreator', 'RevokeCreator', 'CreateAgent',
  'EditAgent', 'RevokeAgent', 'ProvisionUser', 'ConvertUser',
];
// Content and sharing commands build deep states; user removal ends them.
const WEIGHTS: Record<string, number> = {
  Grant: 6, CreateFolder: 5, CreatePage: 6, CreateSpace: 2, CreateLink: 3, MoveResource: 4, Restrict: 2,
  AddMember: 3, RemoveMember: 2, SetMembers: 2, EditAgent: 2, RevokeLink: 2, CreateGroup: 2, AppointManager: 2, DisableUser: 0.5, DeleteUser: 0.5, RemoveAdmin: 0.5,
  ProvisionUser: 4, ConvertUser: 3,
};
// Revision 15: the access matrix adds the admin batch (rules 108 to 111).
const MATRIX_COMMANDS = [...COMMANDS, 'AdminBatch'];
WEIGHTS.AdminBatch = 5;
const weighted = (kinds: string[]) => kinds.flatMap((kind) => Array<string>(Math.round((WEIGHTS[kind] ?? 1) * 2)).fill(kind));
const SYNC_COMMANDS = ['CreateGroup', 'RenameGroup', 'DeleteGroup', 'SetMembers', 'AddMember', 'RemoveMember', 'EnableUser', 'DisableUser', 'DeleteUser'];
// Only the sync runs these; another actor gets Forbidden.
const SYNC_ONLY = ['ProvisionUser', 'ConvertUser'];
const TOKEN_COMMANDS = ['CreateFolder', 'CreatePage', 'CreateLink', 'RevokeLink', 'DeleteResource', 'MoveResource', 'CreateSpace', 'AddMember', 'RemoveMember'];
const VIEWS: FunctionName[] = [
  'check', 'check', 'check', 'lookup', 'lookup', 'readAnswer', 'recheck', 'audit', 'listGrants', 'spaceDirectory',
  'agentAudit', 'groupNames', 'groupInfo', 'adminMembershipAudit', 'reachable', 'tick', 'applyLive',
];

// Revision 15 asks for more read answers: Found, FoundByAdminRead and NotFound.
const MATRIX_VIEWS = [...VIEWS, 'readAnswer', 'readAnswer', 'readAnswer', 'readAnswer', 'check'] as FunctionName[];

// mulberry32: a small, fast, seedable generator.
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Ids that the current facts name, plus a few that they do not.
interface Pools {
  users: number[];
  resources: number[];
  groups: number[];
  agents: number[];
  links: number[];
  admins: number[];
  managers: number[];
  deleted: number[];
  containers: number[];
  liveGroups: number[];
  syncedGroups: number[];
  syncedUsers: number[];
  // Users by the facts that the identity commands read.
  knownUsers: number[];
  deletedUsers: number[];
  syncDisabled: number[];
  // Known, local (not synced) and not an admin: a conversion succeeds.
  convertible: number[];
  // [object, subject] pairs of group manager, group member and agent owner facts.
  groupManagers: Array<[number, number]>;
  members: Array<[number, Obj]>;
  owners: Array<[number, number]>;
  // Rules 137 and 138: [resource, user, role] of user grants and [resource, agent, role] of agent grants.
  userGrants: Array<[number, number, number]>;
  agentGrants: Array<[number, number, number]>;
  // Alive, unrestricted folders without a live folder or page below them.
  emptyFolders: number[];
}

function pools(facts: Value): Pools {
  const ids = (relations: string[]) => [
    ...new Set((facts as Obj[]).filter((f) => relations.includes((f.relation as Obj).$)).map((f) => f.object as number)),
  ];
  const pairs = (relation: string) =>
    (facts as Obj[]).filter((f) => (f.relation as Obj).$ === relation).map((f) => [f.object as number, f.subject as number] as [number, number]);
  const triples = (relation: string) =>
    (facts as Obj[]).filter((f) => (f.relation as Obj).$ === relation).map((f) => [f.object as number, f.subject as number, f.value as number] as [number, number, number]);
  const deleted = ids(['Tombstone']);
  const alive = (xs: number[]) => xs.filter((r) => !deleted.includes(r));
  const resources = alive(ids(['Space', 'Folder', 'Page']));
  const deletedGroups = ids(['GroupDeleted']);
  const used = ids(['UsedId']);
  const agents = ids(['AgentOwner', 'AgentRevoked']);
  const nextId = Math.max(0, ...used) + 1;
  return {
    users: [...new Set([...ids(['KnownUser']), 0, 5, 6, 7, 9])],
    resources: [...resources, 0, nextId],
    groups: [...new Set([...ids(['LocalGroup', 'SyncedGroup', 'GroupDeleted']), 0, 40, 41, 42, 50, 51])],
    agents: [...agents, 0, Math.max(0, ...agents) + 1],
    links: [...ids(['LinkTarget']), nextId],
    admins: ids(['Admin']),
    managers: [
      ...new Set((facts as Obj[]).filter((f) => (f.relation as Obj).$ === 'GrantUser' && (f.value as number) >= 3).map((f) => f.subject as number)),
    ],
    deleted,
    containers: alive(ids(['Space', 'Folder'])),
    liveGroups: ids(['LocalGroup', 'SyncedGroup']).filter((g) => !deletedGroups.includes(g)),
    syncedGroups: ids(['SyncedGroup']).filter((g) => !deletedGroups.includes(g)),
    syncedUsers: ids(['SyncedUser']),
    knownUsers: ids(['KnownUser']),
    deletedUsers: ids(['UserDeleted']),
    syncDisabled: ids(['SyncDisabled']).filter((u) => ids(['KnownUser']).includes(u)),
    convertible: ids(['KnownUser']).filter((u) => !ids(['SyncedUser', 'Admin']).includes(u)),
    groupManagers: pairs('GroupManager'),
    members: [
      ...pairs('MemberUser').map(([g, u]): [number, Obj] => [g, { $: 'User', id: u }]),
      ...pairs('MemberGroup').map(([g, h]): [number, Obj] => [g, { $: 'Group', id: h }]),
    ],
    owners: pairs('AgentOwner'),
    userGrants: triples('GrantUser'),
    agentGrants: triples('GrantAgent'),
    emptyFolders: alive(ids(['Folder'])).filter(
      (f) =>
        !ids(['Restricted']).includes(f) &&
        !(facts as Obj[]).some((x) => ['Folder', 'Page'].includes((x.relation as Obj).$) && x.subject === f && !deleted.includes(x.object as number)),
    ),
  };
}

export class CaseGenerator {
  private random: () => number;
  stats: GeneratorStats = { sequences: 0, attempts: 0, accepted: 0, maxDepth: 0, acceptedKinds: {} };

  // With `matrix` the sequences also hold admin batches, admin actors and
  // targeted read checks (revision 15). Without it the stream is as before.
  private commands: string[];
  private weighted: string[];
  private m?: MatrixPools;
  private draw: Draw = { chance: (p) => this.chance(p), int: (lo, hi) => this.int(lo, hi), pick: (xs) => this.pick(xs) };

  constructor(private oracle: Oracle, seed: number, matrix = false) {
    this.random = rng(seed);
    this.aimRandom = rng(seed ^ 0x5bd1e995);
    const partial = rng(seed ^ 0x27d4eb2f);
    this.partialDraw = {
      chance: (p) => partial() < p,
      int: (lo, hi) => lo + Math.floor(partial() * (hi - lo + 1)),
      pick: (xs) => xs[Math.floor(partial() * xs.length)],
    };
    this.commands = matrix ? MATRIX_COMMANDS : COMMANDS;
    this.weighted = weighted(this.commands);
    this.matrix = matrix;
  }

  private matrix: boolean;
  // Draws of the partly refused batches (rule 110), from their own stream so
  // that every other case of a seed stays as it was.
  private partialDraw: Draw;
  // The actor that an aimed command was drawn for; actor() takes it once.
  private aim?: Obj;
  private aimRandom: () => number;
  private aimChance(p: number): boolean {
    return this.aimRandom() < p;
  }
  private aimPick<T>(xs: readonly T[]): T {
    return xs[Math.floor(this.aimRandom() * xs.length)];
  }
  // Rule 138, tracked from the log and not read from the kernel: the person
  // whose accepted CreateFolder made each folder of the current sequence.
  private creators = new Map<number, number>();

  private chance(p: number): boolean {
    return this.random() < p;
  }

  private int(lo: number, hi: number): number {
    return lo + Math.floor(this.random() * (hi - lo + 1));
  }

  private pick<T>(xs: readonly T[]): T {
    return xs[Math.floor(this.random() * xs.length)];
  }

  private some<T>(xs: readonly T[], max: number): T[] {
    return Array.from({ length: this.int(0, max) }, () => this.pick(xs));
  }

  private maybe(value: () => Value, p = 0.5): Obj {
    return this.chance(p) ? { $: 'Some', value: value() } : { $: 'None' };
  }

  private subject(p: Pools): Obj {
    const r = this.random();
    if (r < 0.55) return { $: 'User', id: this.pick(p.users) };
    if (r < 0.75) return { $: 'Group', id: this.group(p) };
    if (r < 0.92) return { $: 'Agent', id: this.pick(p.agents) };
    return { $: 'Anonymous' };
  }

  // Mostly a group that exists, sometimes any candidate id.
  private group(p: Pools): number {
    return p.liveGroups.length > 0 && this.chance(0.75) ? this.pick(p.liveGroups) : this.pick(p.groups);
  }

  private resource(p: Pools): number {
    return p.deleted.length > 0 && this.chance(0.1) ? this.pick(p.deleted) : this.pick(p.resources);
  }

  private member(p: Pools): Obj {
    const r = this.random();
    if (r < 0.25 && p.syncedUsers.length > 0) return { $: 'User', id: this.pick(p.syncedUsers) };
    return r < 0.75 ? { $: 'User', id: this.pick(p.users) } : { $: 'Group', id: this.group(p) };
  }

  private role(): number {
    return this.chance(0.9) ? this.int(1, 4) : this.pick([0, 5]);
  }

  private request(p: Pools, now: number): Obj {
    const r = this.random();
    const subject: Obj =
      r < 0.6 ? { $: 'User', id: this.pick(p.users) }
      : r < 0.65 ? { $: 'Group', id: this.pick(p.groups) }
      : r < 0.85 ? { $: 'Agent', id: this.pick(p.agents) }
      : { $: 'Anonymous' };
    return { $: 'Request', subject, now: Math.max(0, now + this.int(-3, 6)), link: this.maybe(() => this.pick(p.links), 0.3) };
  }

  // The normal actor is always drawn, so the main random stream stays the
  // same whether or not the command was aimed.
  private actor(p: Pools, kind: string, command: Obj): Obj {
    const aimed = this.aim;
    this.aim = undefined;
    const drawn = this.drawActor(p, kind, command);
    return aimed ?? drawn;
  }

  private drawActor(p: Pools, kind: string, command: Obj): Obj {
    const admin = this.m && matrixActor(this.draw, p, this.m, kind);
    if (admin) return admin;
    if (kind === 'FirstSignIn' && this.chance(0.9)) return { $: 'SignIn' };
    if (['AddMember', 'RemoveMember', 'SetMembers'].includes(kind) && p.syncedGroups.includes(command.group as number) && this.chance(0.7)) {
      return { $: 'Sync' };
    }
    if ((kind === 'AddMember' || kind === 'RemoveMember') && this.chance(0.4)) {
      const managers = p.groupManagers.filter(([g]) => g === command.group);
      if (managers.length > 0) return { $: 'Person', id: this.pick(managers)[1] };
    }
    if ((kind === 'EditAgent' || kind === 'RevokeAgent') && this.chance(0.6)) {
      const owners = p.owners.filter(([a]) => a === command.id);
      if (owners.length > 0) return { $: 'Person', id: this.pick(owners)[1] };
    }
    if (SYNC_ONLY.includes(kind) && this.chance(0.9)) return { $: 'Sync' };
    if (SYNC_COMMANDS.includes(kind) && this.chance(0.25)) return { $: 'Sync' };
    if (TOKEN_COMMANDS.includes(kind) && this.chance(0.3)) return { $: 'Token', id: this.pick(p.agents) };
    const r = this.random();
    if (r < 0.04) return { $: 'Token', id: this.pick(p.agents) };
    if (r < 0.06) return { $: 'Sync' };
    if (r < 0.07) return { $: 'SignIn' };
    if (r < 0.3 && p.admins.length > 0) return { $: 'Person', id: this.pick(p.admins) };
    if (r < 0.75 && p.managers.length > 0) return { $: 'Person', id: this.pick(p.managers) };
    return { $: 'Person', id: this.pick(p.users) };
  }

  // The normal command is always drawn first; an aimed one (matrix only,
  // from its own random stream) replaces it.
  private command(p: Pools, kind: string, now: number): Obj {
    const drawn = this.drawCommand(p, kind, now);
    this.aim = undefined;
    return (this.m && this.aimed(p, kind)) || drawn;
  }

  private drawCommand(p: Pools, kind: string, now: number): Obj {
    const resource = () => this.resource(p);
    const scopes = () => this.maybe(() => this.some(p.resources, 2), 0.4);
    switch (kind) {
      case 'FirstSignIn':
        return {
          $: kind,
          user: this.pick([5, 6, 7, 8, this.pick(p.users)]),
          synced: this.chance(0.3),
          invitation: this.maybe(() => ({
            $: 'Invitation',
            inviter: this.pick(p.users),
            grants: this.some(p.resources, 2).map((r) => ({ $: 'InvitationGrant', resource: r, role: this.role() })),
          })),
        };
      case 'Grant': case 'Revoke': {
        // With the matrix, half of the grants and revokes aim at a space, some at `everyone`.
        const target = this.m && this.m.spaces.length > 0 && this.chance(0.5) ? this.pick(this.m.spaces) : resource();
        const grantee = this.m && this.chance(0.15) ? { $: 'Group', id: 0 } : this.subject(p);
        return kind === 'Grant' ? { $: kind, resource: target, grantee, role: this.role() } : { $: kind, resource: target, grantee };
      }
      case 'AdminBatch': return adminBatch(this.draw, p, this.m!);
      case 'Restrict': case 'Unrestrict': case 'Publish': case 'Unpublish': return { $: kind, resource: resource() };
      case 'CreateLink': return { $: kind, resource: resource(), expiry: this.maybe(() => now + this.int(0, 8)) };
      case 'RevokeLink': return { $: kind, id: this.pick(p.links) };
      case 'CreateSpace': return { $: kind };
      case 'CreateFolder': case 'CreatePage': return { $: kind, parent: resource() };
      case 'DeleteResource': return { $: kind, id: resource() };
      case 'MoveResource':
        return { $: kind, id: resource(), destination: p.containers.length > 0 && this.chance(0.7) ? this.pick(p.containers) : resource() };
      case 'CreateGroup': return { $: kind, id: this.pick(p.groups), synced: this.chance(0.4) };
      case 'RenameGroup': return { $: kind, group: this.group(p), name: `Group ${this.int(1, 9)}` };
      case 'DeleteGroup': return { $: kind, group: this.group(p) };
      case 'SetMembers': return { $: kind, group: this.group(p), members: Array.from({ length: this.int(0, 3) }, () => this.member(p)) };
      case 'AddMember': return { $: kind, group: this.group(p), member: this.member(p) };
      case 'RemoveMember': {
        if (p.members.length > 0 && this.chance(0.6)) {
          const [group, member] = this.pick(p.members);
          return { $: kind, group, member };
        }
        return { $: kind, group: this.group(p), member: this.member(p) };
      }
      case 'AppointManager': case 'RemoveManager': return { $: kind, group: this.group(p), user: this.pick(p.users) };
      case 'EnableUser': case 'DisableUser': case 'DeleteUser': case 'AddAdmin': case 'RemoveAdmin': {
        // Aim some at the users that the sync made or disabled.
        if (kind === 'EnableUser' && p.syncDisabled.length > 0 && this.chance(0.3)) return { $: kind, user: this.pick(p.syncDisabled) };
        if (['EnableUser', 'DisableUser', 'DeleteUser'].includes(kind) && p.syncedUsers.length > 0 && this.chance(0.3)) return { $: kind, user: this.pick(p.syncedUsers) };
        return { $: kind, user: this.pick(p.users) };
      }
      case 'ProvisionUser': {
        // Mostly a fresh id; sometimes zero, a known or a deleted id (refused).
        const fresh = Array.from({ length: 8 }, (_, k) => k + 6).filter((n) => !p.knownUsers.includes(n) && !p.deletedUsers.includes(n));
        const user = fresh.length === 0 || this.chance(0.15) ? this.pick([0, ...p.knownUsers, ...p.deletedUsers]) : this.pick(fresh);
        return { $: kind, user, active: this.chance(0.5) };
      }
      case 'ConvertUser': {
        // Mostly a convertible user; sometimes an admin, a synced, an unknown or a deleted user (refused).
        const r = this.random();
        const admins = p.knownUsers.filter((u) => p.admins.includes(u));
        const user = r < 0.7 && p.convertible.length > 0 ? this.pick(p.convertible)
          : r < 0.8 && admins.length > 0 ? this.pick(admins)
          : r < 0.88 && p.syncedUsers.length > 0 ? this.pick(p.syncedUsers)
          : r < 0.95 ? this.pick([0, 99])
          : this.pick([...p.deletedUsers, 99]);
        return { $: kind, user };
      }
      case 'GrantCreator': case 'RevokeCreator': return { $: kind, grantee: this.subject(p) };
      case 'CreateAgent': return { $: kind, maximum: this.role(), scopes: scopes() };
      case 'EditAgent': return { $: kind, id: this.pick(p.agents), maximum: this.role(), scopes: scopes() };
      case 'RevokeAgent': return { $: kind, id: this.pick(p.agents) };
    }
    throw new Error(`unknown command ${kind}`);
  }

  // Matrix draws for rules 137 and 138 (gate case K12): a creator restricts an
  // empty folder it made; a manager makes an agent and gives it editor on a container;
  // a token creates a folder where its agent holds editor or more; an editor
  // creates a folder. Each sets the actor that actor() returns next.
  private aimed(p: Pools, kind: string): Obj | undefined {
    if (kind === 'Restrict' && this.aimChance(0.9)) {
      const mine = p.emptyFolders.filter((f) => this.creators.has(f));
      if (mine.length === 0) return undefined;
      // Mostly a creator with no manager grant anywhere, so that the clause, not the manager role, decides.
      const plain = mine.filter((f) => !p.userGrants.some(([, u, role]) => u === this.creators.get(f) && role === 4));
      const folder = this.aimPick(plain.length > 0 && this.aimChance(0.8) ? plain : mine);
      this.aim = { $: 'Person', id: this.creators.get(folder)! };
      return { $: 'Restrict', resource: folder };
    }
    if (kind === 'CreateAgent' && this.aimChance(0.6)) {
      // A manager of a container makes an agent, so that it can later give the agent a role there.
      const managers = p.userGrants.filter(([r, , role]) => role === 4 && p.containers.includes(r));
      if (managers.length === 0) return undefined;
      this.aim = { $: 'Person', id: this.aimPick(managers)[1] };
      return { $: 'CreateAgent', maximum: this.aimChance(0.5) ? 3 : 4, scopes: { $: 'None' } };
    }
    if (kind === 'Grant' && this.aimChance(0.12)) {
      // A manager makes another user editor of a container: editors who can create folders.
      const managed = p.userGrants.filter(([r, , role]) => role === 4 && p.containers.includes(r));
      const others = p.users.filter((v) => v > 0);
      if (managed.length === 0 || others.length === 0) return undefined;
      const [r, u] = this.aimPick(managed);
      this.aim = { $: 'Person', id: u };
      return { $: 'Grant', resource: r, grantee: { $: 'User', id: this.aimPick(others) }, role: 3 };
    }
    if (kind === 'Grant' && this.aimChance(0.35)) {
      const choices = p.userGrants.flatMap(([r, u, role]) =>
        role === 4 && p.containers.includes(r) ? p.owners.filter(([, o]) => o === u).map(([a]): [number, number, number] => [r, u, a]) : [],
      );
      if (choices.length === 0) return undefined;
      const [r, u, a] = this.aimPick(choices);
      this.aim = { $: 'Person', id: u };
      return { $: 'Grant', resource: r, grantee: { $: 'Agent', id: a }, role: this.aimChance(0.5) ? 3 : 4 };
    }
    if (kind === 'CreateFolder' && this.aimChance(0.4)) {
      const holders = p.agentGrants.filter(([r, , role]) => role >= 3 && p.containers.includes(r));
      if (holders.length === 0) return undefined;
      const [r, a] = this.aimPick(holders);
      this.aim = { $: 'Token', id: a };
      return { $: 'CreateFolder', parent: r };
    }
    if (kind === 'CreateFolder' && this.aimChance(0.5)) {
      // An editor, not a manager, makes a folder: the creator clause has a non-manager to act on.
      const editors = p.userGrants.filter(([r, , role]) => role === 3 && p.containers.includes(r));
      if (editors.length === 0) return undefined;
      const [r, u] = this.aimPick(editors);
      this.aim = { $: 'Person', id: u };
      return { $: 'CreateFolder', parent: r };
    }
    return undefined;
  }

  private sessions(p: Pools, now: number): Obj[] {
    return Array.from({ length: this.int(0, 3) }, () => ({ $: 'LiveSession', request: this.request(p, now), resource: this.pick(p.resources), rank: this.int(0, 4) }));
  }

  private view(fn: FunctionName, state: Value, p: Pools, now: number): Value[] {
    // A targeted read check: an admin and a resource that a grant may not reach.
    const aim = this.m && ['check', 'readAnswer', 'recheck', 'listGrants'].includes(fn) && this.chance(0.6) ? matrixRead(this.draw, p, this.m, now) : undefined;
    const req = () => aim?.request ?? this.request(p, now);
    const resource = () => aim?.resource ?? this.resource(p);
    switch (fn) {
      case 'check': return [state, req(), { $: aim && this.chance(0.7) ? 'Read' : this.pick(ACTIONS) }, resource()];
      case 'lookup': return [state, req(), { $: this.pick(ACTIONS) }, { $: this.pick(RESOURCE_TYPES) }, this.maybe(resource)];
      case 'readAnswer': case 'recheck': case 'listGrants': case 'audit': return [state, req(), resource()];
      case 'agentAudit': return [state, req(), this.pick(p.agents)];
      case 'spaceDirectory': case 'adminMembershipAudit': return [state, req()];
      case 'groupNames': return [state, this.pick(p.users)];
      case 'groupInfo': return [state, this.pick(p.users), this.group(p)];
      case 'reachable': return [state];
      case 'tick': return [state, now + this.int(0, 6), this.sessions(p, now)];
      case 'applyLive': {
        const kind = this.pick(this.commands);
        const command = this.command(p, kind, now);
        return [state, this.actor(p, kind, command), command, now, this.sessions(p, now)];
      }
      default: throw new Error(`no view generator for ${fn}`);
    }
  }

  // Rule 110 (gate failure list item 38): with the matrix, some steps send one
  // extra batch of an active admin that the kernel refuses in part: its
  // planted changes are refused, its other changes alone are accepted. The
  // batch changes nothing, so the sequence goes on as without it. A draw
  // that the kernel does not answer that way is dropped.
  private partial(state: Value, p: Pools, now: number, admit?: (apply: Value[]) => boolean): Value[] | undefined {
    const d = this.partialDraw;
    if (!this.m || this.m.activeAdmins.length === 0 || !d.chance(0.2)) return undefined;
    const batch = partialBatch(d, p, this.m, p.resources[p.resources.length - 1]);
    if (!batch) return undefined;
    const actor: Obj = { $: 'Person', id: d.pick(this.m.activeAdmins) };
    const args = [state, actor, { $: 'AdminBatch', changes: batch.changes }, now];
    if (admit && !admit(args)) return undefined;
    const outcome = this.oracle.call('apply', args) as Obj;
    const reason = outcome.reason as Obj | undefined;
    if (outcome.$ !== 'Rejected' || reason?.$ !== 'BatchRefused') return undefined;
    const named = (reason.refusals as Obj[]).map((f) => f.index as number);
    if (canonical(named) !== canonical(batch.refused)) return undefined;
    const rest = batch.changes.filter((_, k) => !batch.refused.includes(k));
    if ((this.oracle.call('apply', [state, actor, { $: 'AdminBatch', changes: rest }, now]) as Obj).$ !== 'Accepted') return undefined;
    return args;
  }

  // One sequence of `steps` commands. Each step tries candidate commands and
  // keeps an accepted one when it finds one, with probability `bias`.
  // `admit`, when given, drops candidate commands before the oracle sees
  // them (the HTTP gate drops commands that HTTP cannot express). Without it
  // the cases are the same as before.
  *sequence(index: number, steps: number, views: number, bias = 0.85, admit?: (apply: Value[]) => boolean): Generator<GeneratedCase> {
    this.stats.sequences++;
    let state: Value = SEED_STATE;
    let now = 0;
    let depth = 0;
    this.creators = new Map();
    for (let step = 0; step < steps; step++) {
      const facts = this.oracle.snapshot(state);
      const p = pools(facts);
      this.m = this.matrix ? matrixPools(facts, p) : undefined;
      for (let v = 0; v < views; v++) {
        const fn = this.pick(this.matrix ? MATRIX_VIEWS : VIEWS);
        const args = this.view(fn, state, p, now);
        yield { fn, args, expected: this.oracle.call(fn, args), sequence: index, step };
      }
      const partial = this.partial(state, p, now, admit);
      if (partial) {
        this.stats.attempts++;
        yield { fn: 'apply', args: partial, expected: this.oracle.call('apply', partial), sequence: index, step };
      }
      const wantAccepted = this.chance(bias);
      let next: Value | undefined;
      for (let attempt = 0; attempt < 16 && next === undefined; attempt++) {
        const kind = this.pick(this.weighted);
        const command = this.command(p, kind, now);
        const actor = this.actor(p, kind, command);
        const args = [state, actor, command, now];
        if (admit && !admit(args)) continue;
        const expected = this.oracle.call('apply', args);
        this.stats.attempts++;
        yield { fn: 'apply', args, expected, sequence: index, step };
        const accepted = (expected as Obj).$ === 'Accepted';
        if (accepted || !wantAccepted) {
          if (accepted) {
            next = (expected as Obj).state;
            if (kind === 'CreateFolder' && actor.$ === 'Person') {
              const before = new Set(p.containers);
              for (const f of pools(this.oracle.snapshot(next)).containers) if (!before.has(f)) this.creators.set(f, actor.id as number);
            }
            if (kind === 'DeleteUser') for (const [f, u] of this.creators) if (u === command.user) this.creators.delete(f);
            depth++;
            this.stats.accepted++;
            this.stats.acceptedKinds[kind] = (this.stats.acceptedKinds[kind] ?? 0) + 1;
          }
          break;
        }
      }
      if (next !== undefined) state = next;
      now += this.int(0, 3);
    }
    this.stats.maxDepth = Math.max(this.stats.maxDepth, depth);
  }
}
