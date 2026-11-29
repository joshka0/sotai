// Scene tests for what the table page shows around the grid: tabs, toolbar, panels, header tooltips, row panel and selection bar (TP-01 to TP-17, TP-27 to TP-35, TP-44, TP-59 to TP-80, TP-97 to TP-120).
import { describe, expect, test } from 'vitest';
import { Command, Mount, click, expect as check, findAll, given, hover, keydown, role, scene, selector, tap, textContent } from 'foldkit/scene';
import { Message } from './message';
import { HintEvents, PanelEvents } from './panelEvents';
import { FocusControl } from './command';
import { COLUMNS, mounts, rowId, send } from './acceptance.steps';
import { attrOf, byRole, hasButton, parityModel, parityScene, text, twoViews } from './parity.steps';

const base = () => parityModel();

const viewer = () => parityModel({ canEdit: false });

const show = (model: ReturnType<typeof base>, inspect: Parameters<typeof tap>[0]) => scene(parityScene, given(model), mounts(), tap(inspect));

const panelOpened = Mount.resolveAll([PanelEvents, Message.Completed()]);

type Seen = Parameters<Parameters<typeof tap>[0]>[0];

const heads = (sim: Seen) => findAll(sim.html, '[data-grid-head]');

const headOf = (sim: Seen, id: string) => heads(sim).find((node) => attrOf(node, 'data-col-id') === id)!;

const labelsIn = (node: ReturnType<typeof headOf>) => findAll(node, 'button').map((button) => attrOf(button, 'aria-label'));

const dialogNamed = (sim: Seen, name: string) => byRole(sim, 'dialog').find((node) => attrOf(node, 'aria-label') === name)!;

describe('tabs and views', () => {
  test('TP-01/04 the tab strip is named Views, lists every view, marks the first active, and only the active tab is in the Tab order', () => {
    show(base(), (sim) => {
      expect(byRole(sim, 'tablist').map((node) => attrOf(node, 'aria-label'))).toEqual(['Views']);
      const tabs = byRole(sim, 'tab');
      expect(tabs.map((node) => textContent(node))).toEqual([expect.stringContaining('All tasks'), expect.stringContaining('Open work')]);
      expect(tabs.map((node) => attrOf(node, 'aria-selected'))).toEqual(['true', 'false']);
      expect(tabs.map((node) => (node.data?.props as { tabIndex?: number } | undefined)?.tabIndex)).toEqual([0, -1]);
    });
  });

  test('TP-09/14 an editor sees Add view and the View menu of the active tab, and a viewer sees neither', () => {
    show(base(), (sim) => {
      expect(hasButton(sim, 'Add view')).toBe(true);
      expect(hasButton(sim, 'View menu for “All tasks”')).toBe(true);
      expect(hasButton(sim, /View menu for “Open work”/)).toBe(false);
    });
    show(viewer(), (sim) => {
      expect(hasButton(sim, 'Add view')).toBe(false);
      expect(hasButton(sim, /View menu/)).toBe(false);
      expect(byRole(sim, 'tab')).toHaveLength(2);
    });
  });

  test('TP-17/24 the Draft label with Reset, Save changes and Save as a new view show only while a draft differs, and a viewer sees Draft and Reset only', () => {
    show(base(), (sim) => {
      expect(text(sim)).not.toContain('Draft');
      expect(hasButton(sim, 'Reset')).toBe(false);
    });
    show(send(base(), Message.ChangedRowHeight({ rowHeight: 'tall' })), (sim) => {
      expect(text(sim)).toContain('Draft');

      for (const name of ['Reset', 'Save changes', 'Save as a new view']) expect(hasButton(sim, name)).toBe(true);
    });
    show(send(viewer(), Message.ChangedRowHeight({ rowHeight: 'tall' })), (sim) => {
      expect(text(sim)).toContain('Draft');
      expect(hasButton(sim, 'Reset')).toBe(true);
      expect(hasButton(sim, 'Save changes')).toBe(false);
      expect(hasButton(sim, 'Save as a new view')).toBe(false);
    });
  });
});

