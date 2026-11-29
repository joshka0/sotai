/** An explicit rename preserves node ids and their accepted parent edges. */
import * as S from './store.js';

export async function recordRenamedPaths(space: string, moved: ReadonlyArray<{ id: string; newRelPath: string }>, oldDir?: string, newDir?: string): Promise<void> {
  for (const move of moved) {
    const node = await S.node(move.id);

    if (node && !node.deleted) await S.saveNode({ ...node, path: move.newRelPath });
  }

  if (oldDir === undefined || newDir === undefined) return;

  for (const node of (await S.current()).nodes) {
    if (!node.deleted && node.space === space && node.type === 'folder' && (node.path === oldDir || node.path.startsWith(oldDir + '/'))) {
      await S.saveNode({ ...node, path: newDir + node.path.slice(oldDir.length) });
    }
  }
}
