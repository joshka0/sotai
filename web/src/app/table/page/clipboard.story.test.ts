// Update-level tests for delete, copy and paste (GR-44 to GR-52), through the Messages the grid sends.
import { describe, expect, test } from 'vitest';
import { Message } from './message';
import { DONE, NAME, NOTES, QTY, SITE, VIEW, at, clipboard, created, key, makeDoc, makeRow, patches, readyModel, rowId, run, writes } from './acceptance.steps';

const base = () => readyModel(makeDoc(30));

const updates = (step: ReturnType<typeof run>) => patches(step).flat().flatMap(patch => patch.kind === 'rows:update' ? patch.rows : []);

const selectRange = (model: ReturnType<typeof base>, from: [number, number], to: [number, number]) => {
  let next = at(model, ...from);

  for (let n = from[0]; n < to[0]; n += 1) next = run(next, key('ArrowDown', { shift: true })).model;

  for (let n = from[1]; n < to[1]; n += 1) next = run(next, key('ArrowRight', { shift: true })).model;

  return next;
};

const copied = (model: ReturnType<typeof base>) => clipboard(run(model, Message.CopyRequested()))[0];

describe('delete', () => {
  test.each(['Delete', 'Backspace'])('GR-44 %s clears the range in one patch: false for a checkbox, null for the rest', name => {
    const model = selectRange(readyModel(makeDoc(30, { rows: [makeRow(0, { done: true }), makeRow(1, { done: true }), ...makeDoc(30).rows.slice(2)] })), [0, NAME], [1, DONE]);
    const step = run(model, key(name));
    expect(patches(step)).toHaveLength(1);
    expect(updates(step)).toEqual([
      { id: rowId(0), values: { name: null, qty: null, due: null, done: false } },
      { id: rowId(1), values: { name: null, qty: null, due: null, done: false } },
    ]);
  });

  test('GR-44 and GR-52 Delete on one active cell clears just that cell, and on cells that are already empty sends nothing', () => {
    expect(updates(run(at(base(), 4, QTY), key('Delete')))).toEqual([{ id: rowId(4), values: { qty: null } }]);
    expect(writes(run(at(base(), 4, NOTES), key('Delete')))).toBe(0);
    expect(writes(run(at(base(), 4, DONE), key('Delete')))).toBe(0);
  });
});

describe('copy', () => {
  test('GR-45 a range is written as tab-separated lines through the cell text format', () => {
    const model = selectRange(readyModel(makeDoc(30, { rows: [makeRow(0, { done: true, owner: 'mira', labels: ['bug', 'feature'] }), ...makeDoc(30).rows.slice(1)] })), [0, 0], [1, 3]);
    expect(copied(model)).toBe('Task 0\t0\t2026-11-02\t[x]\nTask 1\t1\t2026-11-02\t[ ]');
    const people = selectRange(readyModel(makeDoc(30, { rows: [makeRow(0, { done: true, owner: 'mira', labels: ['bug', 'feature'] }), ...makeDoc(30).rows.slice(1)] })), [0, 6], [0, 7]);
    expect(copied(people)).toBe('bug, feature\t@mira');
  });

  const awkward = 'He said "hi"\tthen\nleft';
  test('GR-45 a value with a tab, a newline and quotes survives a copy and a paste back', () => {
    const doc = makeDoc(30, { rows: [makeRow(0, { name: awkward, notes: 'first\nsecond' }), ...makeDoc(30).rows.slice(1)] });
    const text = copied(selectRange(readyModel(doc), [0, NAME], [0, NAME]));
    expect(text).toBe('"He said ""hi""\tthen\nleft"');
    const pasted = run(at(readyModel(doc), 7, NAME), Message.Pasted({ text }));
    expect(updates(pasted)).toEqual([{ id: rowId(7), values: { name: awkward } }]);
    const longtext = copied(selectRange(readyModel(doc), [0, NOTES], [0, NOTES]));
    expect(updates(run(at(readyModel(doc), 7, NOTES), Message.Pasted({ text: longtext })))).toEqual([{ id: rowId(7), values: { notes: 'first\nsecond' } }]);
    const both = copied(selectRange(readyModel(doc), [0, NAME], [1, NAME]));
    expect(updates(run(at(readyModel(doc), 7, NAME), Message.Pasted({ text: both })))).toEqual([
      { id: rowId(7), values: { name: awkward } }, { id: rowId(8), values: { name: 'Task 1' } },
    ]);
  });

  test('GR-46 a copy of a range past the rendered window includes the rows out of view', () => {
    const model = run(at(base(), 0, NAME), key('a', { mod: true })).model;
    const lines = copied(model).split('\n');
    expect(lines).toHaveLength(30);
    expect(lines[29].split('\t')[0]).toBe('Task 29');
    const tall = readyModel(makeDoc(10_000));
    const text = copied(run(at(tall, 0, NAME), key('a', { mod: true })).model);
    expect(text.split('\n')).toHaveLength(10_000);
    expect(text.split('\n')[9_999].split('\t')[0]).toBe('Task 9999');
  });

  test('GR-59 a viewer can still copy', () => {
    const viewer = readyModel(makeDoc(30), { canEdit: false });
    expect(copied(selectRange(viewer, [0, 0], [1, 1]))).toBe('Task 0\t0\nTask 1\t1');
  });
});

