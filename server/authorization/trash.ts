/** Retain historical readers and source policy before the kernel deletes it. */
import type { TrashAuthority } from '../storage.js';
import * as users from '../auth/store.js';
import * as K from '../authz/kernel.js';
import * as S from './store.js';
import { requestFor } from './identity.js';
import { recordPolicy } from './restoredPolicy.js';

export async function trashAuthority(id: string): Promise<TrashAuthority> {
  const { state, nodes, ids } = await S.current(),
    nat = await S.id('node', id);

  const subtree = new Set([id]);

  for (let size = -1; size !== subtree.size;) {
    size = subtree.size;

    for (const node of nodes) if (!node.deleted && node.parent && subtree.has(node.parent)) subtree.add(node.id);
  }

  const descendants = await Promise.all([...subtree].map((node) => S.id('node', node)));

  const readers: string[] = [],
    managers: string[] = [];

  for (const user of await users.listUsers()) {
    const request = await requestFor(user);

    if (descendants.every((node) => K.check(state, request, { $: 'Read' }, node))) readers.push(user.id);

    if (K.check(state, request, { $: 'Manage' }, nat)) managers.push(user.id);
  }

  return {
    readers,
    managers,
    policy: recordPolicy(
      state,
      nodes.filter((n) => !n.deleted && subtree.has(n.id)),
      ids,
    ),
  };
}
