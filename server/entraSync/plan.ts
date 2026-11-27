/**
 * The pure part of the sync: desired state (directory.ts) against the synced
 * users and groups in the kernel, giving the commands a run would apply.
 * No I/O except `isDeleted`, which asks Graph about a synced user that left
 * the scope.
 */
import { createHash } from 'node:crypto';
import type { Directory } from './directory.js';

export type Kind =
  | 'provision' | 'convert' | 'enable' | 'disable' | 'update' | 'delete'
  | 'createGroup' | 'renameGroup' | 'setMembers' | 'deleteGroup';

/** `target` is an id, never a name or an email: a Sotai user id, an Entra object id or a group key. */
export interface Item {
  kind: Kind;
  target: string;
  userId?: string;
  oid?: string;
  name?: string;
  email?: string;
  members?: string[];
}

export interface Refusal { kind: Kind; target: string; reason: string }

/**
 * A synced user in the kernel. `oid` is null for a synced user with no Entra account. `syncDisabled` is the sync's
 * own disable cause; a local disable by an administrator is a different cause that the sync never reads or clears.
 */
export interface KnownUser { id: string; oid: string | null; email: string; name: string; syncDisabled: boolean }

/** A synced group. `members` are object ids; a member that is not a synced Entra user shows as `user:<id>` or `group:<key>`. */
export interface KnownGroup { key: string; name: string; members: Set<string> }

export interface Known {
  users: KnownUser[];
  groups: KnownGroup[];
  /** Sotai user id by lower-case email, for the emails of the users in scope. */
  emailOwners: Map<string, string>;
  /**
   * Object ids bound to a local account that is not a synced user (a Microsoft link). The sync leaves such an account
   * local: no join, no group membership, one `linked_local_account` refusal per run (ADR 0028, linked accounts).
   */
  linked: Set<string>;
}

export interface Plan {
  items: Item[];
  /** Items the plan cannot even try, such as a user with no work email. */
  refused: Refusal[];
  syncedUsers: number;
  /** The disables and deletes of users. */
  removals: Item[];
  emptyScope: boolean;
}

/** More removals than this need an admin's confirmation: 10, or 10 % of the synced users when that is more. */
export function removalCap(syncedUsers: number): number {
  return Math.max(10, syncedUsers / 10);
}

export type HoldReason = 'cap' | 'empty_scope';

export function holdReason(plan: Plan): HoldReason | undefined {
  if (plan.emptyScope) return 'empty_scope';

  return plan.removals.length > removalCap(plan.syncedUsers) ? 'cap' : undefined;
}

/**
 * The digest of the complete commands: kind, target and every value they carry (profile values, group names, sorted
 * members), in a fixed order. Two plans with the same digest apply the same changes.
 */
export function planDigest(items: Item[]): string {
  const commands = items.map(i => JSON.stringify([i.kind, i.target, i.userId ?? null, i.oid ?? null, i.name ?? null, i.email ?? null, i.members ? [...i.members].sort() : null])).sort();

  return createHash('sha256').update(JSON.stringify(commands)).digest('hex');
}

export function counts(items: Item[]): Partial<Record<Kind, number>> {
  const out: Partial<Record<Kind, number>> = {};

  for (const i of items) out[i.kind] = (out[i.kind] ?? 0) + 1;

  return out;
}

const sameSet = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every(x => b.has(x));

export async function planSync(directory: Directory, known: Known, isDeleted: (oid: string) => Promise<boolean>): Promise<Plan> {
  const byOid = new Map(known.users.flatMap(u => u.oid ? [[u.oid.toLowerCase(), u] as const] : []));
  const refused: Refusal[] = [];
  const joins: Item[] = [], enables: Item[] = [], updates: Item[] = [], disables: Item[] = [], deletes: Item[] = [];

  const linkedRefusal = (oid: string): Refusal => ({ kind: 'convert', target: oid, reason: 'linked_local_account' });

  for (const d of directory.users.values()) {
    const k = byOid.get(d.oid);

    if (!k && known.linked.has(d.oid)) { refused.push(linkedRefusal(d.oid)); continue; }

    if (!d.accountEnabled) {
      if (k && !k.syncDisabled) disables.push({ kind: 'disable', target: k.id, userId: k.id, oid: d.oid });
      continue;
    }

    if (!k) {
      if (!d.email) { refused.push({ kind: 'provision', target: d.oid, reason: 'no_work_email' }); continue; }

      joins.push({ kind: known.emailOwners.has(d.email) ? 'convert' : 'provision', target: d.oid, oid: d.oid, name: d.name, email: d.email });
      continue;
    }

    if (k.syncDisabled) enables.push({ kind: 'enable', target: k.id, userId: k.id, oid: d.oid });
    const name = d.name && d.name !== k.name ? d.name : undefined;
    const email = d.email && d.email !== k.email.toLowerCase() ? d.email : undefined;

    if (name !== undefined || email !== undefined) updates.push({ kind: 'update', target: k.id, userId: k.id, oid: d.oid, name, email });
  }

  for (const k of known.users) {
    if (!k.oid || directory.users.has(k.oid.toLowerCase())) continue;

    if (await isDeleted(k.oid)) deletes.push({ kind: 'delete', target: k.id, userId: k.id, oid: k.oid });
    else if (!k.syncDisabled) disables.push({ kind: 'disable', target: k.id, userId: k.id, oid: k.oid });
  }

  // Users before groups, so that members exist. A member counts when it exists now or this run provisions it.
  const willExist = new Set([...byOid.keys(), ...joins.map(j => j.oid!)]);
  const knownGroups = new Map(known.groups.map(g => [g.key.toLowerCase(), g]));
  const groupItems: Item[] = [], groupDeletes: Item[] = [];
  // A group member that will not exist is not left out silently: it is reported once, unless an earlier refusal already explains it.
  const explained = new Set(refused.map(r => r.target));

  for (const g of directory.groups.values()) {
    const members = [...g.members].filter(oid => willExist.has(oid)).sort();

    for (const oid of [...g.members].sort()) {
      if (willExist.has(oid) || explained.has(oid)) continue;
      explained.add(oid);
      refused.push(known.linked.has(oid) ? linkedRefusal(oid) : { kind: 'provision', target: oid, reason: 'disabled_in_entra' });
    }

    const k = knownGroups.get(g.id);

    if (!k) { groupItems.push({ kind: 'createGroup', target: g.id, name: g.name, members }); continue; }

    if (k.name !== g.name) groupItems.push({ kind: 'renameGroup', target: k.key, name: g.name });

    if (!sameSet(k.members, new Set(members))) groupItems.push({ kind: 'setMembers', target: k.key, members });
  }

  for (const k of known.groups) if (!directory.groups.has(k.key.toLowerCase())) groupDeletes.push({ kind: 'deleteGroup', target: k.key });

  const removals = [...disables, ...deletes];

  return {
    items: [...joins, ...enables, ...updates, ...disables, ...deletes, ...groupItems, ...groupDeletes],
    refused, removals, syncedUsers: known.users.length,
    emptyScope: directory.assignments === 0 && known.users.length > 0,
  };
}
