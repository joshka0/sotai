import { type Html } from 'foldkit/html';
import { buttonClass } from '../../fk/kit/button';
import { icon, type IconName } from './icons';
import { Message } from './message';
import { type Popup } from './model';
import { SidebarPopup } from './popupMount';
import { type H } from './viewTypes';
import { msgMark } from './agentMarks';

export type MenuEntry =
  | Readonly<{ key: string; label: string; icon: IconName; destructive?: boolean; disabled?: boolean }>
  | Readonly<{ heading: string }>
  | 'separator';

const ITEM = 'kit-menu-item button button--ghost h-auto min-h-0 w-full justify-start gap-2 rounded-md px-2.5 py-1.5 text-left text-sm font-normal';

/**
 * The layer of every sidebar popup. The panel moves to a portal root before the app, so on a phone it must sit above the
 * drawer (`z-50`): at the same layer the drawer comes later in the tree and paints over it.
 */
export const POPUP_LAYER = 'z-[60]';

const PANEL = `dropdown__popover kit-menu absolute ${POPUP_LAYER} flex w-max min-w-[190px] max-w-[min(22rem,calc(100vw-1rem))] flex-col p-1 outline-none`;

/** The trigger of a menu or panel: a ghost icon button that says which popup it opens and whether it is open. */
export const trigger = (h: H, config: { id: string; label: string; open: boolean; popup: Popup; icon: IconName; kind?: 'menu' | 'dialog'; className?: string }): Html =>
  h.button([
    h.Id(config.id), h.Type('button'), h.AriaLabel(config.label), h.Title(config.label), h.AriaHasPopup(config.kind ?? 'menu'), h.AriaExpanded(config.open),
    h.OnClick(config.open ? Message.ClosedPopup({ restoreFocus: false }) : Message.OpenedPopup({ popup: config.popup })),
    msgMark(h, config.open ? Message.ClosedPopup({ restoreFocus: false }) : Message.OpenedPopup({ popup: config.popup })),
    h.DataAttribute('slot', 'button'), h.Class(`${buttonClass('ghost', 'md', true)} ${config.className ?? ''}`),
  ], [icon(h, config.icon, 'size-[15px]')]);

/** An open menu, at its trigger. Choosing an item sends its key and closes the menu. */
export const menuPanel = (h: H, config: { id: string; label: string; buttonId: string; placement?: 'bottom-start' | 'bottom-end' | 'top-start'; entries: ReadonlyArray<MenuEntry>; footer?: Html }): Html =>
  h.div([
    h.Key(`menu-${config.id}`), h.Id(config.id), h.Role('menu'), h.AriaLabel(config.label), h.Tabindex(-1), h.Class(PANEL), h.Style({ visibility: 'hidden' }),
    h.OnMount(SidebarPopup({ buttonId: config.buttonId, placement: config.placement ?? 'bottom-start', menu: true, focusSelector: '[role="menuitem"]:not([disabled])' })),
  ], config.entries.map((entry, index) => entry === 'separator'
    ? h.div([h.Key(`separator-${index}`), h.Role('separator'), h.Class('my-1 h-px bg-edge')], [])
    : 'heading' in entry
      ? h.div([h.Key(`heading-${index}`), h.Role('presentation'), h.Class('px-2.5 pb-0.5 pt-1.5 text-xs font-semibold uppercase tracking-wide text-muted')], [entry.heading])
      : h.button([
      h.Key(entry.key), h.Type('button'), h.Role('menuitem'), h.Disabled(entry.disabled ?? false), h.Tabindex(-1),
      h.OnClick(Message.PickedItem({ item: entry.key })), msgMark(h, Message.PickedItem({ item: entry.key })),
      h.Class(`${ITEM} ${entry.disabled ? 'opacity-50' : ''} ${entry.destructive ? 'text-danger' : ''}`),
    ], [icon(h, entry.icon, 'size-3.5 shrink-0 opacity-70'), h.span([h.Class('truncate')], [entry.label])]))
    .concat(config.footer ? [config.footer] : []));
