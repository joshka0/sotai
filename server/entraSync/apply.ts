/**
 * Applies one planned item as kernel actor `Sync`, each in its own
 * authorization transaction. The transaction takes the cross-replica
 * authorization lock, so the item sees every sign-in and admin edit that
 * committed before it; what it needs to be true (no account yet for an object
 * id, the group still there) is read again under that lock.
 */
import type * as T from '../authz/types.js';
import { snapshot } from '../authz/replay.js';
import { flag } from '../authz/facts.js';
import { members as groupMembers } from '../authz/group-views.js';
import * as S from '../authorization/store.js';
import { deleteUserWrites, ensureUser, setActive, updateProfile, userIdOfOid } from '../authorization/syncUsers.js';
import { createGroup, deleteGroup, renameGroup, setMembers } from '../authorization/syncGroups.js';
import type { Item } from './plan.js';
import { assertGeneration } from './runStore.js';
import { publishSyncIdentity, type SyncEmailProofs } from '../auth/graphEmailProofs.js';
import { authConfig } from '../auth/config.js';
import { queryOne } from '../db/pool.js';

/**
 * What one item did: `changed` is false when the kernel already had the result, `unresolved` are the members that
 * have no account, and `linked` the object ids bound to a local account that is not synced (a Microsoft link). `cleanup` (a removal only) settles after the commit, when the user's assistant work has stopped.
 */
export interface Applied { changed: boolean; unresolved: string[]; linked: string[]; cleanup?: Promise<void> }
const changed = (unresolved: string[] = [], linked: string[] = []): Applied => ({ changed: true, unresolved, linked });

/** True when the user exists in the kernel and is not a synced user: a local account, maybe with a Microsoft link. */
async function isLocal(nat: number): Promise<boolean> {
  const facts = snapshot((await S.current()).state);
  return !flag(facts, { $: 'SyncedUser' }, nat);
}
const isLocalUser = async (userId: string) => {
  const nat = await S.id('user', userId);
  return nat !== S.UNKNOWN && await isLocal(nat);
};

/**
 * The members that have an account now, from the outcomes of the users applied before the groups. An object id with
 * no account (a refused conversion, for example) is not a member: it is returned as unresolved, for the run result.
 * An object id bound to a local account (a Microsoft link made after the plan) is left out too, so that the kernel
 * writes the rest of the group instead of refusing the whole set; it is returned as linked.
 */
async function resolve(oids: string[]): Promise<{ subjects: T.Subject[]; unresolved: string[]; linked: string[] }> {
  const subjects: T.Subject[] = [], unresolved: string[] = [], linked: string[] = [];
  for (const oid of oids) {
    const userId = await userIdOfOid(oid);
    const nat = userId ? await S.id('user', userId) : S.UNKNOWN;
    if (nat === S.UNKNOWN) unresolved.push(oid);
    else if (await isLocal(nat)) linked.push(oid);
    else subjects.push({ $: 'User', id: nat });
  }
  return { subjects, unresolved, linked };
}

const memberKey = (kind: 'User' | 'Group', id: number) => `${kind}:${id}`;

/** True when the group has exactly these members now. A write of the same set would only add an event. */
async function hasMembers(group: number, wanted: T.Subject[]): Promise<boolean> {
  const facts = snapshot((await S.current()).state);
  const have = new Set(groupMembers(facts, facts, group).map(m => memberKey(m.relation.$ === 'MemberGroup' ? 'Group' : 'User', m.subject)));
  const want = new Set(wanted.flatMap(m => m.$ === 'User' || m.$ === 'Group' ? [memberKey(m.$, m.id)] : []));
  return have.size === want.size && [...want].every(k => have.has(k));
}

const groupId = async (key: string) => {
  const nat = await S.id('group', key);
  if (nat === S.UNKNOWN) S.missing();
  return nat;
};

/**
 * Applies `item` in an authorization transaction that first checks the run's generation. A run that lost its lock
 * with its connection, and was overtaken by a newer run, stops here before it writes anything (ADR 0028).
 */
export function applyItem(item: Item, generation: number, proofs: SyncEmailProofs): Promise<Applied> {
  return S.transaction(async () => {
    await assertGeneration(generation);
    return applyInside(item, proofs);
  });
}

async function applyInside(item: Item, proofs: SyncEmailProofs): Promise<Applied> {
  switch (item.kind) {
    case 'provision':
    case 'convert': {
      const joined = await ensureUser({ oid: item.oid!, email: item.email!, name: item.name!, active: true }, 'graph');
      // A Microsoft link made after the plan: the account stays local, and nothing changed.
      if (joined.how === 'bound' && await isLocalUser(joined.userId)) return { changed: false, unresolved: [], linked: [item.oid!] };
      if (joined.how !== 'bound') await publishSyncIdentity(proofs, authConfig().entra!.tenantIds[0], item.oid!);
      return changed();
    }
    case 'enable': await setActive(item.userId!, true); return changed();
    case 'disable': await setActive(item.userId!, false); return changed();
    case 'update': {
      const before = item.email === undefined ? undefined : await queryOne<{ email: string }>('SELECT email FROM users WHERE id=$1', [item.userId]);
      await S.transaction(() => updateProfile(item.userId!, { name: item.name, email: item.email }));
      if (item.email !== undefined && before && before.email.toLowerCase() !== item.email.toLowerCase()) {
        await publishSyncIdentity(proofs, authConfig().entra!.tenantIds[0], item.oid!);
      }
      return changed();
    }
    case 'delete': return { ...changed(), cleanup: (await deleteUserWrites(item.userId!, 'graph')).cleanup };
    case 'createGroup':
      return S.transaction(async () => {
        const group = await createGroup(item.target, item.name!), { subjects, unresolved, linked } = await resolve(item.members!);
        if (subjects.length) await setMembers(group, subjects);
        return changed(unresolved, linked);
      });
    case 'renameGroup':
      await S.transaction(async () => renameGroup(item.target, await groupId(item.target), item.name!));
      return changed();
    case 'setMembers':
      return S.transaction(async () => {
        const group = await groupId(item.target), { subjects, unresolved, linked } = await resolve(item.members!);
        if (await hasMembers(group, subjects)) return { changed: false, unresolved, linked };
        await setMembers(group, subjects);
        return changed(unresolved, linked);
      });
    case 'deleteGroup':
      await S.transaction(async () => deleteGroup(await groupId(item.target)));
      return changed();
  }
}
