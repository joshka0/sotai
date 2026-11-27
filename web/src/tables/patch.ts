import type { TableCellValue, TableDoc, TableRow } from '@shared/contracts';
import { defaultCellValue } from '@shared/tables/values';
import type { TablePatch } from './types';

/**
 * Round 26 (DATA TABLES) — TablePatch → new TableDoc, and the empty row.
 *
 * A plain module with no React and no rendering, so its rules are unit-testable directly (patch.test.ts).
 */

/**
 * Applies a patch to a TableDoc, returning a new doc.
 *
 * WAVE 1 ONLY. In wave 3 the patch goes to COLLAB-TABLES'
 * `editTableDoc(id, patch)` and the doc comes back from the Y.Doc mirror
 * instead — this reducer is the local stand-in that lets the UI be driven
 * and tested with no server. The patch SHAPE is the contract; this
 * particular reducer is not.
 *
 * Structural sharing is deliberate: rows the patch doesn't touch keep their
 * object identity, because the grid needs a referentially stable array to
 * avoid re-rendering every visible cell on each keystroke (spec §12a,
 * constraint 4).
 */
export function applyPatch(doc: TableDoc, patch: TablePatch): TableDoc {
  switch (patch.kind) {
    case 'rows:create': {
      const rows = [...doc.rows];
      rows.splice(patch.at, 0, ...patch.rows);

      return { ...doc, rows };
    }

    case 'rows:update': {
      const updates = new Map(patch.rows.map((row) => [row.id, row.values]));

      return {
        ...doc,
        rows: doc.rows.map((row) => {
          const delta = updates.get(row.id);

          // Identity preserved for untouched rows — see the docblock.
          return delta ? { ...row, values: { ...row.values, ...delta } } : row;
        }),
      };
    }

    case 'rows:delete': {
      const doomed = new Set(patch.ids);

      return { ...doc, rows: doc.rows.filter((row) => !doomed.has(row.id)) };
    }

    case 'rows:move': {
      const from = doc.rows.findIndex((row) => row.id === patch.id);

      if (from === -1) return doc;
      const rows = [...doc.rows];
      const [moved] = rows.splice(from, 1);

      if (moved) rows.splice(patch.to, 0, moved);

      return { ...doc, rows };
    }

    case 'columns:create': {
      const columns = [...doc.columns];
      columns.splice(patch.at, 0, patch.column);

      return { ...doc, columns };
    }

    case 'columns:update':
      return {
        ...doc,
        columns: doc.columns.map((column) =>
          column.id === patch.id ? { ...column, ...patch.patch } : column,
        ),
      };
    case 'columns:delete': {
      return {
        ...doc,
        columns: doc.columns.filter((column) => column.id !== patch.id),
        // Cell values for a deleted column are dropped here because this
        // reducer serialises immediately. Note the CRDT behaves DIFFERENTLY
        // and deliberately so (spec §6.1): there the orphaned keys survive
        // in the row's Y.Map and are discarded only at serialisation, which
        // is what makes undoing a column deletion restore its data. Wave 3
        // gets that behaviour for free by not using this reducer.
        rows: doc.rows.map((row) => {
          if (!(patch.id in row.values)) return row;
          const values = { ...row.values };
          delete values[patch.id];

          return { ...row, values };
        }),
      };
    }

    case 'views:create':
      return { ...doc, views: [...doc.views, patch.view] };
    case 'views:update':
      return {
        ...doc,
        views: doc.views.map((view) => (view.id === patch.id ? { ...view, ...patch.patch } : view)),
      };
    case 'views:delete':
      // Spec §5: "The last view cannot be deleted" — enforced here as well as
      // in the UI, so a stray patch can't leave a table with no view at all.
      if (doc.views.length <= 1) return doc;

      return { ...doc, views: doc.views.filter((view) => view.id !== patch.id) };
    default:
      return doc;
  }
}

export function applyPatches(doc: TableDoc, patches: TablePatch[]): TableDoc {
  return patches.reduce(applyPatch, doc);
}

/** A blank row carrying every column's `default` (spec §2.3). */
export function makeEmptyRow(doc: TableDoc, id: string): TableRow {
  const values: TableRow['values'] = {};

  for (const column of doc.columns) values[column.id] = defaultCellValue(column);

  return { id, values };
}

/**
 * Row id in the file's own alphabet: 8 chars of Crockford base32 (spec §2.5).
 * The server assigns real ULID tails; this is the client-side placeholder
 * for optimistic insertion, and collides at a rate that does not matter for
 * a 20 000-row hard limit.
 */
const CROCKFORD = '0123456789abcdefghjkmnpqrstvwxyz';

export function makeRowId(random: () => number = Math.random): string {
  let id = '';

  for (let index = 0; index < 8; index += 1) {
    id += CROCKFORD[Math.floor(random() * CROCKFORD.length)];
  }

  return id;
}
