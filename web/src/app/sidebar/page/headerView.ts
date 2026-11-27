import { type Html } from 'foldkit/html';
import { button, buttonClass } from '../../fk/kit/button';
import { createEntries, spaceEntries } from './entries';
import { icon } from './icons';
import { menuPanel, POPUP_LAYER, trigger } from './menuView';
import { Message } from './message';
import { type Model } from './model';
import { SidebarPopup } from './popupMount';
import { canEdit, canManage, isPersonal } from './selectors';
import { type SpaceInfo } from './schemas';
import { type H, type T } from './viewTypes';
import { clickAndMark, msgMark } from './agentMarks';

const starred = (model: Model, kind: 'space' | 'page', id: string): boolean => ((kind === 'space' ? model.stars?.spaces : model.stars?.pages) ?? []).includes(id);

/** The star toggle of a space: pressed state and the "add to" or "remove from" wording with the noun. */
export const starButton = (h: H, t: T, model: Model, id: string, className: string, onPanel = false): Html => {
  const on = starred(model, 'space', id);
  const label = t(on ? 'star.remove' : 'star.add', { noun: t('star.noun.space') });

  return h.button([
    h.Type('button'), h.AriaLabel(label), h.Title(label), h.AriaPressed(String(on)), h.OnClick(Message.ToggledStar({ kind: 'space', id })), msgMark(h, Message.ToggledStar({ kind: 'space', id })),
    h.Class(`${className} ${on ? 'text-warning' : onPanel ? 'text-muted opacity-0 hover:text-warning group-hover/space:opacity-100 focus-visible:opacity-100' : 'text-muted hover:text-muted'}`),
  ], [icon(h, 'star', `size-[${onPanel ? 13 : 15}px] ${on ? 'fill-current' : ''}`)]);
};

const spaceRow = (h: H, t: T, model: Model, space: SpaceInfo): Html => h.div([h.Key(space.slug), h.Class('group/space relative flex items-center')], [
  h.button([
    h.Type('button'), h.OnClick(Message.PickedItem({ item: `go:${space.slug}` })), msgMark(h, Message.PickedItem({ item: `go:${space.slug}` })),
    h.Class('kit-menu-item button button--ghost h-auto min-h-0 min-w-0 flex-1 justify-start gap-2 rounded-md py-1.5 pl-2.5 pr-8 text-left text-sm font-normal'),
  ], [h.span([h.Class('flex w-full items-center justify-between gap-2')], [h.span([h.Class('truncate')], [space.name]), h.span([h.Class('shrink-0 text-xs opacity-50')], [space.pageCount === undefined ? '' : String(space.pageCount)])])]),
  starButton(h, t, model, space.slug, 'absolute right-1 rounded p-1', true),
]);

const switcherPanel = (h: H, t: T, model: Model): Html => {
  const spaces = model.spaces ?? [];
  const needle = model.spaceSearch.trim().toLocaleLowerCase();
  const visible = needle ? spaces.filter(space => `${space.name} ${space.slug}`.toLocaleLowerCase().includes(needle)) : spaces;
  // A personal space sits under its own heading, apart from the shared spaces (ADR 0047).
  const personal = visible.filter(space => space.kind === 'personal');
  const shared = visible.filter(space => space.kind !== 'personal');
  const pinned = shared.filter(space => starred(model, 'space', space.slug));
  const others = shared.filter(space => !starred(model, 'space', space.slug));

  return h.div([
    h.Key('switcher'), h.Id('sidebar-switcher-panel'), h.Role('dialog'), h.AriaLabel(t('sidebar.spaceSwitcher.label')), h.Tabindex(-1), h.Style({ visibility: 'hidden' }),
    h.Class(`dropdown__popover kit-menu absolute ${POPUP_LAYER} flex max-h-[70vh] w-72 max-w-[calc(100vw-1rem)] flex-col p-1 outline-none`),
    h.OnMount(SidebarPopup({ buttonId: 'sidebar-switcher-trigger', placement: 'bottom-start', menu: false, focusSelector: '#sidebar-switcher-search' })),
  ], [
    h.input([
      h.Id('sidebar-switcher-search'), h.Type('search'), h.Value(model.spaceSearch), h.AriaLabel(t('sidebar.spaceSwitcher.searchLabel')), h.Placeholder(t('sidebar.spaceSwitcher.searchPlaceholder')),
      h.OnInput(value => Message.ChangedSpaceSearch({ value })), h.Class('input kit-well mb-1 shrink-0'),
    ]),
    h.div([h.DataAttribute('testid', 'space-switcher-list'), h.Class('min-h-0 flex-1 overflow-y-auto overscroll-contain')], [
      ...(spaces.length === 0 ? [h.div([h.Class('px-2.5 py-1.5 text-sm opacity-60')], [t('sidebar.spaceSwitcher.noSpaces')])] : []),
      ...(spaces.length > 0 && visible.length === 0 ? [h.div([h.Class('px-2.5 py-1.5 text-sm opacity-60')], [t('sidebar.spaceSwitcher.noMatches')])] : []),
      personal.length > 0 ? h.div([h.Key('personal'), h.Role('group'), h.AriaLabelledBy('sidebar-switcher-personal')], [
        h.div([h.Id('sidebar-switcher-personal'), h.Class('px-2.5 pb-0.5 pt-1 text-xs font-medium uppercase tracking-wide opacity-60')], [t('sidebar.spaceSwitcher.personal')]),
        ...personal.map(space => spaceRow(h, t, model, space)),
      ]) : null,
      personal.length > 0 && shared.length > 0 ? h.div([h.Key('personal-separator'), h.Role('separator'), h.Class('my-1 h-px bg-edge')], []) : null,
      ...(pinned.length > 0 ? [h.div([h.Key('pinned')], pinned.map(space => spaceRow(h, t, model, space)))] : []),
      ...(pinned.length > 0 && others.length > 0 ? [h.div([h.Role('separator'), h.Class('my-1 h-px bg-edge')], [])] : []),
      ...(others.length > 0 ? [h.div([h.Key('others')], others.map(space => spaceRow(h, t, model, space)))] : []),
    ]),
    h.div([h.Role('separator'), h.Class('my-1 h-px bg-edge')], []),
    h.button([
      h.Type('button'), h.OnClick(Message.PickedItem({ item: 'new-space' })), msgMark(h, Message.PickedItem({ item: 'new-space' })),
      h.Class('kit-menu-item button button--ghost h-auto min-h-0 w-full justify-start gap-2 rounded-md px-2.5 py-1.5 text-left text-sm font-normal'),
    ], [icon(h, 'plus', 'size-3.5 shrink-0 opacity-70'), t('sidebar.spaceSwitcher.newSpace')]),
  ]);
};

