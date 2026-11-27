/**
 * Creates new text pages from their text in the caller's authorization
 * transaction: the identity row of `pages_index` with a placeholder title, and
 * the content row with its first version. The index writer derives the rest
 * after the commit (ADR 0025 R1); the space's generation moves on (R3).
 */
import * as path from 'node:path';
import { badRequest } from '../errors.js';
import { noteSpaceChange, transactionDb } from '../authorization/store.js';
import * as content from './pageContent.js';
import { pageFileKind } from './pageKind.js';
import { pagePathOccupied } from './pagePath.js';
import { titleFallback } from './pageTitle.js';

export interface TextPageSeed {
  id: string;
  relPath: string;
  text: string;
  /** The client's own Yjs state for an offline create. */
  ydoc?: Uint8Array;
  /** The title the creator gave: the placeholder until the index derives it from the text (default: the file name). */
  title?: string;
}

/** Creates the index and content rows of new text pages. */
export async function indexNewTextPages(space: string, seeds: readonly TextPageSeed[]): Promise<void> {
  const db = transactionDb();

  for (const seed of seeds) {
    const kind = pageFileKind(seed.relPath);

    if (!kind || kind === 'pdf' || kind === 'office') throw badRequest('unsupported text page');
    const name = path.posix.basename(seed.relPath);

    const isIndex = kind === 'doc' && (name === 'index.md' || (name === 'README.md' &&
      !(await pagePathOccupied(space, path.posix.join(path.posix.dirname(seed.relPath), 'index.md')))));

    await db.query(`INSERT INTO pages_index (id,space_slug,path,kind,title,is_index,file_size)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [seed.id, space, seed.relPath, kind, seed.title ?? titleFallback(seed.relPath, kind), isIndex, Buffer.byteLength(seed.text)]);
    await content.createContentRow(db, seed.id, space, seed.relPath, seed.text, seed.ydoc);
  }

  if (seeds.length > 0) noteSpaceChange(space);
}
