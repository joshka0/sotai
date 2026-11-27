// Scene tests for what cells and buttons show (TP-102, TP-152 to TP-154, TP-158 to TP-162, TP-186).
import { describe, expect, test } from 'vitest';
import { Mount, findAll, given, scene, tap, textContent } from 'foldkit/scene';
import { Message } from './message';
import { PanelEvents } from './panelEvents';
import { STAGE, STATUS, at, cells, draft, editing, makeRow, mounts, rowId, send, style } from './acceptance.steps';
import { attrOf, byRole, parityModel, parityScene, twoViews } from './parity.steps';
import { VIEW } from './acceptance.steps';

type Seen = Parameters<Parameters<typeof tap>[0]>[0];

const show = (model: ReturnType<typeof parityModel>, inspect: (sim: Seen) => void) => scene(parityScene, given(model), mounts(), tap(inspect));

const with_ = (rows: ReturnType<typeof makeRow>[], height: 'short' | 'medium' | 'tall' = 'short') => parityModel({}, twoViews(rows.length, { rows, views: [{ ...VIEW, rowHeight: height }] }));

const options = (sim: Seen) => findAll(sim.html, '[role="listbox"] li').map(node => textContent(node));

describe('what a cell shows', () => {
  test('TP-152 a typed value without an exact option shows Create "value" when creating is allowed, and Nothing found when it is not', () => {
    show(draft(editing(parityModel(), 1, STAGE), 'Review'), sim => { expect(options(sim)).toContain('Create “Review”'); });
    show(draft(editing(parityModel(), 1, STATUS), 'zzz'), sim => { expect(options(sim)).toEqual(['Nothing found']); });
    show(draft(editing(parityModel(), 1, STAGE), 'Active'), sim => { expect(options(sim).some(label => label.startsWith('Create'))).toBe(false); });
  });

  test('TP-153/154 a stored value that is not in the list is marked in the grid, and a multi-value cell shows one chip per value', () => {
    const model = with_([makeRow(0, { status: 'Legacy', labels: ['bug', 'feature'] })]);
    show(model, sim => {
      const status = cells(sim, 'status')[0];
      const mark = findAll(status, '[data-out-of-list]');
      expect(mark.map(node => attrOf(node, 'title'))).toEqual(['not in the list']);
      expect(findAll(cells(sim, 'labels')[0], 'span span').map(node => textContent(node))).toEqual(['bug', 'feature']);
      expect(findAll(cells(sim, 'labels')[0], '[data-out-of-list]')).toHaveLength(0);
    });
  });

  test('TP-158 a long text cell shows at most 1, 2 or 3 lines by row height, keeps its line breaks as text, and never shows a break symbol', () => {
    const rows = [makeRow(0, { notes: 'first line\nsecond line\nthird line' })];

    for (const [height, lines] of [['short', '1'], ['medium', '2'], ['tall', '3']] as const) {
      show(with_(rows, height), sim => {
        const cell = cells(sim, 'notes')[0];
        expect(style(findAll(cell, 'span')[0], '-webkit-line-clamp')).toBe(lines);
        expect(textContent(cell)).toContain('first line\nsecond line');
        expect(textContent(cell)).not.toMatch(/<br|↵|¶/);
      });
    }
  });

  test('TP-159 an empty long text cell shows the Edit… hint only while it is the active cell', () => {
    const empty = with_([makeRow(0), makeRow(1)]);
    show(empty, sim => { expect(textContent(cells(sim, 'notes')[0])).toBe(''); });
    show(at(empty, 0, 9), sim => { expect(textContent(cells(sim, 'notes')[0])).toBe('Edit…'); expect(textContent(cells(sim, 'notes')[1])).toBe(''); });
  });

  test('TP-161/162 numbers align right, search matches are highlighted in text-like cells, and a checkbox shows its state in a tooltip', () => {
    const model = send(with_([makeRow(0, { done: true }), makeRow(1)]), Message.ChangedSearch({ search: 'task' }));
    show(model, sim => {
      expect(String(findAll(cells(sim, 'qty')[0], 'span')[0].data?.class && JSON.stringify(findAll(cells(sim, 'qty')[0], 'span')[0].data?.class))).toContain('text-right');
      expect(findAll(cells(sim, 'name')[0], 'mark').map(node => textContent(node))).toEqual(['Task']);
      const titles = cells(sim, 'done').map(cell => attrOf(findAll(cell, 'input')[0], 'title'));
      expect(titles).toEqual(['Checked', 'Unchecked']);
    });
  });

  test('TP-102 the expand button shows on every row, whatever the column set', () => {
    const narrow = send(parityModel(), Message.HidAllColumns());

    for (const model of [parityModel(), narrow]) show(model, sim => {
      const expand = findAll(sim.html, '[data-row-expand]');
      expect(expand.length).toBe(findAll(sim.html, '[role="row"]').length - 1);
      expect(new Set(expand.map(node => attrOf(node, 'data-row-id'))).size).toBe(expand.length);
    });
  });
});

describe('icon-only buttons', () => {
  test('TP-186 every button that shows only an icon has an accessible name', () => {
    const rich = send(parityModel(), Message.OpenedRow({ rowId: rowId(2) }), Message.ToggledRow({ rowId: rowId(1) }), Message.AddedFilter(), Message.AddedSort());
    const named = (sim: Seen) => findAll(sim.html, 'button').filter(node => textContent(node).trim() === '').map(node => attrOf(node, 'aria-label') ?? '');
    show(rich, sim => {
      const names = named(sim);
      expect(names.length).toBeGreaterThan(10);
      expect(names.filter(name => name === '')).toEqual([]);
      expect(names).toEqual(expect.arrayContaining(['Previous row', 'Next row', 'Close', 'Clear selection', 'Expand in the row panel', 'Copy a link to this row']));
    });
    scene(parityScene, given(send(rich, Message.ToggledPanel({ panel: 'sort' }))), mounts(), Mount.resolveAll([PanelEvents, Message.Completed()]),
      tap(sim => { const names = named(sim); expect(names.filter(name => name === '')).toEqual([]); expect(names).toEqual(expect.arrayContaining(['Move up', 'Move down', 'Remove', 'Close'])); }));
    scene(parityScene, given(send(rich, Message.ToggledPanel({ panel: 'filter' }))), mounts(), Mount.resolveAll([PanelEvents, Message.Completed()]),
      tap(sim => { const names = named(sim); expect(names.filter(name => name === '')).toEqual([]); expect(names).toContain('Remove rule'); expect(byRole(sim, 'dialog').length).toBeGreaterThan(0); }));
  });
});
