/** Page policy projections. All access decisions come from the kernel. */
import type { SpaceRole, User } from '../shared/contracts.js';
import type { PageIndexEntry } from './storage.js';
import { query } from './db/pool.js';
import * as K from './authz/kernel.js';
import { snapshot } from './authz/replay.js';
import { flag } from './authz/facts.js';
import * as authorization from './authorization/store.js';
import { requestFor } from './authorization/identity.js';
import * as session from './auth/session.js';
import * as users from './auth/store.js';
import { isAgentPath } from './agentPath.js';

export async function effectivePageRole(user: User, entry: PageIndexEntry, _spaceRole?: SpaceRole): Promise<SpaceRole | undefined> {
  return session.effectivePageRole(user, entry);
}

export async function readablePageIds(principal: string | User, space: string, _includeAgent: boolean): Promise<Set<string>> {
  const user = typeof principal === 'string' ? await users.findUserById(principal) : principal;

  return user ? session.readablePageIds(user, space) : new Set();
}

export async function hiddenPages(
  principal: string | User,
  space: string,
  _includeAgent: boolean,
): Promise<Array<{ id: string; path: string; kind: PageIndexEntry['kind'] }>> {
  const ids = await readablePageIds(principal, space, false);

  return (await query<{ id: string; path: string; kind: PageIndexEntry['kind'] }>('SELECT id,path,kind FROM pages_index WHERE space_slug=$1', [space])).filter(
    (n) => !ids.has(n.id),
  );
}

export async function restrictedPageIds(space: string): Promise<Set<string>> {
  const { state, ids, nodes } = await authorization.current(),
    facts = snapshot(state);

  return new Set(
    nodes
      .filter(
        (n) =>
          n.space === space &&
          n.type === 'page' &&
          (isAgentPath(n.path) || flag(facts, { $: 'Restricted' }, ids.find((i) => i.kind === 'node' && i.id === n.id)?.nat ?? authorization.UNKNOWN)),
      )
      .map((n) => n.id),
  );
}

export async function activeMemberIds(space: string): Promise<Set<string>> {
  const { state } = await authorization.current(),
    nat = await authorization.id('node', space),
    result = new Set<string>();

  for (const user of await users.listUsers()) if (K.check(state, await requestFor(user), { $: 'Read' }, nat)) result.add(user.id);

  return result;
}
