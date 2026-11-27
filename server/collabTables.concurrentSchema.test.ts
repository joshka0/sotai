import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import * as collab from "./collab.js";
import { getOutOfListLabels, isTableParseError, parseTableFile, serializeTableFile } from "../shared/tables/index.js";
import { fixtureDoc, seededYDoc, fork, sync, rowById, CLIENT_A, CLIENT_B } from './collabTables.fixture.js';

describe('spec §6.1 concurrency matrix', () => {
it('MATRIX: a column deleted while another client writes a cell in it — orphan never serialized, undo restores it', () => {
    const base = seededYDoc();
    const a = fork(base);
    const b = fork(base);

    // A's deletion is undoable, scoped to A's own origin (spec §6 rule 7).
    const undoA = new Y.UndoManager(collab.tableRoots(a).columns, { trackedOrigins: new Set([CLIENT_A]) });
    a.transact(() => collab.tableRoots(a).columns.delete(1, 1), CLIENT_A); // deletes `owner`
    b.transact(() => collab.tableRoots(b).rows.get(0).set('owner', 'written-after-delete'), CLIENT_B);

    sync(a, b);

    const merged = collab.tableDocFromYDoc(a);
    expect(merged.columns.map((c) => c.id)).toEqual(['week', 'goal', 'done', 'status']);
    // The orphaned key is NOT part of the structural doc and NOT in the file...
    expect(rowById(merged, 'r0000001').values.owner).toBeUndefined();
    expect(serializeTableFile(merged)).not.toContain('written-after-delete');
    // ...but it IS still in the CRDT, which is what makes undo restore it.
    expect(collab.tableRoots(a).rows.get(0).get('owner')).toBe('written-after-delete');

    undoA.undo();
    const restored = collab.tableDocFromYDoc(a);
    expect(restored.columns.map((c) => c.id)).toContain('owner');
    expect(rowById(restored, 'r0000001').values.owner).toBe('written-after-delete');
  });

it('MATRIX: a column deleted while a view sorts/filters/hides it — no dangling reference reaches the file', () => {
    const doc = fixtureDoc();
    doc.views[0] = {
      ...doc.views[0],
      columns: { hidden: ['owner'], order: ['week', 'owner', 'goal'], width: { owner: 200 } },
      sort: [{ column: 'owner', dir: 'asc' }],
      filter: { op: 'and', rules: [{ column: 'owner', operator: 'is', value: 'sk' }] },
    };
    const ydoc = seededYDoc(doc);
    ydoc.transact(() => collab.tableRoots(ydoc).columns.delete(1, 1), CLIENT_A);

    const view = collab.tableDocFromYDoc(ydoc).views[0];
    expect(view.columns.hidden).not.toContain('owner');
    expect(view.columns.order).not.toContain('owner');
    expect(view.columns.width).not.toHaveProperty('owner');
    expect(view.sort).toHaveLength(0);
    expect(view.filter.rules).toHaveLength(0);

    // And the serialized file re-parses cleanly, with no reference to a column that isn't there.
    const reparsed = parseTableFile(serializeTableFile(collab.tableDocFromYDoc(ydoc)));
    expect(isTableParseError(reparsed)).toBe(false);
  });

it('MATRIX: an option renamed while another client sets the old label — rename is one operation, the late cell is flagged out-of-list', () => {
    const base = seededYDoc();
    const a = fork(base);
    const b = fork(base);

    // A renames DONE -> SHIPPED and rewrites every referencing cell in ONE
    // transaction (spec §6.1: "the server rewrites the label in all cells
    // with one operation").
    a.transact(() => {
      const r = collab.tableRoots(a);
      const statusCol = r.columns.get(4);
      const opts = statusCol.get('options') as Y.Array<Y.Map<unknown>>;
      opts.get(1).set('value', 'SHIPPED');

      for (let i = 0; i < r.rows.length; i++) {
        if (r.rows.get(i).get('status') === 'DONE') r.rows.get(i).set('status', 'SHIPPED');
      }
    }, CLIENT_A);

    // B, concurrently and unaware, sets the OLD label on a different row.
    b.transact(() => collab.tableRoots(b).rows.get(0).set('status', 'DONE'), CLIENT_B);

    sync(a, b);

    const merged = collab.tableDocFromYDoc(a);
    const statusCol = merged.columns.find((c) => c.id === 'status')!;
    expect(statusCol.options?.map((o) => o.value)).toEqual(['TODO', 'SHIPPED']);
    expect(rowById(merged, 'r0000003').values.status).toBe('SHIPPED'); // renamed in the same operation
    expect(rowById(merged, 'r0000001').values.status).toBe('DONE'); // the late write keeps its label...
    // ...and is reported as "outside the list" rather than silently dropped, so the
    // next normalization pass can fix it (spec §2.4).
    expect(getOutOfListLabels(statusCol, 'DONE')).toEqual(['DONE']);
  });

it("MATRIX: a column's type changed concurrently with a cell edit — the late value is converted by the codec, the file stays valid", () => {
    const doc = fixtureDoc();
    doc.columns.push({ id: 'points', name: 'Points', type: 'text' });

    for (const r of doc.rows) r.values.points = '7';
    const base = seededYDoc(doc);
    const a = fork(base);
    const b = fork(base);

    // A converts text -> number, folding the re-derived row values into the
    // SAME transaction (never a schema change and a value change apart).
    a.transact(() => {
      const r = collab.tableRoots(a);
      r.columns.get(5).set('type', 'number');

      for (let i = 0; i < r.rows.length; i++) r.rows.get(i).set('points', 7);
    }, CLIENT_A);

    // B, still on the old type, writes free text into that column.
    b.transact(() => collab.tableRoots(b).rows.get(0).set('points', 'not a number'), CLIENT_B);

    sync(a, b);

    const merged = collab.tableDocFromYDoc(a);
    expect(merged.columns.find((c) => c.id === 'points')!.type).toBe('number');
    expect(collab.tableDocFromYDoc(b)).toEqual(merged); // both clients converge

    // Which of the two writes to r0000001.points wins is a CRDT tie-break on
    // clientID and is deliberately NOT asserted — Yjs picks, and either answer
    // is correct per spec §6.1. What IS asserted is the invariant the spec
    // actually promises: the late, unconvertible value is run through the new
    // type's codec, so it can never leave garbage in a number column or break
    // the file.
    const reparsed = parseTableFile(serializeTableFile(merged));
    expect(isTableParseError(reparsed)).toBe(false);

    if (!isTableParseError(reparsed)) {
      expect(rowById(reparsed, 'r0000002').values.points).toBe(7); // untouched rows converted cleanly
      expect(rowById(reparsed, 'r0000003').values.points).toBe(7);
      const contested = rowById(reparsed, 'r0000001').values.points;
      expect(contested === null || contested === 7).toBe(true); // a number or empty — never 'not a number'
      expect(serializeTableFile(merged)).not.toContain('not a number');
    }
  });

it('MATRIX: a view edited while another client edits rows — independent, both land', () => {
    const base = seededYDoc();
    const a = fork(base);
    const b = fork(base);

    a.transact(() => {
      collab.tableRoots(a).views.get(0).set('sort', [{ column: 'week', dir: 'desc' }]);
    }, CLIENT_A);
    b.transact(() => collab.tableRoots(b).rows.get(2).set('owner', 'changed'), CLIENT_B);

    sync(a, b);

    const merged = collab.tableDocFromYDoc(a);
    expect(merged.views[0].sort).toEqual([{ column: 'week', dir: 'desc' }]);
    expect(rowById(merged, 'r0000003').values.owner).toBe('changed');
  });

it('MATRIX: two clients editing the SAME view — last writer wins, both converge', () => {
    const base = seededYDoc();
    const a = fork(base);
    const b = fork(base);

    a.transact(() => collab.tableRoots(a).views.get(0).set('rowHeight', 'tall'), CLIENT_A);
    b.transact(() => collab.tableRoots(b).views.get(0).set('rowHeight', 'medium'), CLIENT_B);

    sync(a, b);

    const fromA = collab.tableDocFromYDoc(a).views[0].rowHeight;
    const fromB = collab.tableDocFromYDoc(b).views[0].rowHeight;
    expect(fromA).toBe(fromB);
    expect(['tall', 'medium']).toContain(fromA);
  });

it('spec §6 rule 7: an UndoManager scoped to one origin never undoes a collaborator\'s change', () => {
    const ydoc = seededYDoc();
    const roots = collab.tableRoots(ydoc);
    const undoA = new Y.UndoManager([roots.rows, roots.columns, roots.views], { trackedOrigins: new Set([CLIENT_A]) });

    ydoc.transact(() => roots.rows.get(0).set('owner', 'A-edit'), CLIENT_A);
    ydoc.transact(() => roots.rows.get(1).set('owner', 'B-edit'), CLIENT_B);

    undoA.undo();

    const doc = collab.tableDocFromYDoc(ydoc);
    expect(rowById(doc, 'r0000001').values.owner).toBe('sk'); // A's own edit rolled back
    expect(rowById(doc, 'r0000002').values.owner).toBe('B-edit'); // B's is untouched
  });
});
