/**
 * Where a Markdown import may go (operator decision 2026-10-28): the space
 * root or a live folder in which the actor may create pages. A page is never
 * a destination. A hidden folder and an absent one give the same answer. The
 * check is the kernel's own CreatePage decision, run without applying it.
 */
import type { ImportDestination } from '../../shared/contracts.js';
import * as kernel from '../authz/kernel.js';
import type * as T from '../authz/types.js';
import * as store from '../authorization/store.js';

const RESERVED_SEGMENT = /^(?:\.|_templates$)/i;

/** Hidden, template and configuration folders: never a destination, whatever the actor may do there. */
export function reservedDestination(path: string): boolean {
  const decoded = (segment: string) => { try { return decodeURIComponent(segment); } catch { return segment; } };

  return path.split('/').some((segment) => RESERVED_SEGMENT.test(segment) || RESERVED_SEGMENT.test(decoded(segment)));
}

async function canCreatePagesIn(actor: T.Actor, node: store.Node): Promise<boolean> {
  return kernel.apply((await store.current()).state, actor, { $: 'CreatePage', parent: await store.id('node', node.id) }, Date.now()).$ !== 'Rejected';
}

/** The space root (`targetPath` '') or the folder at `targetPath`, when `actor` may create pages in it. */
export async function destinationNode(actor: T.Actor, space: string, targetPath: string): Promise<store.Node | undefined> {
  if (targetPath && reservedDestination(targetPath)) return undefined;
  const { nodes } = await store.current();

  const node = targetPath
    ? nodes.find((n) => !n.deleted && n.space === space && n.type === 'folder' && n.path === targetPath)
    : nodes.find((n) => !n.deleted && n.type === 'space' && n.id === space);

  return node && (await canCreatePagesIn(actor, node)) ? node : undefined;
}

/** Every destination of `space` for `actor`: the root first, then folders by path. */
export async function importDestinations(actor: T.Actor, space: string): Promise<ImportDestination[]> {
  const { nodes } = await store.current();
  const out: ImportDestination[] = [];
  const root = nodes.find((n) => !n.deleted && n.type === 'space' && n.id === space);

  if (root && (await canCreatePagesIn(actor, root))) out.push({ path: '', name: root.name });
  const folders = nodes.filter((n) => !n.deleted && n.space === space && n.type === 'folder' && !reservedDestination(n.path)).sort((a, b) => (a.path < b.path ? -1 : 1));

  for (const folder of folders) if (await canCreatePagesIn(actor, folder)) out.push({ path: folder.path, name: folder.name });

  return out;
}
