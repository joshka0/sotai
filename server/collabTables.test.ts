import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import * as collab from "./collab.js";
import { serializeTableFile } from "../shared/tables/index.js";
import { fixtureDoc, seededYDoc, fork, sync, rowById, CLIENT_A, CLIENT_B, buildRowLike } from './collabTables.fixture.js';

describe('spec §6.1 concurrency matrix', () => {
it('MATRIX: different cells edited concurrently — both edits survive, order irrelevant', () => {
    const base = seededYDoc();
    const a = fork(base);
    const b = fork(base);

    a.transact(() => collab.tableRoots(a).rows.get(0).set('owner', 'alice'), CLIENT_A);
    b.transact(() => collab.tableRoots(b).rows.get(1).set('owner', 'bob'), CLIENT_B);

    sync(a, b);

    for (const doc of [collab.tableDocFromYDoc(a), collab.tableDocFromYDoc(b)]) {
      expect(rowById(doc, 'r0000001').values.owner).toBe('alice');
      expect(rowById(doc, 'r0000002').values.owner).toBe('bob');
    }
  });

it('MATRIX: the SAME scalar cell edited concurrently — one deterministic winner, both clients agree', () => {
    const base = seededYDoc();
    const a = fork(base);
    const b = fork(base);

    a.transact(() => collab.tableRoots(a).rows.get(0).set('status', 'DONE'), CLIENT_A);
    b.transact(() => collab.tableRoots(b).rows.get(0).set('status', 'TODO'), CLIENT_B);

    sync(a, b);

    const fromA = rowById(collab.tableDocFromYDoc(a), 'r0000001').values.status;
    const fromB = rowById(collab.tableDocFromYDoc(b), 'r0000001').values.status;
    // The point is convergence, not which one won: both clients see the SAME
    // single value (never a merged/duplicated one), which is what makes the
    // loser see a clean value swap rather than corruption.
    expect(fromA).toBe(fromB);
    expect(['DONE', 'TODO']).toContain(fromA);
  });

it('MATRIX: the SAME scalar cell, other scalar types (number/date/checkbox) — same single-winner outcome', () => {
    const doc = fixtureDoc();
    doc.columns.push({ id: 'points', name: 'Points', type: 'number' }, { id: 'due', name: 'Due', type: 'date' });

    for (const r of doc.rows) {
      r.values.points = 1;
      r.values.due = '2026-01-01';
    }

    const base = seededYDoc(doc);
    const a = fork(base);
    const b = fork(base);

    a.transact(() => {
      const m = collab.tableRoots(a).rows.get(0);
      m.set('points', 10);
      m.set('due', '2026-03-03');
      m.set('done', true);
    }, CLIENT_A);
    b.transact(() => {
      const m = collab.tableRoots(b).rows.get(0);
      m.set('points', 20);
      m.set('due', '2026-04-04');
      m.set('done', false);
    }, CLIENT_B);

    sync(a, b);

    const ra = rowById(collab.tableDocFromYDoc(a), 'r0000001').values;
    const rb = rowById(collab.tableDocFromYDoc(b), 'r0000001').values;
    expect(ra).toEqual(rb);
    expect([10, 20]).toContain(ra.points);
    expect(['2026-03-03', '2026-04-04']).toContain(ra.due);
    expect(typeof ra.done).toBe('boolean');
  });

it('MATRIX: the SAME longtext cell edited concurrently — character-level merge, no text lost', () => {
    const base = seededYDoc();
    const a = fork(base);
    const b = fork(base);

    // Both append to the same Y.Text, at different offsets — this is the case
    // a plain "last writer wins" value would silently destroy.
    a.transact(() => {
      const t = collab.tableRoots(a).rows.get(0).get('goal') as Y.Text;
      t.insert(0, 'URGENT: ');
    }, CLIENT_A);
    b.transact(() => {
      const t = collab.tableRoots(b).rows.get(0).get('goal') as Y.Text;
      t.insert(t.length, ' (by Friday)');
    }, CLIENT_B);

    sync(a, b);

    const merged = String(rowById(collab.tableDocFromYDoc(a), 'r0000001').values.goal);
    expect(merged).toBe('URGENT: Ship the thing (by Friday)');
    expect(String(rowById(collab.tableDocFromYDoc(b), 'r0000001').values.goal)).toBe(merged);
  });

it('MATRIX: two clients each add a row — both rows survive, ids distinct, order deterministic', () => {
    const base = seededYDoc();
    const a = fork(base);
    const b = fork(base);

    a.transact(() => collab.tableRoots(a).rows.push([buildRowLike('r000000a', 'from A')]), CLIENT_A);
    b.transact(() => collab.tableRoots(b).rows.push([buildRowLike('r000000b', 'from B')]), CLIENT_B);

    sync(a, b);

    const docA = collab.tableDocFromYDoc(a);
    const docB = collab.tableDocFromYDoc(b);
    expect(docA.rows).toHaveLength(5);
    expect(docA.rows.map((r) => r.id)).toEqual(docB.rows.map((r) => r.id)); // deterministic, identical on both
    expect(new Set(docA.rows.map((r) => r.id)).size).toBe(5); // no id collision, nothing merged together
    expect(rowById(docA, 'r000000a').values.owner).toBe('from A');
    expect(rowById(docA, 'r000000b').values.owner).toBe('from B');
  });

it('MATRIX: a row deleted while another client is mid-edit on it — stays deleted, the edit dissolves', () => {
    const base = seededYDoc();
    const a = fork(base);
    const b = fork(base);

    a.transact(() => collab.tableRoots(a).rows.delete(1, 1), CLIENT_A); // deletes r0000002
    b.transact(() => {
      const m = collab.tableRoots(b).rows.get(1);
      m.set('owner', 'edited-into-the-void');
      (m.get('goal') as Y.Text).insert(0, 'still typing ');
    }, CLIENT_B);

    sync(a, b);

    for (const doc of [collab.tableDocFromYDoc(a), collab.tableDocFromYDoc(b)]) {
      expect(doc.rows.map((r) => r.id)).toEqual(['r0000001', 'r0000003']);
      expect(JSON.stringify(doc)).not.toContain('edited-into-the-void');
    }

    // ...and the file written from this doc carries no trace of the orphan.
    expect(serializeTableFile(collab.tableDocFromYDoc(a))).not.toContain('edited-into-the-void');
  });
});
