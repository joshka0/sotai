// Scene tests for the table menu, the phone sheet, the drag overlay and the language switch (TP-75, TP-140 to TP-146, TP-191, TP-197, TP-198), with their Mounts resolved.
import { beforeAll, describe, expect, test } from 'vitest';
import i18next from 'i18next';
import { Command, Mount, Subscription, click, expect as check, findAll, given, keydown, role, scene, selector, tap, textContent } from 'foldkit/scene';
import { Message } from './message';
import { MenuEvents } from './menuEvents';
import { PanelEvents } from './panelEvents';
import { ResizeEvents } from './headerEvents';
import { ApplyPatches, FocusControl, FocusGrid, WriteClipboard } from './command';
import { at, key, mounts, rowId, send } from './acceptance.steps';
import { attrOf, byRole, hasButton, parityModel, parityScene, text } from './parity.steps';
import { UI_LANGUAGES } from '../../../i18n/languages';
import { loadLanguage } from '../../../i18n/load';

const base = () => parityModel();

type Seen = Parameters<Parameters<typeof tap>[0]>[0];

const menuOf = (target: 'cell' | 'gutter' | 'head' | 'add', model = base(), rowIdValue = rowId(4), colId = 'qty') =>
  send(model, Message.OpenedTableMenu({ x: 20, y: 20, target, rowId: target === 'head' || target === 'add' ? null : rowIdValue, colId: target === 'gutter' || target === 'add' ? null : colId }));

const withMenu = (model: ReturnType<typeof base>, inspect: (sim: Seen) => void) => scene(parityScene, given(model), mounts(), Mount.resolveAll([MenuEvents, Message.Completed()]), tap(inspect));

const entries = (sim: Seen) => (byRole(sim, 'menu')[0].children ?? []).filter((node): node is Seen['html'] => typeof node !== 'string').map(node => attrOf(node, 'role') === 'separator' ? '---' : textContent(node));

describe('the table menu', () => {
  test('TP-140/143 a body cell offers the row items, then one separator and Hide column with its name', () => {
    withMenu(menuOf('cell'), sim => {
      expect(attrOf(byRole(sim, 'menu')[0], 'aria-label')).toBe('Table actions');
      expect(entries(sim)).toEqual(['Copy', 'Cut', 'Paste', 'Insert row below', 'Duplicate row', 'Delete row', '---', 'Hide column “Quantity”']);
    });
  });

  test('TP-141 with several rows selected the labels carry the row numbers, and only Delete has the danger style', () => {
    const block = send(at(base(), 2, 0), key('ArrowDown', { shift: true }), key('ArrowDown', { shift: true }));
    withMenu(menuOf('cell', block, rowId(3), 'name'), sim => {
      expect(entries(sim)).toEqual(expect.arrayContaining(['Duplicate rows 3–5', 'Delete rows 3–5']));
      const danger = findAll(byRole(sim, 'menu')[0], '[role="menuitem"]').filter(node => (node.data?.class as Record<string, boolean> | undefined)?.['text-danger'] === true || String(attrOf(node, 'class')).includes('text-danger'));
      expect(danger.map(node => textContent(node))).toEqual(['Delete rows 3–5']);
    });
  });

  test('TP-143 a header offers Configure and Hide column after one separator, and a gutter or the add cell shows row items and no column entries', () => {
    withMenu(menuOf('head'), sim => { expect(entries(sim)).toEqual(['Copy', 'Cut', 'Paste', '---', 'Configure', 'Hide column “Quantity”']); });
    withMenu(menuOf('gutter'), sim => { expect(entries(sim)).toEqual(['Copy', 'Cut', 'Paste', 'Insert row below', 'Duplicate row', 'Delete row']); });
    withMenu(menuOf('add'), sim => { expect(entries(sim)).not.toContain('Configure'); expect(entries(sim).some(label => label.startsWith('Hide'))).toBe(false); });
  });

  test('TP-145/50 a viewer gets no menu, and a table with a sort gets no row insert, duplicate or delete', () => {
    scene(parityScene, given(menuOf('cell', parityModel({ canEdit: false }))), mounts(), check(role('menu', { name: 'Table actions' })).not.toExist());
    withMenu(menuOf('cell', send(base(), Message.AddedSort())), sim => { expect(entries(sim)).toEqual(['Copy', 'Cut', 'Paste', '---', 'Hide column “Quantity”']); });
  });

  test('TP-146 a letter key marks the item that starts with it, and Escape closes the menu', () => {
    scene(parityScene, given(menuOf('cell')), mounts(), Mount.resolveAll([MenuEvents, Message.Completed()]),
      keydown(role('menu', { name: 'Table actions' }), 'd'),
      tap(sim => {
        const marked = findAll(byRole(sim, 'menu')[0], '[role="menuitem"]').filter(node => attrOf(node, 'data-active') === 'true').map(node => textContent(node));
        expect(marked).toEqual(['Duplicate row']);
      }),
      keydown(role('menu', { name: 'Table actions' }), 'Escape'), Mount.expectEnded(MenuEvents),
      Command.resolveAll([FocusGrid, Message.Completed()]), check(role('menu', { name: 'Table actions' })).not.toExist());
  });

  test('TP-147 a click on an item runs it once and closes the menu', () => {
    scene(parityScene, given(menuOf('cell')), mounts(), Mount.resolveAll([MenuEvents, Message.Completed()]),
      click(role('menuitem', { name: 'Cut' })), Mount.expectEnded(MenuEvents),
      tap(sim => { expect(sim.commands.map(command => command.name)).toHaveLength(3); }),
      Command.resolveAll([FocusGrid, Message.Completed()], [WriteClipboard, Message.Completed()], [ApplyPatches, Message.Completed()]),
      check(role('menu', { name: 'Table actions' })).not.toExist());
  });
});

