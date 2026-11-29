import type { IdKind } from './store.js';
import { current } from './store.js';
import { queryOne } from '../db/pool.js';

type Kind = IdKind | 'time';

/** A deleted group whose key a later group took; `id` is its old key, `groupId` its kernel id. */
export interface RetiredGroup { retired: true; id: string; groupId: number }

const isRetired = (v: unknown): v is RetiredGroup => typeof v === 'object' && v !== null && (v as RetiredGroup).retired === true;

const fields: Record<string, Record<string, Kind>> = {
  User: { id: 'user' }, Group: { id: 'group' }, Agent: { id: 'agent' }, Person: { id: 'user' }, Token: { id: 'agent' },
  FirstSignIn: { user: 'user' }, Invitation: { inviter: 'user' }, InvitationGrant: { resource: 'node' },
  Grant: { resource: 'node' }, Revoke: { resource: 'node' }, Restrict: { resource: 'node' }, Unrestrict: { resource: 'node' },
  Publish: { resource: 'node' }, Unpublish: { resource: 'node' }, CreateLink: { resource: 'node', expiry: 'time' }, RevokeLink: { id: 'link' },
  CreateFolder: { parent: 'node' }, CreatePage: { parent: 'node' }, DeleteResource: { id: 'node' }, MoveResource: { id: 'node', destination: 'node' },
  CreateGroup: { id: 'group' }, RenameGroup: { group: 'group' }, DeleteGroup: { group: 'group' }, SetMembers: { group: 'group' },
  AddMember: { group: 'group' }, RemoveMember: { group: 'group' }, AppointManager: { group: 'group', user: 'user' }, RemoveManager: { group: 'group', user: 'user' },
  EnableUser: { user: 'user' }, DisableUser: { user: 'user' }, DeleteUser: { user: 'user' }, AddAdmin: { user: 'user' }, RemoveAdmin: { user: 'user' },
  CreateAgent: { scopes: 'node' }, EditAgent: { id: 'agent', scopes: 'node' }, RevokeAgent: { id: 'agent' },
  InvitationGrantDropped: { inviter: 'user', user: 'user', resource: 'node' }, MovedAdminGrants: { item: 'node' }, SpaceInfo: { resource: 'node' },
  AdminGroupChanged: { admin: 'user', group: 'group' }, AdminPromoted: { admin: 'user' }, AdminGroupState: { group: 'group' },
};

const factFields: Record<string, [Kind, Kind]> = {
  GrantUser: ['node', 'user'], GrantGroup: ['node', 'group'], GrantAgent: ['node', 'agent'], RestrictGrant: ['node', 'user'], FolderCreator: ['node', 'user'],
  MemberUser: ['group', 'user'], MemberGroup: ['group', 'group'], GroupManager: ['group', 'user'],
};

export async function wire(value: unknown): Promise<unknown> {
  const { ids } = await current();
  const tokenLabels = new Map<number, { label: string; owner: { id: string; name: string } }>();
  const actors = new Set<number>();

  function collect(v: unknown): void {
    if (!v || typeof v !== 'object') return;

    if ('actor' in v && v.actor && typeof v.actor === 'object' && '$' in v.actor && v.actor.$ === 'Token' && 'id' in v.actor && typeof v.actor.id === 'number') actors.add(v.actor.id);

    for (const child of Object.values(v)) collect(child);
  }

  collect(value);

  for (const binding of ids) {
    const { auditOwner, auditTokenName } = binding.metadata;

    if (!actors.has(binding.nat) || binding.kind !== 'agent' || typeof auditOwner !== 'string' || typeof auditTokenName !== 'string') continue;
    const owner = await queryOne<{ name: string }>('SELECT name FROM users WHERE id::text=$1', [auditOwner]);

    if (owner) tokenLabels.set(binding.nat, { label: `${owner.name} via token ${auditTokenName}`, owner: { id: auditOwner, name: owner.name } });
  }

  // A deleted group that gave up its key is no live key: it shows as `{retired, id: <old key>, groupId: <kernel id>}`.
  const retired = (kind: Kind, nat: number): RetiredGroup | undefined => {
    const gone = kind === 'group' ? ids.find(i => i.kind === 'group-retired' && i.nat === nat) : undefined;

    return gone && { retired: true, id: String(gone.metadata.key), groupId: nat };
  };

  function convert(v: unknown, kind?: Kind): unknown {
    if (typeof v === 'number') return kind && kind !== 'time' ? ids.find(i => i.kind === kind && i.nat === v)?.id ?? retired(kind, v) ?? `missing-${kind}-${v}` : v;

    if (Array.isArray(v)) return v.map(x => convert(x, kind));

    if (!v || typeof v !== 'object') return v;
    const obj = v as Record<string, unknown>;

    if (obj.$ === 'Some') return { $: 'Some', value: convert(obj.value, kind) };

    if (obj.$ === 'Fact') {
      const relation = (obj.relation as { $: string }).$;
      const [object, subject] = factFields[relation] ?? [];

      return { ...obj, object: convert(obj.object, object), subject: convert(obj.subject, subject) };
    }

    const converted = Object.fromEntries(Object.entries(obj).map(([key, val]) => [key, convert(val, fields[String(obj.$)]?.[key])]));
    const actor = obj.actor;

    if (obj.$ === 'AuditEntry' && actor && typeof actor === 'object' && '$' in actor && actor.$ === 'Token' && 'id' in actor && typeof actor.id === 'number') {
      const label = tokenLabels.get(actor.id);

      if (label) return { ...converted, actorLabel: label.label, owner: label.owner };
    }

    // A group subject `{$: 'Group', id}` keeps its tag and takes the retired fields in place of its id.
    const { id } = converted;

    return obj.$ === 'Group' && isRetired(id) ? { $: 'Group', ...id } : converted;
  }

  return convert(value);
}
