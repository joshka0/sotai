// Shared vocabulary of the HTTP gate: fact queries on a kernel snapshot, the
// names that CONTRACT.md gives to roles, actions and reasons, and the
// conversion of kernel values to their wire form (server ids, epoch ms).

import type { Value } from '../authz/encoding.ts';

export type Obj = { $: string; [field: string]: Value };

export const ROLE_NAMES = ['none', 'viewer', 'commenter', 'editor', 'manager'] as const;

export const roleName = (n: number): string => ROLE_NAMES[n] ?? `role-${n}`;

export const roleNat = (name: unknown): number => ROLE_NAMES.indexOf(name as (typeof ROLE_NAMES)[number]);

// Kernel Action constructor -> contract action name.
export const ACTION_NAMES: Record<string, string> = {
  Read: 'read', Comment: 'comment', Create: 'create', Edit: 'edit', MoveContent: 'move',
  Delete: 'delete', Share: 'share', Manage: 'manage', Audit: 'audit',
};

export const ACTIONS = Object.keys(ACTION_NAMES);

// Kernel ResourceType constructor <-> contract node type.
export const TYPE_NAMES: Record<string, string> = { InstanceType: 'instance', SpaceType: 'space', FolderType: 'folder', PageType: 'page' };

export const KIND_NAMES = ['', 'instance', 'space', 'folder', 'page'];

// Kernel Reason -> [status, reason code] (CONTRACT.md, "Answers").
export const REASONS: Record<string, [number, string]> = {
  Forbidden: [403, 'forbidden'],
  NotFoundReason: [404, 'not_found'],
  Invalid: [400, 'invalid'],
  LastAdmin: [409, 'last_admin'],
  Cycle: [409, 'cycle'],
  SystemGroup: [409, 'system_group'],
  SyncOnly: [409, 'sync_only'],
};

export class Facts {
  constructor(readonly list: Obj[]) {}

  private rel(f: Obj): string {
    return (f.relation as Obj).$;
  }
  flag(relation: string, object: number): boolean {
    return this.list.some((f) => this.rel(f) === relation && f.object === object);
  }
  has(relation: string, object: number, subject: number): boolean {
    return this.list.some((f) => this.rel(f) === relation && f.object === object && f.subject === subject);
  }
  field(relation: string, object: number): number | undefined {
    const f = this.list.find((x) => this.rel(x) === relation && x.object === object);

    return f === undefined ? undefined : (f.subject as number);
  }
  objects(relation: string): number[] {
    return [...new Set(this.list.filter((f) => this.rel(f) === relation).map((f) => f.object as number))];
  }
  known(u: number): boolean {
    return this.flag('KnownUser', u);
  }
  active(u: number): boolean {
    return this.known(u) && this.flag('Active', u) && !this.flag('SyncDisabled', u) && !this.flag('LocalDisabled', u);
  }
  admin(u: number): boolean {
    return this.active(u) && this.flag('Admin', u);
  }
  synced(u: number): boolean {
    return this.flag('SyncedUser', u);
  }
  // The user or group that a sync command addresses in a SCIM path does not
  // exist: a user that is unknown or removed, a group that is not a local or
  // synced group (CONTRACT.md, decision 16).
  scimTargetMissing(cmd: Obj): boolean {
    switch (cmd.$) {
      case 'EnableUser': case 'DisableUser': case 'DeleteUser': {
        const u = cmd.user as number;

        return !this.known(u) || this.flag('UserDeleted', u);
      }

      case 'RenameGroup': case 'DeleteGroup': case 'SetMembers': case 'AddMember': case 'RemoveMember': {
        const g = cmd.group as number;

        return g !== 0 && !this.flag('LocalGroup', g) && !this.flag('SyncedGroup', g);
      }
    }

    return false;
  }
  agentOwner(a: number): number | undefined {
    return this.field('AgentOwner', a);
  }
  // An agent's token authenticates while the agent is live and its owner active.
  agentUsable(a: number): boolean {
    const owner = this.agentOwner(a);

    return owner !== undefined && !this.flag('AgentRevoked', a) && this.active(owner);
  }
  // 1 instance, 2 space, 3 folder, 4 page, 0 unknown. Tombstones keep their kind.
  kind(id: number): number {
    if (id === 0) return 1;

    if (this.flag('Space', id)) return 2;

    if (this.flag('Folder', id)) return 3;

    if (this.flag('Page', id)) return 4;

    return 0;
  }
  alive(id: number): boolean {
    return id === 0 || (this.kind(id) > 0 && !this.flag('Tombstone', id));
  }
  // Facts in `after` whose (relation, object) is new: the ids a command created.
  static created(before: Facts, after: Facts, relations: string[]): Array<[string, number]> {
    const out: Array<[string, number]> = [];

    for (const relation of relations) {
      for (const object of after.objects(relation)) if (!before.flag(relation, object)) out.push([relation, object]);
    }

    return out;
  }
}

