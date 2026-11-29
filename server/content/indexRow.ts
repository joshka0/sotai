/**
 * The `pages_index` row of a page that a copy creates (ADR 0025 R1): identity,
 * the authoritative fields and a placeholder title, in the transaction that
 * creates its content row. The index writer derives every other column after
 * the commit.
 */
import type { PageKind } from '../../shared/contracts.js';
import type { Db } from '../db/pool.js';
import { conflict } from '../errors.js';

export interface IdentityRow {
  id: string;
  space: string;
  path: string;
  kind: PageKind;
  title: string;
  isIndex: boolean;
  /** Order and icon of a base, PDF or Office page: they live only in the index row. */
  order?: number;
  icon?: string;
  /** A PDF or Office page's file time. */
  fileMtime?: Date;
}

export async function insertIdentityRow(db: Db, row: IdentityRow): Promise<void> {
  const owns = row.kind === 'base' || row.kind === 'pdf' || row.kind === 'office' || row.kind === 'artifact';

  const written = await db.query(
    `INSERT INTO pages_index (id, space_slug, path, kind, title, is_index, sort_order, icon, file_mtime)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING RETURNING id`,
    [row.id, row.space, row.path, row.kind, row.title, row.isIndex, owns ? (row.order ?? null) : null, owns ? (row.icon ?? null) : null, row.fileMtime ?? null],
  );

  if (!written.rows.length) throw conflict('page id belongs to another page');
}
