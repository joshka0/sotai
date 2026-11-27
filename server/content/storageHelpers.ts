/** Small storage helpers with no other home. */
import { query } from '../db/pool.js';

export function posixParent(p: string): string {
  const i = p.lastIndexOf('/');

  return i === -1 ? '' : p.slice(0, i);
}

export function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';
}

export async function countTrashChildren(space: string, dirPath: string | null, selfIncluded = true): Promise<number> {
  const rows = await query<{ path: string }>('SELECT path FROM pages_index WHERE space_slug = $1', [space]);
  const inSubtree = dirPath === null || dirPath === '' ? rows.length : rows.filter((r) => r.path.startsWith(`${dirPath}/`)).length;

  return selfIncluded ? Math.max(0, inSubtree - 1) : inSubtree;
}
