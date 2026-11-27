/**
 * Sync group writes, without a transport. A synced group's key is the Entra
 * object id it was created with; its display name lives in the id metadata.
 * The kernel decides every refusal (an unknown group or member is Invalid).
 * Callers: the SCIM routes (scimGroups.ts) and the Graph reconciler
 * (server/entraSync).
 */
import type * as T from '../authz/types.js';
import { flag } from '../authz/facts.js';
import { snapshot } from '../authz/replay.js';
import * as S from './store.js';

export async function renameGroup(key: string, group: number, name: string): Promise<void> {
  await S.apply({ $: 'Sync' }, { $: 'RenameGroup', group, name });
  await S.setMetadata('group', key, { displayName: name });
}

/**
 * Runs inside an authorization transaction. Returns the kernel id of the new group; set its members afterwards, so a member can name the group itself (the kernel refuses that as a cycle).
 *
 * An Entra id that was a synced group and was deleted comes back as a new group with a new kernel id (the kernel
 * never reuses a deleted group's id). The old binding moves to the kind `group-retired` (store.ts), so the old group keeps its history and nothing
 * of its space roles returns.
 */
export async function createGroup(key: string, name: string): Promise<number> {
  const old = await S.id('group', key);

  if (old !== S.UNKNOWN && flag(snapshot((await S.current()).state), { $: 'GroupDeleted' }, old)) await S.retireBinding(key);
  const nat = await S.allocate('group', key);
  await S.apply({ $: 'Sync' }, { $: 'CreateGroup', id: nat, synced: true });
  await S.setMetadata('group', key, { displayName: name });

  return nat;
}

export async function setMembers(group: number, members: T.Subject[]): Promise<void> {
  await S.apply({ $: 'Sync' }, { $: 'SetMembers', group, members });
}

export async function addMember(group: number, member: T.Subject): Promise<void> {
  await S.apply({ $: 'Sync' }, { $: 'AddMember', group, member });
}

export async function removeMember(group: number, member: T.Subject): Promise<void> {
  await S.apply({ $: 'Sync' }, { $: 'RemoveMember', group, member });
}

export async function deleteGroup(group: number): Promise<void> {
  await S.apply({ $: 'Sync' }, { $: 'DeleteGroup', group });
}