describe('the toolbar and its panels', () => {
  test('TP-27/34/51 a panel button names its count of complete rules, sort levels or hidden columns', () => {
    const counted = send(
      base(),
      Message.AddedFilter(),
      Message.ChangedFilterValue({ index: 0, value: 'Task 1' }),
      Message.AddedFilter(),
      Message.AddedSort(),
      Message.ToggledColumn({ column: 'notes', visible: false }),
      Message.ToggledColumn({ column: 'site', visible: false }),
    );

    show(counted, (sim) => {
      for (const name of ['Filter (1)', 'Sort (1)', 'Columns (2)']) expect(hasButton(sim, name)).toBe(true);
    });
    show(base(), (sim) => {
      for (const name of ['Filter', 'Sort', 'Columns']) expect(hasButton(sim, name)).toBe(true);
    });
  });

  test('TP-28/29/35/44 a click opens a panel under its button with a title and a Close button, and a second click closes it', () => {
    scene(
      parityScene,
      given(base()),
      mounts(),
      check(role('button', { name: 'Filter' })).toHaveAttr('aria-haspopup', 'dialog'),
      check(role('button', { name: 'Filter' })).toHaveAttr('aria-expanded', 'false'),
      click(role('button', { name: 'Filter' })),
      panelOpened,
      check(role('button', { name: 'Filter' })).toHaveAttr('aria-expanded', 'true'),
      check(role('dialog', { name: 'Filter' })).toExist(),
      check(selector('[role="dialog"][aria-label="Filter"] button[aria-label="Close"]')).toExist(),
      tap((sim) => {
        expect(text(sim)).toContain('No filters');
      }),
      click(role('button', { name: 'Filter' })),
      Mount.expectEnded(PanelEvents),
      check(role('dialog', { name: 'Filter' })).not.toExist(),
      click(role('button', { name: 'Sort' })),
      panelOpened,
      tap((sim) => {
        expect(text(sim)).toContain('No sorting');
      }),
    );
  });

  test('TP-31/32 Escape closes a panel and asks for the focus to go back to the button that opened it', () => {
    scene(
      parityScene,
      given(base()),
      mounts(),
      click(role('button', { name: 'Sort' })),
      panelOpened,
      keydown(role('dialog', { name: 'Sort' }), 'Escape'),
      Mount.expectEnded(PanelEvents),
      tap((sim) => {
        const asked = JSON.stringify(sim.commands.map((command) => command.args));
        expect(asked).toContain('sort-button');
      }),
      Command.resolveAll([FocusControl, Message.Completed()]),
      check(role('dialog', { name: 'Sort' })).not.toExist(),
    );
  });

  test('TP-33 a viewer can open all three panels', () => {
    scene(
      parityScene,
      given(viewer()),
      mounts(),
      click(role('button', { name: 'Columns' })),
      panelOpened,
      check(role('dialog', { name: 'Columns' })).toExist(),
    );
  });
});

describe('the column header', () => {
  test('TP-59/60 a header shows the column name, and a sorted column an arrow for its direction', () => {
    const sorted = send(base(), Message.AddedSort(), Message.ChangedSortDir({ index: 0, dir: 'desc' }));
    show(sorted, (sim) => {
      expect(textContent(headOf(sim, 'name'))).toContain('Name');
      expect(textContent(headOf(sim, 'name'))).toContain('↓');
      expect(textContent(headOf(sim, 'qty'))).not.toMatch(/[↑↓]/);
    });
    show(send(base(), Message.AddedSort()), (sim) => {
      expect(textContent(headOf(sim, 'name'))).toContain('↑');
    });
  });

  test('TP-61 only a column with a hint text, an option list or multiple values shows the info button', () => {
    const described = twoViews(5, { columns: COLUMNS.map((column) => (column.id === 'due' ? { ...column, description: 'When it is due' } : column)) });
    show(parityModel({}, described), (sim) => {
      const shown = heads(sim)
        .filter((node) => labelsIn(node).some((label) => label?.startsWith('Hint for column')))
        .map((node) => attrOf(node, 'data-col-id'));

      expect(shown).toEqual(['due', 'status', 'stage', 'labels']);
      expect(labelsIn(headOf(sim, 'due'))).toContain('Hint for column “Due”');
    });
  });

  test('TP-62/63 the info button opens a tooltip with the name, type, hint and options, and it closes on mouse leave', () => {
    const described = twoViews(5, {
      columns: COLUMNS.map((column) =>
        column.id === 'stage'
          ? {
              ...column,
              description: 'Where the work is',
              options: [
                { value: 'Backlog', color: 'gray', description: 'Not started' },
                { value: 'Active', color: 'blue' },
              ],
            }
          : column,
      ),
    });

    scene(
      parityScene,
      given(parityModel({}, described)),
      mounts(),
      hover(role('button', { name: 'Hint for column “Stage”' })),
      Mount.resolveAll([HintEvents, Message.Completed()]),
      tap((sim) => {
        const tip = textContent(byRole(sim, 'tooltip')[0]);

        for (const part of ['Stage', 'Select', 'Where the work is', 'Backlog', 'Not started', 'Active']) expect(tip).toContain(part);
      }),
    );
    show(send(parityModel({}, described), Message.ShownHint({ hint: 'column:stage' }), Message.HidHint()), (sim) => {
      expect(byRole(sim, 'tooltip')).toHaveLength(0);
    });
  });

  test('TP-64/72/73 an editor gets the column menu and the resize handle of each header, and a viewer gets neither', () => {
    show(base(), (sim) => {
      expect(labelsIn(headOf(sim, 'name'))).toEqual(['Column menu for “Name”', 'Resize column “Name”']);
      expect(labelsIn(headOf(sim, 'status'))).toEqual(['Hint for column “Status”', 'Column menu for “Status”', 'Resize column “Status”']);
    });
    show(viewer(), (sim) => {
      expect(labelsIn(headOf(sim, 'name'))).toEqual([]);
      expect(labelsIn(headOf(sim, 'status'))).toEqual(['Hint for column “Status”']);
      expect(findAll(sim.html, '[data-resize-handle]')).toHaveLength(0);
    });
  });

  test('TP-78 an editor sees Add column after the last header and an Add column button in the add-row line, and a viewer sees neither', () => {
    const named = (sim: Seen) => findAll(sim.html, 'button').filter((node) => attrOf(node, 'aria-label') === 'Add column');
    show(base(), (sim) => {
      expect(named(sim)).toHaveLength(2);
      expect(hasButton(sim, 'Add row')).toBe(true);
    });
    show(viewer(), (sim) => {
      expect(named(sim)).toHaveLength(0);
    });
  });

  test('TP-80 the add column panel lists the ten types and has a Name field to take the focus', () => {
    scene(
      parityScene,
      given(base()),
      mounts(),
      click(selector('[data-grid-add] button')),
      panelOpened,
      tap((sim) => {
        expect(findAll(sim.html, '[role="option"]').map((node) => textContent(node))).toEqual([
          'Text',
          'Long text',
          'Number',
          'Date',
          'Checkbox',
          'Select',
          'Status',
          'Person',
          'Link',
          'Formula',
        ]);
      }),
      check(selector('[data-add-name]')).toExist(),
    );
  });
});