describe('the phone sheet', () => {
  const phone = () => send(base(), Message.ChangedPhone({ phone: true }));

  test('TP-190/191 on a phone a toolbar panel is a sheet, a press on the dimmed area closes it', () => {
    scene(parityScene, given(phone()), mounts(), click(role('button', { name: 'Filter' })),
      tap(sim => { expect(findAll(sim.html, '[data-sheet-backdrop]')).toHaveLength(1); expect(byRole(sim, 'dialog').map(node => attrOf(node, 'aria-label'))).toContain('Filter'); }),
      Command.resolveAll([FocusControl, Message.Completed()]),
      click(selector('[data-sheet-backdrop]')), Command.resolveAll([FocusControl, Message.Completed()]), check(role('dialog', { name: 'Filter' })).not.toExist());
  });

  test('TP-189 the layout follows the Message the host sends when the window crosses 768 px', () => {
    scene(parityScene, given(base()), mounts(), click(role('button', { name: 'Filter' })), Mount.resolveAll([PanelEvents, Message.Completed()]),
      tap(sim => { expect(findAll(sim.html, '[data-sheet-backdrop]')).toHaveLength(0); }),
      Subscription.emit(Message.ChangedPhone({ phone: true })), Mount.expectEnded(PanelEvents),
      tap(sim => { expect(findAll(sim.html, '[data-sheet-backdrop]')).toHaveLength(1); }));
  });
});

describe('the drag overlay', () => {
  test('TP-75 the drag mount lives while a column edge is dragged and ends with the drag', () => {
    scene(parityScene, given(send(base(), Message.StartedResize({ colId: 'name', x: 100 }))), mounts(), Mount.resolveAll([ResizeEvents, Message.Completed()]),
      Subscription.emit(Message.EndedResize()), Mount.expectEnded(ResizeEvents));
  });
});

describe('the language', () => {
  beforeAll(() => Promise.all(UI_LANGUAGES.map(loadLanguage)));

  // Russian: none of its toolbar words is spelled as in English ("Filter" and "Export" are also German).
  const ru = (name: string, values?: Record<string, unknown>) => String(i18next.getFixedT('ru', 'tables')(name, values));
  const switchTo = () => Message.ChangedLocale({ locale: 'ru', newView: ru('view.newName'), newColumn: ru('column.newName'), newSheet: ru('sheets.newSheet'), columnWord: ru('paste.columnWord') });

  test('TP-197 a language change translates the toolbar, the tabs and the counts at once, with no English left in them', () => {
    const selected = send(base(), Message.ToggledRow({ rowId: rowId(1) }), Message.AddedFilter(), Message.ChangedFilterValue({ index: 0, value: 'Task' }));
    scene(parityScene, given(selected), mounts(),
      tap(sim => { expect(hasButton(sim, 'Filter (1)')).toBe(true); expect(text(sim)).toContain('Selected: 1'); }),
      Subscription.emit(switchTo()),
      tap(sim => {
        expect(hasButton(sim, `${ru('toolbar.filter')} (1)`)).toBe(true);
        expect(hasButton(sim, 'Filter (1)')).toBe(false);
        expect(text(sim)).toContain(ru('selection.count', { n: 1 }));
        expect(text(sim)).not.toContain('Selected:');

        for (const name of ['Add view', 'Export', 'Clear selection', 'Delete']) expect(hasButton(sim, name)).toBe(false);
        expect(byRole(sim, 'tablist').map(node => attrOf(node, 'aria-label'))).toEqual([ru('view.tabs')]);
      }));
  });

  test('TP-198 the names and numbers fill their places in every language', () => {
    for (const name of ['row.counter', 'selection.count', 'toolbar.rowCount', 'paste.summary']) {
      for (const language of UI_LANGUAGES) {
        const filled = String(i18next.getFixedT(language, 'tables')(name, { index: 4, total: 30, n: 2, shown: 7, rows: 3, columns: 2 }));
        expect(filled, `${name} in ${language}`).not.toMatch(/\{\{|\}\}/);
        expect(filled).toMatch(/\d/);
      }
    }

    for (const language of UI_LANGUAGES) {
      const t = i18next.getFixedT(language, 'tables');

      for (const name of ['column.menu', 'column.hint', 'column.resize', 'column.deleteConfirm', 'view.menu', 'view.deleteConfirm', 'contextMenu.hideColumn']) expect(String(t(name, { name: 'Квартал' }))).toContain('Квартал');
      expect(String(t('contextMenu.duplicateRows', { from: 3, to: 5 }))).toMatch(/3.*5/);
    }
  });
});
