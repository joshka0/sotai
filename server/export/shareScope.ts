/** Share contents use the kernel request for this token at the current time. */
import * as shares from '../shares.js';
import type { ResolvedShare } from '../shares.js';
import * as storage from '../storage.js';
import type { PageIndexEntry } from '../storage.js';
import * as K from '../authz/kernel.js';
import * as S from '../authorization/store.js';
import { requestFor } from '../authorization/identity.js';
import { isAgentPath } from '../agentPath.js';
import { collectForExport, type CollectedSubtree } from './collect.js';

export interface ShareScope {
  share: ResolvedShare;
  /** The page the token names. */
  root: PageIndexEntry;
  /** Root alone, or root + its unrestricted subtree when the token carries includeChildren. */
  collected: CollectedSubtree;
}

/**
 * undefined for an unknown OR revoked token (the existing non-distinguishing
 * treatment — a revoked link must break instantly and look exactly like one
 * that never existed) and for a token whose page has since been deleted.
 */
export async function resolveShareScope(token: string): Promise<ShareScope | undefined> {
  const share = await shares.resolveShareToken(token);

  if (!share) return undefined;
  const root = await storage.getEntry(share.pageId);

  if (!root || root.kind === 'artifact') return undefined;
  // The state that resolveShareToken refreshed for this anonymous request.
  const {state,nodes}=await S.current(), request=await requestFor(null,token);
  const answer=K.lookup(state,request,{$:'Read'},{$:'PageType'},{$:'None'});

  if(answer.$!=='Results')return undefined;
  const visible=new Set(await Promise.all(answer.resources.map(n=>S.external('node',n))));
  const entries=await storage.listEntries(root.space);
  // Matched by id, as a page role is (auth/session.ts): a move between the index read and this state is no reason to refuse.
  // `.agent/**` never rides along with a shared parent page: only a link to that very page opens it.
  const allowed=new Set(entries.filter(e=>e.kind !== 'artifact'&&visible.has(e.id)&&nodes.some(n=>!n.deleted&&n.id===e.id&&(e.id===root.id||!isAgentPath(n.path)))).map(e=>e.id));

  if(!allowed.has(root.id))return undefined;

  return { share, root, collected: await collectForExport(root, true, undefined, allowed) };
}

/** True when `pageId` is the token's own page, or — with includeChildren — an unrestricted descendant of it per the index (see the module doc). */
export async function shareGrantsPage(token: string, pageId: string): Promise<boolean> {
  const scope = await resolveShareScope(token);

  return scope ? scope.collected.ids.has(pageId) : false;
}
