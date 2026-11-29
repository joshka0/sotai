// Update-level tests for the cell editors: option editor, link panel and number cell (TP-149 to TP-153, TP-155, TP-160, TP-184).
import { describe, expect, test } from 'vitest';
import { Message } from './message';
import { LABELS, QTY, SITE, STAGE, STATUS, draft, editing, gridFocused, inEditor, makeRow, optionWrites, patches, run, send, writes } from './acceptance.steps';
import { matchingOptions } from './editing';
import { parityModel, twoViews } from './parity.steps';

const base = () => parityModel();

const rowsWritten = (step: ReturnType<typeof run>) => patches(step).flat().flatMap(patch => patch.kind === 'rows:update' ? patch.rows : []);

describe('the option editor', () => {
  test('TP-149 the options filter by the typed text, ignoring case and diacritics', () => {
    const columns = twoViews().columns.map(column => column.id === 'stage' ? { ...column, options: [{ value: 'Їжак', color: 'gray' as const }, { value: 'Ведмідь', color: 'blue' as const }] } : column);
    const model = parityModel({}, twoViews(5, { columns }));
    expect(matchingOptions(draft(editing(model, 1, STAGE), 'іжак'))).toEqual(['Їжак']);
    expect(matchingOptions(draft(editing(model, 1, STAGE), 'ВЕД'))).toEqual(['Ведмідь']);
    expect(matchingOptions(draft(editing(model, 1, STAGE), 'zzz'))).toEqual([]);
  });

  test('TP-150 a pick of the value the cell holds clears it, and a multi-value pick toggles and keeps the editor open', () => {
    const cleared = run(editing(base(), 3, STATUS), Message.PickedOption({ value: 'Todo' }));
    expect(rowsWritten(cleared)).toEqual([{ id: 'r00003', values: { status: null } }]);
    expect(cleared.model.edit).toBeNull();
    const rows = [makeRow(0, { labels: ['bug'] }), makeRow(1)];
    const multi = editing(parityModel({}, twoViews(2, { rows })), 0, LABELS);
    const toggled = run(multi, Message.PickedOption({ value: 'feature' }));
    expect(rowsWritten(toggled)).toEqual([{ id: 'r00000', values: { labels: ['bug', 'feature'] } }]);
    expect(toggled.model.edit).not.toBeNull();
    const removed = run(toggled.model, Message.PickedOption({ value: 'bug' }));
    expect(rowsWritten(removed)).toEqual([{ id: 'r00000', values: { labels: ['feature'] } }]);
  });

  test('TP-151 Enter picks the first match, or creates the typed value when creating is allowed and no option has that name', () => {
    expect(rowsWritten(run(draft(editing(base(), 3, STATUS), 'don'), inEditor('Enter')))).toEqual([{ id: 'r00003', values: { status: 'Done' } }]);
    const named = run(draft(editing(base(), 3, STAGE), 'active'), inEditor('Enter'));
    expect(optionWrites(named)).toHaveLength(0);
    expect(rowsWritten(named)).toEqual([{ id: 'r00003', values: { stage: 'Active' } }]);
    const created = run(draft(editing(base(), 3, STAGE), 'Review'), inEditor('Enter'));
    expect(optionWrites(created)).toEqual([expect.objectContaining({ values: ['Review'] })]);
    expect(rowsWritten(created)).toEqual([{ id: 'r00003', values: { stage: 'Review' } }]);
    expect(writes(run(draft(editing(base(), 3, STATUS), 'Nonsense'), inEditor('Enter')))).toBe(0);
  });

  test('TP-153 a stored value that is not in the list shows first, and Add to the list puts it in the column', () => {
    const rows = [makeRow(0, { status: 'Legacy' })];
    const model = parityModel({}, twoViews(1, { rows }));
    const open = editing(model, 0, STATUS);
    expect(matchingOptions(open)[0]).toBe('Legacy');
    expect(matchingOptions(open)).toHaveLength(4);
    const added = run(open, Message.AddedEditorOption({ value: 'Legacy' }));
    expect(optionWrites(added)).toEqual([expect.objectContaining({ values: ['Legacy'] })]);
  });

  test('TP-184 when the option editor closes, the focus returns to the grid', () => {
    expect(gridFocused(run(editing(base(), 3, STATUS), Message.PickedOption({ value: 'Done' })))).toBe(true);
    expect(gridFocused(run(draft(editing(base(), 3, STATUS), 'x'), inEditor('Escape')))).toBe(true);
  });
});

describe('the link panel', () => {
  test('TP-155 each key press writes [label](url), the plain URL, or null', () => {
    const open = editing(base(), 2, SITE);
    const url = run(open, Message.ChangedLinkField({ field: 'url', text: 'https://example.com' }));
    expect(rowsWritten(url)).toEqual([{ id: 'r00002', values: { site: 'https://example.com' } }]);
    const label = run(url.model, Message.ChangedLinkField({ field: 'label', text: 'Spec' }));
    expect(rowsWritten(label)).toEqual([{ id: 'r00002', values: { site: '[Spec](https://example.com)' } }]);
    const emptied = send(label.model, Message.ChangedLinkField({ field: 'label', text: '' }));
    expect(rowsWritten(run(label.model, Message.ChangedLinkField({ field: 'label', text: '' })))).toEqual([{ id: 'r00002', values: { site: 'https://example.com' } }]);
    expect(rowsWritten(run(emptied, Message.ChangedLinkField({ field: 'url', text: '' })))).toEqual([{ id: 'r00002', values: { site: null } }]);
  });
});

describe('the number cell', () => {
  test('TP-160 an emptied cell and a lone minus write null, and text that is not a number writes nothing', () => {
    expect(rowsWritten(run(draft(editing(base(), 3, QTY), ''), inEditor('Enter')))).toEqual([{ id: 'r00003', values: { qty: null } }]);
    expect(rowsWritten(run(draft(editing(base(), 3, QTY), '-'), inEditor('Enter')))).toEqual([{ id: 'r00003', values: { qty: null } }]);
    expect(rowsWritten(run(draft(editing(base(), 3, QTY), '2,5'), inEditor('Enter')))).toEqual([{ id: 'r00003', values: { qty: 2.5 } }]);
    expect(writes(run(draft(editing(base(), 3, QTY), 'abc'), inEditor('Enter')))).toBe(0);
  });
});
