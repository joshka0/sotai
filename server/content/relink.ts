import type { PageMeta } from '../../shared/contracts.js';
import * as storage from '../storage.js';
import * as links from '../links.js';
import { callerWriteScope } from './pageContent.js';
import { dirOf as wikiDirOf } from '../wikilinks.js';
import { HttpError } from '../errors.js';
import { editDocBodyWith } from '../collab.js';

async function editLinkedDoc(id: string, transform: (body: string) => string): Promise<void> {
  try {
    // Inside a move's or rename's authorization transaction, or after a slug rename committed (renamePageSlug).
    await editDocBodyWith(callerWriteScope(), id, transform);
  } catch (error) {
    if (error instanceof HttpError && error.status === 404 && !(await storage.getEntry(id))) return;
    throw error;
  }
}

export async function rewriteLinksAfterMove(moved: storage.SlugRenameMove[]): Promise<void> {
  const rewritesBySource = new Map<string, Array<{ oldRelPath: string; newRelPath: string }>>();

  for (const m of moved) {
    for (const backlink of m.backlinks) {
      const list = rewritesBySource.get(backlink.id) ?? [];
      list.push({ oldRelPath: m.oldRelPath, newRelPath: m.newRelPath });
      rewritesBySource.set(backlink.id, list);
    }
  }

  // Docs that merely MENTION a moved name but have no recorded backlink (index lag): every move is a candidate for them; rewriteRelativeLinks is a no-op where nothing resolves.
  const space = moved.length > 0 ? (await storage.getEntry(moved[0].id))?.space : undefined;
  // A wikilink is resolved against the whole space, before and after the change.
  const wiki = space ? await links.loadWikiMoveContext(space, new Map(moved.map((m) => [m.oldRelPath, m.newRelPath] as const))) : undefined;

  if (space) {
    const allTargets = moved.map((m) => ({ oldRelPath: m.oldRelPath, newRelPath: m.newRelPath }));

    for (const sourceId of await links.findDocsMentioning(space, moved.map((m) => m.oldRelPath))) {
      if (!rewritesBySource.has(sourceId)) rewritesBySource.set(sourceId, allTargets);
    }
  }

  for (const [sourceId, targets] of rewritesBySource) {
    const srcEntry = await storage.getEntry(sourceId);

    if (!srcEntry || srcEntry.kind !== 'doc') continue;
    const sourceWiki = wiki ? { ...wiki, sourceOldDir: wikiDirOf(wiki.oldPathOf(srcEntry.relPath)) } : undefined;

    const rewritten = (currentBody: string): string => {
      let out = currentBody;

      for (const t of targets) out = links.rewriteRelativeLinks(out, srcEntry.dirPath, t.oldRelPath, t.newRelPath, sourceWiki);

      return out;
    };

    // N1: do not flush here. This runs inside the rename's authorization
    // transaction, which holds the row lock; an independent save may already be
    // waiting for that lock, and awaiting it here would deadlock. The row write
    // is already in this transaction; the live room receives it after COMMIT.
    await editLinkedDoc(sourceId, rewritten);
  }
  // The move bumped the space's generation: every link that resolved against it is resolved again (ADR 0025 R3).
}

export async function rebaseMovedLinks({meta,moved,movedDirs,assetLinkSources}: Omit<storage.PageMoveResult,'meta'> & {meta:Pick<PageMeta,'space'>}): Promise<void> {
  if (moved.length===0 && movedDirs.length===0) return;

  const movedFiles = new Map(moved.map((m) => [m.oldRelPath, m.newRelPath] as const));
  const movedDirMap = new Map(movedDirs.map((d) => [d.from, d.to] as const));
  // Wikilinks resolve against the whole space, before and after the move.
  const wiki = await links.loadWikiMoveContext(meta.space, movedFiles, movedDirMap);
  // Directory a moved doc's body was written against (its OLD one); unmoved sources keep their current dir.
  const oldDirOfMoved = new Map(moved.map((m) => [m.id, m.oldRelPath.includes('/') ? m.oldRelPath.slice(0, m.oldRelPath.lastIndexOf('/')) : ''] as const));
  const sourceIds = new Set<string>([...oldDirOfMoved.keys(), ...assetLinkSources, ...moved.flatMap((m) => m.backlinks.map((b) => b.id))]);

  // Belt and braces: docs that merely mention a moved name even if the links table lags behind (rebase is a no-op where nothing resolves).
  for (const id of await links.findDocsMentioning(meta.space, moved.map((m) => m.oldRelPath), movedDirs.map((d) => d.from))) sourceIds.add(id);

  for (const sourceId of sourceIds) {
    const srcEntry = await storage.getEntry(sourceId);

    if (!srcEntry || srcEntry.kind !== 'doc') continue;
    // F8: the rebase is derived from the locked committed body (and the live
    // room), never from a read made before the lock. N1: no flush inside the
    // move's transaction.
    const oldDir = oldDirOfMoved.get(sourceId) ?? srcEntry.dirPath;
    await editLinkedDoc(sourceId, (currentBody) => {
      let body = currentBody;

      if (oldDir === srcEntry.dirPath) {
        for (const target of moved) {
          const parent = (rel: string) => rel.slice(0,rel.lastIndexOf('/')+1);

          if (parent(target.oldRelPath) === parent(target.newRelPath)) body = links.rewriteRelativeLinks(body,oldDir,target.oldRelPath,target.newRelPath,wiki);
        }
      }

      return links.rebaseRelativeLinks(body, oldDir, srcEntry.dirPath, movedFiles, movedDirMap, wiki);
    });
  }
}