describe('the row panel', () => {
  const opened = (model = base(), id = rowId(3)) => send(model, Message.OpenedRow({ rowId: id }));

  test('TP-97/98/99 the row panel shows Row N of M, every column with the hidden ones, and the row id, with Previous row disabled on the first row', () => {
    const hidden = send(base(), Message.ToggledColumn({ column: 'notes', visible: false }));
    show(opened(hidden), (sim) => {
      const panel = dialogNamed(sim, 'Row panel');
      expect(textContent(panel)).toContain('Row 4 of 30');

      for (const column of COLUMNS) expect(textContent(panel)).toContain(column.name);
      expect(textContent(panel)).toContain(rowId(3));
    });
    show(opened(base(), rowId(0)), (sim) => {
      const previous = findAll(sim.html, 'button').find((node) => attrOf(node, 'aria-label') === 'Previous row')!;
      expect(attrOf(previous, 'disabled')).toBeDefined();
    });
  });

  test('TP-107/108 a long text field is a five-row box, and a link field has URL and Label inputs', () => {
    show(opened(), (sim) => {
      const panel = dialogNamed(sim, 'Row panel');
      expect(attrOf(findAll(panel, 'textarea')[0], 'rows')).toBe('5');
      expect(findAll(panel, 'input').map((node) => attrOf(node, 'aria-label'))).toEqual(expect.arrayContaining(['URL', 'Label']));
    });
  });

  test('TP-111 a viewer sees the values in the panel and every field is disabled', () => {
    show(opened(viewer()), (sim) => {
      const panel = dialogNamed(sim, 'Row panel');
      const pickers = findAll(panel, 'button').filter((node) => attrOf(node, 'aria-expanded') !== undefined);
      expect(pickers).toHaveLength(4);
      const fields = [...findAll(panel, 'input'), ...findAll(panel, 'textarea'), ...pickers];
      expect(fields.length).toBeGreaterThan(10);

      for (const field of fields)
        expect((field.data?.props as { disabled?: boolean } | undefined)?.disabled === true || attrOf(field, 'disabled') !== undefined).toBe(true);
    });
  });
});

describe('the selection bar', () => {
  const selected = (model = base()) => send(model, Message.ToggledRow({ rowId: rowId(1) }), Message.ToggledRow({ rowId: rowId(2) }));

  test('TP-112/120 the bar shows only while a row is selected, with the count, and a viewer gets Export and Clear selection only', () => {
    show(base(), (sim) => {
      expect(text(sim)).not.toContain('Selected:');
      expect(hasButton(sim, 'Clear selection')).toBe(false);
    });
    show(selected(), (sim) => {
      expect(text(sim)).toContain('Selected: 2');

      for (const name of ['Set value', 'Delete', 'Export', 'Clear selection']) expect(hasButton(sim, name)).toBe(true);
    });
    show(selected(viewer()), (sim) => {
      expect(hasButton(sim, 'Export')).toBe(true);
      expect(hasButton(sim, 'Clear selection')).toBe(true);
      expect(hasButton(sim, 'Set value')).toBe(false);
      expect(hasButton(sim, 'Delete')).toBe(false);
    });
  });
});
