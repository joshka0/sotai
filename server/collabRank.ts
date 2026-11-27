import type { User } from '../shared/contracts.js';
import * as session from './auth/session.js';
import * as authorization from './authorization/store.js';
import { recheck } from './authz/kernel.js';
import { snapshot } from './authz/replay.js';
import { field } from './authz/facts.js';
import type * as T from './authz/types.js';
import { isAgentPath } from './agentPath.js';
import type { PageIndexEntry } from './storage.js';

/**
 * The kernel rank of `request` on a page's live room. `.agent/**` is for administrators of the space: anyone else
 * gets rank 0 (the answer for a page that is not there), unless the request's share link names that very page. A
 * link on a parent page does not carry the pages under `.agent` (the same rule as export/shareScope.ts).
 */
export async function liveRank(user: User | null, entry: PageIndexEntry, request: T.Request, resource: number): Promise<number> {
  const { state } = await authorization.current();

  if (isAgentPath(entry.relPath) && !(user && (await session.canAdministerSpace(user, entry.space)))) {
    const target = request.link.$ === 'Some' ? field(snapshot(state), { $: 'LinkTarget' }, request.link.value) : undefined;

    if (!target || target.$ === 'None' || (await authorization.external('node', target.value)) !== entry.id) return 0;
  }

  return recheck(state, request, resource);
}