describe('paste', () => {
  test('GR-47 a pasted block writes through the column parsers from the active cell, in one patch', () => {
    const step = run(at(base(), 2, NAME), Message.Pasted({ text: 'Alpha\t5\t2026-12-24\nBeta\t3,5\t2027-01-01' }));
    expect(patches(step)).toHaveLength(1);
    expect(updates(step)).toEqual([
      { id: rowId(2), values: { name: 'Alpha', qty: 5, due: '2026-12-24' } },
      { id: rowId(3), values: { name: 'Beta', qty: 3.5, due: '2027-01-01' } },
    ]);
  });

  test('GR-48 a paste past the last row creates the extra rows in the same order, after the last row', () => {
    const step = run(at(base(), 28, NAME), Message.Pasted({ text: 'Alpha\nBeta\nGamma\nDelta' }));
    expect(updates(step)).toEqual([{ id: rowId(28), values: { name: 'Alpha' } }, { id: rowId(29), values: { name: 'Beta' } }]);
    expect(created(step)).toHaveLength(1);
    expect(created(step)[0].at).toBe(30);
    expect((created(step)[0].rows as ReadonlyArray<{ name: string }>).map(row => row.name)).toEqual(['Gamma', 'Delta']);
  });

  test('GR-48 with an active sort a paste past the last row creates no rows', () => {
    const sorted = readyModel(makeDoc(30, { views: [{ ...VIEW, sort: [{ column: 'qty', dir: 'asc' }] }] }));
    const step = run(at(sorted, 28, NAME), Message.Pasted({ text: 'Alpha\nBeta\nGamma\nDelta' }));
    expect(created(step)).toHaveLength(0);
    expect(updates(step)).toHaveLength(2);
  });

  test('GR-49 a paste past the last column drops the extra values', () => {
    const step = run(at(base(), 2, SITE), Message.Pasted({ text: 'https://example.com/a\tA note\tEXTRA\tMORE' }));
    expect(updates(step)).toEqual([{ id: rowId(2), values: { site: 'https://example.com/a', notes: 'A note' } }]);
  });

  test('GR-50 and GR-58 a viewer pastes nothing', () => {
    const viewer = readyModel(makeDoc(30), { canEdit: false });
    expect(writes(run(at(viewer, 2, NAME), Message.Pasted({ text: 'Alpha\nBeta' })))).toBe(0);
  });

  test.each(['abc', '12 apples', '#N/A'])('GR-51 the text "%s" pasted into a number cell never becomes a string in that cell', text => {
    const step = run(at(base(), 2, QTY), Message.Pasted({ text }));

    for (const row of updates(step)) expect(typeof row.values.qty === 'string').toBe(false);
  });

  test('GR-52 a paste of the values already there sends no patch', () => {
    expect(writes(run(at(base(), 2, NAME), Message.Pasted({ text: 'Task 2\t2' })))).toBe(0);
  });

  test('GR-52 a block with one changed cell sends only that cell', () => {
    expect(updates(run(at(base(), 2, NAME), Message.Pasted({ text: 'Task 2\t99' })))).toEqual([{ id: rowId(2), values: { qty: 99 } }]);
  });

  test('GR-47 a paste into a checkbox column reads the checkbox text', () => {
    const step = run(at(base(), 2, DONE), Message.Pasted({ text: '[x]\n[ ]' }));
    expect(updates(step)).toEqual([{ id: rowId(2), values: { done: true } }]);
  });
});
