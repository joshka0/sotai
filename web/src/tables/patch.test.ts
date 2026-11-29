import { describe, expect, it } from 'vitest';
import { applyPatch, applyPatches, makeEmptyRow, makeRowId } from './patch';
import { makeMockTableDoc } from './fixtures';

/**
 * Round 26 (DATA TABLES) — the patch rules the native table page and the collab binding share.
 */

describe('applyPatch', () => {
  it('preserves object identity of rows a patch does not touch', () => {
    // The grid needs a referentially stable array or it re-renders every
    // visible cell per keystroke (spec §12a, constraint 4).
    const doc = makeMockTableDoc();
    const untouched = doc.rows[1];

    const next = applyPatch(doc, {
      kind: 'rows:update',
      rows: [{ id: doc.rows[0]!.id, values: { task: 'changed' } }],
    });

    expect(next.rows[1]).toBe(untouched);
    expect(next.rows[0]).not.toBe(doc.rows[0]);
    expect(next.rows[0]?.values.task).toBe('changed');
  });

  it('merges a partial cell update instead of replacing the row', () => {
    const doc = makeMockTableDoc();
    const before = doc.rows[0]!;
    const next = applyPatch(doc, { kind: 'rows:update', rows: [{ id: before.id, values: { task: 'x' } }] });
    expect(next.rows[0]?.values.status).toBe(before.values.status);
  });

  it('inserts created rows at the requested index', () => {
    const doc = makeMockTableDoc();
    const fresh = makeEmptyRow(doc, 'zzz');
    const next = applyPatch(doc, { kind: 'rows:create', at: 0, rows: [fresh] });
    expect(next.rows[0]?.id).toBe('zzz');
    expect(next.rows).toHaveLength(doc.rows.length + 1);
  });

  it('drops a deleted column and its values', () => {
    const doc = makeMockTableDoc();
    const next = applyPatch(doc, { kind: 'columns:delete', id: 'status' });
    expect(next.columns.some((column) => column.id === 'status')).toBe(false);
    expect('status' in (next.rows[0]?.values ?? {})).toBe(false);
  });

  it('refuses to delete the last remaining view (spec §5)', () => {
    const doc = makeMockTableDoc();
    const single = { ...doc, views: [doc.views[0]!] };
    expect(applyPatch(single, { kind: 'views:delete', id: single.views[0]!.id }).views).toHaveLength(1);
  });

  it('moves a row without losing it', () => {
    const doc = makeMockTableDoc();
    const moved = doc.rows[0]!.id;
    const next = applyPatch(doc, { kind: 'rows:move', id: moved, to: 2 });
    expect(next.rows).toHaveLength(doc.rows.length);
    expect(next.rows[2]?.id).toBe(moved);
  });

  it('is a no-op for a move of an unknown row id', () => {
    const doc = makeMockTableDoc();
    expect(applyPatch(doc, { kind: 'rows:move', id: 'nope', to: 0 })).toBe(doc);
  });
});

describe('applyPatches', () => {
  it('folds a sequence in order', () => {
    const doc = makeMockTableDoc();

    const next = applyPatches(doc, [
      { kind: 'rows:delete', ids: [doc.rows[0]!.id] },
      { kind: 'rows:create', at: 0, rows: [makeEmptyRow(doc, 'new1')] },
    ]);

    expect(next.rows[0]?.id).toBe('new1');
    expect(next.rows).toHaveLength(doc.rows.length);
  });
});

describe('makeEmptyRow', () => {
  it('seeds a checkbox as false and everything else as null', () => {
    const doc = makeMockTableDoc();
    const fresh = makeEmptyRow(doc, 'x');
    expect(fresh.values.blocked).toBe(false);
    expect(fresh.values.task).toBeNull();
  });
});

describe('makeRowId', () => {
  it('produces 8 characters of the Crockford base32 alphabet (spec §2.5)', () => {
    expect(makeRowId()).toMatch(/^[0123456789abcdefghjkmnpqrstvwxyz]{8}$/);
  });

  it('is deterministic given a seeded source, so ids are testable', () => {
    const constant = () => 0;
    expect(makeRowId(constant)).toBe('00000000');
  });
});
