/**
 * One data step of the rename: stored page text moves to the current marker names.
 *
 * It does not change `rev`, `updated_at` or the history, because no person edited a page.
 * A Yjs snapshot changes only at the characters that differ, so an old client's state
 * merges into it with no duplicate text. All of it commits at once, with its record.
 *
 * Not run: the owner decided on 2026-11-18 not to rewrite stored data (docs/design/sotai-rename-FAILURE-LIST.md).
 * Remove this module with its tests when the formal checks that name it are rebound.
 */
import * as Y from 'yjs';
import { createRequire } from 'node:module';
import type { PoolClient } from 'pg';
import { withTransaction } from './db/pool.js';
import { rewriteLegacyCss, rewriteLegacyMarkers } from '../shared/legacyMarkers.pure.js';

const STEP = 'data:sotai-markers';

const BATCH = 200;

/** Separates this step from other advisory locks in the database. */
const LOCK_KEY = 7_407_712_345;

const TEXT_ROOTS = ['content', 'head', 'tail'];

const YCjs = createRequire(import.meta.url)('yjs') as typeof Y;

function engineFor(doc: Y.Doc): typeof Y {
  return doc instanceof YCjs.Doc ? YCjs : Y;
}

/** Applies the replacements as edits at the characters that differ. */
function editText(ytext: Y.Text, before: string, after: string): void {
  for (let i = before.length - 1; i >= 0; i -= 1) {
    if (before[i] === after[i]) continue;
    let start = i;

    while (start > 0 && before[start - 1] !== after[start - 1]) start -= 1;
    ytext.delete(start, i - start + 1);
    ytext.insert(start, after.slice(start, i + 1));
    i = start;
  }
}

/** The snapshot with its marker text rewritten, or null when nothing changes. */
function rewriteSnapshot(snapshot: Uint8Array): Uint8Array | null {
  const doc = new Y.Doc();

  try {
    const engine = engineFor(doc);
    engine.applyUpdate(doc, snapshot);
    let changed = false;
    doc.transact(() => {
      for (const name of TEXT_ROOTS) {
        const ytext = doc.getText(name);
        const before = ytext.toString();
        const after = rewriteLegacyMarkers(before);

        if (before === after) continue;
        editText(ytext, before, after);
        changed = true;
      }
    });

    return changed ? engine.encodeStateAsUpdate(doc) : null;
  } finally {
    doc.destroy();
  }
}

interface ContentRow {
  page_id: string;
  body: string;
  properties: string;
  ydoc: Buffer | null;
}

async function migrateContent(db: PoolClient): Promise<{ rows: number; changed: number }> {
  let rows = 0;
  let changed = 0;
  let after = '';

  for (;;) {
    const page = await db.query<ContentRow>(
      'SELECT page_id, body, properties, ydoc FROM page_content WHERE page_id > $1 ORDER BY page_id LIMIT $2',
      [after, BATCH],
    );

    if (page.rows.length === 0) return { rows, changed };

    for (const row of page.rows) {
      rows += 1;
      after = row.page_id;
      const body = rewriteLegacyMarkers(row.body);
      const properties = rewriteLegacyMarkers(row.properties);
      const ydoc = row.ydoc ? rewriteSnapshot(row.ydoc) : null;

      if (body === row.body && properties === row.properties && !ydoc) continue;
      changed += 1;
      await db.query(
        'UPDATE page_content SET body = $2, properties = $3, ydoc = COALESCE($4, ydoc) WHERE page_id = $1',
        [row.page_id, body, properties, ydoc ? Buffer.from(ydoc) : null],
      );
    }
  }
}

interface VersionRow {
  id: string;
  body: string;
  properties: string;
}

async function migrateVersions(db: PoolClient): Promise<{ rows: number; changed: number }> {
  let rows = 0;
  let changed = 0;
  let after = '0';

  for (;;) {
    const page = await db.query<VersionRow>(
      `SELECT id, body, properties FROM page_versions
       WHERE id > $1 AND (body LIKE '%folio%' OR properties LIKE '%folio%')
       ORDER BY id LIMIT $2`,
      [after, BATCH],
    );

    if (page.rows.length === 0) return { rows, changed };

    for (const row of page.rows) {
      rows += 1;
      after = row.id;
      const body = rewriteLegacyMarkers(row.body);
      const properties = rewriteLegacyMarkers(row.properties);

      if (body === row.body && properties === row.properties) continue;
      changed += 1;
      await db.query('UPDATE page_versions SET body = $2, properties = $3 WHERE id = $1', [row.id, body, properties]);
    }
  }
}

export async function migrateStoredMarkers(): Promise<{ rows: number; changed: number }> {
  return withTransaction(async (db) => {
    await db.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
    const done = await db.query('SELECT 1 FROM schema_migrations WHERE name = $1', [STEP]);

    if (done.rows.length > 0) return { rows: 0, changed: 0 };
    const content = await migrateContent(db);
    const versions = await migrateVersions(db);

    const appearance = await db.query<{ space_slug: string; name: string; content: string }>(
      `SELECT space_slug, name, content FROM space_settings
       WHERE name IN ('site.css', 'export.css', 'pdf-header.html', 'pdf-footer.html')
       ORDER BY space_slug, name FOR UPDATE`,
    );

    let appearanceChanged = 0;

    for (const row of appearance.rows) {
      const rewritten = row.name.endsWith('.css') ? rewriteLegacyCss(row.content) : rewriteLegacyMarkers(row.content);

      if (rewritten === row.content) continue;
      await db.query('UPDATE space_settings SET content = $3 WHERE space_slug = $1 AND name = $2', [row.space_slug, row.name, rewritten]);
      appearanceChanged += 1;
    }

    await db.query('INSERT INTO schema_migrations (name) VALUES ($1)', [STEP]);

    return { rows: content.rows + versions.rows + appearance.rows.length, changed: content.changed + versions.changed + appearanceChanged };
  });
}
