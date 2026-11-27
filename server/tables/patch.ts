import type { TableCellValue, TableColumn, TableDoc, TableRow, TableView } from "../../shared/contracts.js";


// ---------------------------------------------------------------------------
// The write-path patch contract — see the module doc comment above for why
// this exact shape and why it's what `collab.editTableDoc` is written
// against. Row/column/view ids are always minted HERE (service.ts), never
// inside collab.ts or storage.ts, so both write paths (collab-routed and
// direct-file) mint ids identically.
// ---------------------------------------------------------------------------

export type TableDocPatch =
  | { type: 'insertRows'; rows: TableRow[] }
  | { type: 'replaceRows'; rows: TableRow[] }
  | { type: 'updateRows'; rowIds: string[]; values: Record<string, TableCellValue> }
  | { type: 'deleteRows'; rowIds: string[] }
  | { type: 'addColumn'; column: TableColumn }
  | { type: 'updateColumn'; columnId: string; column: Partial<Omit<TableColumn, 'id'>>; rowValues?: Record<string, TableCellValue> }
  | { type: 'deleteColumn'; columnId: string }
  | { type: 'addView'; view: TableView }
  | { type: 'updateView'; viewId: string; view: Partial<Omit<TableView, 'id'>> }
  | { type: 'deleteView'; viewId: string }
  /**
   * Full structural replace of columns+views+rows — the one patch used only
   * by a YAML "replace" import (spec §10: export -> import round-trips
   * byte-for-byte), which is a deliberate whole-schema restore, not an
   * incremental edit. A live collab room applying this drops any OTHER
   * user's concurrent structural change made in the same instant — accepted
   * for this one drastic operation the same way a page restore-to-sha
   * already overwrites a live doc's content wholesale (routes.ts's restore
   * handler, editDocBody's non-live branch).
   */
  | {
      type: 'replaceAll';
      columns: TableColumn[];
      views: TableView[];
      rows: TableRow[];
      /**
       * Round 26 follow-up (restore-to-sha): the prose above/below the table.
       * OPTIONAL because a YAML import legitimately carries no prose and must
       * leave whatever the page already had alone — `undefined` means "don't
       * touch", not "clear". A restore, unlike an import, DOES pass both:
       * restoring a revision has to bring back its text too, or the page comes
       * back with today's prose wrapped around an old table.
       */
      head?: string;
      tail?: string;
    };


/** Pure application of one patch to a plain TableDoc — the direct (non-collab) write path's own interpreter. collab.ts's CRDT-aware application is a SEPARATE implementation over Y.Doc structures, not a caller of this function (see module doc comment). */
export function applyTablePatch(doc: TableDoc, patch: TableDocPatch): TableDoc {
  switch (patch.type) {
    case 'insertRows':
      return { ...doc, rows: [...doc.rows, ...patch.rows] };
    case 'replaceRows':
      return { ...doc, rows: patch.rows };
    case 'updateRows': {
      const ids = new Set(patch.rowIds);

      return { ...doc, rows: doc.rows.map((r) => (ids.has(r.id) ? { ...r, values: { ...r.values, ...patch.values } } : r)) };
    }

    case 'deleteRows': {
      const ids = new Set(patch.rowIds);

      return { ...doc, rows: doc.rows.filter((r) => !ids.has(r.id)) };
    }

    case 'addColumn':
      return { ...doc, columns: [...doc.columns, patch.column] };
    case 'updateColumn': {
      const columns = doc.columns.map((c) => (c.id === patch.columnId ? ({ ...c, ...patch.column, id: c.id } as TableColumn) : c));
      const rowValues = patch.rowValues;

      const rows = rowValues
        ? doc.rows.map((r) => (Object.prototype.hasOwnProperty.call(rowValues, r.id) ? { ...r, values: { ...r.values, [patch.columnId]: rowValues[r.id] } } : r))
        : doc.rows;

      return { ...doc, columns, rows };
    }

    case 'deleteColumn': {
      const columns = doc.columns.filter((c) => c.id !== patch.columnId);

      const rows = doc.rows.map((r) => {
        const values = { ...r.values };
        delete values[patch.columnId];

        return { ...r, values };
      });

      const views = doc.views.map((v) => ({
        ...v,
        columns: { ...v.columns, hidden: v.columns.hidden.filter((id) => id !== patch.columnId), order: v.columns.order.filter((id) => id !== patch.columnId) },
        sort: v.sort.filter((s) => s.column !== patch.columnId),
        filter: { ...v.filter, rules: v.filter.rules.filter((rule) => rule.column !== patch.columnId) },
      }));

      return { ...doc, columns, rows, views };
    }

    case 'addView':
      return { ...doc, views: [...doc.views, patch.view] };
    case 'updateView':
      return { ...doc, views: doc.views.map((v) => (v.id === patch.viewId ? ({ ...v, ...patch.view, id: v.id } as TableView) : v)) };
    case 'deleteView':
      return { ...doc, views: doc.views.filter((v) => v.id !== patch.viewId) };
    case 'replaceAll':
      return {
        ...doc,
        columns: patch.columns,
        views: patch.views,
        rows: patch.rows,
        // `?? doc.x` — see the patch type: absent means "leave the prose alone"
        // (YAML import), not "clear it".
        head: patch.head ?? doc.head,
        tail: patch.tail ?? doc.tail,
      };
    default:
      return doc;
  }
}