// How each kernel id maps to a server id on the wire.
export interface IdMap {
  user(n: number): string;
  node(n: number): string;
  group(n: number): string;
  agent(n: number): string;
  link(n: number): string;
  time(n: number): number;
}

type Kind = keyof IdMap;

// Constructor fields that hold kernel ids or times. Other numbers (roles,
// flags) stay as they are.
const FIELDS: Record<string, Record<string, Kind>> = {
  User: { id: 'user' }, Group: { id: 'group' }, Agent: { id: 'agent' },
  Person: { id: 'user' }, Token: { id: 'agent' },
  FirstSignIn: { user: 'user' }, Invitation: { inviter: 'user' }, InvitationGrant: { resource: 'node' },
  Grant: { resource: 'node' }, Revoke: { resource: 'node' }, Restrict: { resource: 'node' }, Unrestrict: { resource: 'node' },
  Publish: { resource: 'node' }, Unpublish: { resource: 'node' }, CreateLink: { resource: 'node', expiry: 'time' },
  RevokeLink: { id: 'link' }, CreateFolder: { parent: 'node' }, CreatePage: { parent: 'node' },
  DeleteResource: { id: 'node' }, MoveResource: { id: 'node', destination: 'node' },
  CreateGroup: { id: 'group' }, RenameGroup: { group: 'group' }, DeleteGroup: { group: 'group' },
  SetMembers: { group: 'group' }, AddMember: { group: 'group' }, RemoveMember: { group: 'group' },
  AppointManager: { group: 'group', user: 'user' }, RemoveManager: { group: 'group', user: 'user' },
  EnableUser: { user: 'user' }, DisableUser: { user: 'user' }, DeleteUser: { user: 'user' },
  AddAdmin: { user: 'user' }, RemoveAdmin: { user: 'user' },
  CreateAgent: { scopes: 'node' }, EditAgent: { id: 'agent', scopes: 'node' }, RevokeAgent: { id: 'agent' },
  InvitationGrantDropped: { inviter: 'user', user: 'user', resource: 'node' }, MovedAdminGrants: { item: 'node' },
  SpaceInfo: { resource: 'node' },
  AdminGroupChanged: { admin: 'user', group: 'group' }, AdminPromoted: { admin: 'user' }, AdminGroupState: { group: 'group' },
};

// Fact object and subject kinds per relation, for the relations that views expose.
const FACT_FIELDS: Record<string, [Kind | undefined, Kind | undefined]> = {
  GrantUser: ['node', 'user'], GrantGroup: ['node', 'group'], GrantAgent: ['node', 'agent'],
  MemberUser: ['group', 'user'], MemberGroup: ['group', 'group'], GroupManager: ['group', 'user'],
  RestrictGrant: ['node', 'user'],
};

function convert(value: Value, kind: Kind | undefined, ids: IdMap): Value {
  if (typeof value === 'number') return kind === undefined ? value : ids[kind](value);

  if (Array.isArray(value)) return value.map((v) => convert(v, kind, ids));

  if (value !== null && typeof value === 'object') {
    if (value.$ === 'Some') return { $: 'Some', value: convert(value.value, kind, ids) };

    if (value.$ === 'Fact') {
      const [object, subject] = FACT_FIELDS[(value.relation as Obj).$] ?? [undefined, undefined];

      return { ...value, object: convert(value.object, object, ids), subject: convert(value.subject, subject, ids) };
    }

    const fields = FIELDS[value.$] ?? {};
    const out: Obj = { $: value.$ };

    for (const [key, field] of Object.entries(value)) if (key !== '$') out[key] = convert(field, fields[key], ids);

    return out;
  }

  return value;
}

// A kernel value in the wire encoding of CONTRACT.md.
export function toWire(value: Value, ids: IdMap): Value {
  return convert(value, undefined, ids);
}
