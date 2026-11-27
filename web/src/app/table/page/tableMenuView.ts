import { Option } from 'effect';
import { type Html } from 'foldkit/html';
import { icon, type IconName } from './icons';
import { Message } from './message';
import { type Model } from './model';
import { MenuEvents } from './menuEvents';
import { type MenuItemId, actionable, menuEntries, menuRows } from './tableMenu';
import { type H, type Translate } from './viewTypes';

const ICON: Readonly<Record<MenuItemId, IconName>> = { copy: 'copy', cut: 'cut', paste: 'paste', insertBelow: 'plus', duplicate: 'copy', delete: 'trash', configure: 'pencil', hide: 'hide' };

/** The table menu: a menu named Table actions at the pointer, with the keys of a native menu. */
export const tableMenu = (h: H, model: Model, t: Translate): Html | null => {
  const menu = model.menu;

  if (!menu || !model.canEdit) return null;
  const entries = menuEntries(model, menu);
  const items = actionable(entries);
  const rows = menuRows(model, menu);
  const name = model.columns.find(column => column.id === menu.colId)?.name ?? '';
  const many = rows !== null && rows.to > rows.from;

  const label = (item: MenuItemId): string => {
    if (item === 'duplicate') return many ? t('contextMenu.duplicateRows', { from: (rows?.from ?? 0) + 1, to: (rows?.to ?? 0) + 1 }) : t('contextMenu.duplicateRow');

    if (item === 'delete') return many ? t('contextMenu.deleteRows', { from: (rows?.from ?? 0) + 1, to: (rows?.to ?? 0) + 1 }) : t('contextMenu.deleteRow');

    if (item === 'configure') return t('column.edit');

    if (item === 'hide') return t('contextMenu.hideColumn', { name });

    return t(`contextMenu.${item === 'insertBelow' ? 'insertRowBelow' : item}`);
  };

  return h.div([
    h.Key('table-menu'), h.Role('menu'), h.AriaLabel(t('contextMenu.aria')), h.Tabindex(-1), h.OnMount(MenuEvents()),
    h.Style({ position: 'fixed', left: `min(${menu.x}px, calc(100vw - 15rem))`, top: `min(${menu.y}px, calc(100vh - 17rem))` }),
    h.Class('z-[75] flex w-56 flex-col rounded-lg border border-border bg-surface p-1 text-sm shadow-lg outline-none'),
    h.OnKeyDownPreventDefault(key => {
      if (key.length === 1 && key !== ' ') {
        const at = items.findIndex(item => label(item).toLowerCase().startsWith(key.toLowerCase()));

        return at >= 0 ? Option.some(Message.PressedMenuKey({ key: `jump:${at}` })) : Option.none();
      }

      return ['Escape', 'ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(key) ? Option.some(Message.PressedMenuKey({ key })) : Option.none();
    }),
  ], entries.map((entry, index) => entry === 'separator'
    ? h.div([h.Key(`sep-${index}`), h.Role('separator'), h.Class('my-1 h-px bg-border')], [])
    : h.button([
      h.Key(entry), h.Type('button'), h.Role('menuitem'), h.Tabindex(-1), h.DataAttribute('active', items[menu.active] === entry ? 'true' : 'false'),
      h.Class(`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left ${entry === 'delete' ? 'text-danger' : ''} ${items[menu.active] === entry ? 'bg-surface-muted' : 'hover:bg-surface-muted'}`),
      h.OnClick(Message.PickedMenuItem({ item: entry })),
    ], [icon(h, ICON[entry], 13), h.span([h.Class('truncate')], [label(entry)])])));
};