const switcher = (h: H, t: T, model: Model): Html => {
  const current = model.spaces?.find(space => space.slug === model.context.space);
  const loading = model.spaces === null;
  const name = current?.name ?? model.context.space;
  const open = model.popup?._tag === 'Switcher';

  return h.div([h.Class('min-w-0 flex-1')], [
    h.button([
      h.Id('sidebar-switcher-trigger'), h.Type('button'), h.AriaLabel(t('sidebar.spaceSwitcher.label')), h.AriaHasPopup('dialog'), h.AriaExpanded(open),
      ...clickAndMark(h, open ? Message.ClosedPopup({ restoreFocus: false }) : Message.OpenedPopup({ popup: { _tag: 'Switcher' } })),
      h.DataAttribute('slot', 'button'), h.Class(`${buttonClass('ghost', 'md', false)} h-auto w-full min-w-0 justify-between gap-2 px-1 py-1`),
    ], [
      h.span([h.Class('flex min-w-0 items-center gap-2')], [
        h.span([h.AriaHidden(true), h.Class('grid size-7 shrink-0 place-items-center rounded-lg bg-accent text-xs font-bold text-accent-foreground')], [name.slice(0, 1).toUpperCase()]),
        h.span([h.Class('flex min-w-0 flex-col items-start leading-tight')], [
          h.span([h.Class('min-w-0 max-w-full truncate text-sm font-semibold text-foreground'), ...(loading ? [] : [h.Title(name)])], [loading ? t('ui.loading') : name]),
          ...(current?.pageCount !== undefined ? [h.span([h.Class('text-xs font-normal text-muted')], [`${current.pageCount} pages`])] : []),
        ]),
      ]),
      icon(h, 'chevronsUpDown', 'size-3.5 shrink-0 opacity-60'),
    ]),
    ...(open ? [switcherPanel(h, t, model)] : []),
  ]);
};

/** The sidebar header: switcher and star for everyone, the space menu and the create menu for editors. */
export const header = (h: H, t: T, model: Model): Html => {
  const space = model.context.space;
  const editor = canEdit(model);
  const spaceMenu = model.popup?._tag === 'SpaceMenu';
  const createMenu = model.popup?._tag === 'NewPage';

  return h.div([h.Class('flex h-14 shrink-0 items-center gap-1 border-b border-border px-3')], [
    switcher(h, t, model),
    starButton(h, t, model, space, 'inline-flex shrink-0 items-center justify-center rounded-md p-1.5 hover:bg-surface-muted max-md:min-h-10 max-md:min-w-10'),
    ...(editor ? [h.div([h.Class('shrink-0')], [
      trigger(h, { id: 'sidebar-space-menu-trigger', label: t('sidebar.spaceMenu.label'), open: spaceMenu, popup: { _tag: 'SpaceMenu' }, icon: 'settings' }),
      ...(spaceMenu ? [menuPanel(h, { id: 'sidebar-space-menu', label: t('sidebar.spaceMenu.label'), buttonId: 'sidebar-space-menu-trigger', placement: 'bottom-end', entries: spaceEntries(t, canManage(model), isPersonal(model)) })] : []),
    ]), h.div([h.Class('shrink-0')], [
      trigger(h, { id: 'sidebar-new-page-trigger', label: t('sidebar.newPageMenu.label'), open: createMenu, popup: { _tag: 'NewPage' }, icon: 'plus' }),
      ...(createMenu ? [menuPanel(h, { id: 'sidebar-new-page-menu', label: t('sidebar.newPageMenu.label'), buttonId: 'sidebar-new-page-trigger', placement: 'bottom-end', entries: createEntries(t, model.templates) })] : []),
    ])] : []),
  ]);
};

/** The primary New page button and the Space home row. */
export const topRows = (h: H, t: T, model: Model): ReadonlyArray<Html | null> => [
  canEdit(model) ? button(h, { variant: 'primary', className: 'mx-2 mt-2 w-auto self-stretch', onClick: Message.PickedItem({ item: 'create:doc' }) }, [icon(h, 'filePlus', 'size-[15px]'), ' ', t('sidebar.newPage')]) : null,
  h.button([
    h.Type('button'), h.OnClick(Message.HomeClicked()), msgMark(h, Message.HomeClicked()),
    ...(!model.context.activeId && model.context.folderPath === null && !model.context.graphActive ? [h.AriaCurrent('page')] : []),
    h.Class(`mx-2 mt-2 flex items-center gap-2 rounded-md px-2 py-2 text-left text-sm md:py-1.5 ${!model.context.activeId && model.context.folderPath === null ? 'bg-surface-muted font-medium text-foreground' : 'text-foreground hover:bg-surface-muted'}`),
  ], [icon(h, 'house', 'size-3.5 opacity-60'), t('sidebar.spaceHome')]),
];

