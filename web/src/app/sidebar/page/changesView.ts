import { type Html } from 'foldkit/html';
import { dateLocale } from '../../formatDate';
import { icon, type IconName } from './icons';
import { Message } from './message';
import { type Model } from './model';
import { ChangesPopup } from './popupMount';
import { type PageChangeValue } from './schemas';
import { type H, type T } from './viewTypes';

const ICON: Readonly<Record<PageChangeValue['action'], IconName>> = {
  'page.rename': 'pencil', 'page.move': 'move', 'page.slug': 'link', 'page.copy': 'copyPlus', 'page.delete': 'trash', 'page.create': 'filePlus2',
};

/** What a change did, naming the values before and after. */
const describe = (t: T, change: PageChangeValue): string => {
  switch (change.action) {
    case 'page.rename': return t('sidebar.changes.rename', { before: change.before?.title ?? '', after: change.after.title });
    case 'page.move': return t('sidebar.changes.move', { before: change.before?.parentPath || t('sidebar.move.spaceRoot'), after: change.after.parentPath || t('sidebar.move.spaceRoot') });
    case 'page.slug': return t('sidebar.changes.slug', { before: change.before?.slug ?? '', after: change.after.slug });
    case 'page.delete': return t('sidebar.changes.delete', { title: change.after.title });
    case 'page.copy': return t('sidebar.changes.copy');
    case 'page.create': return t('sidebar.changes.create');
  }
};

const panel = (h: H, t: T, model: Model): Html => {
  const changes = model.changes;
  const time = new Intl.DateTimeFormat(dateLocale(model.context.locale), { hour: '2-digit', minute: '2-digit' });

  return h.div([
    h.Key('changes'), h.Id('sidebar-changes-panel'), h.Role('dialog'), h.AriaLabel(t('sidebar.changes.title')), h.Style({ visibility: 'hidden' }),
    h.OnMouseEnter(Message.ChangesHovered({ open: true })), h.OnMouseLeave(Message.ChangesHovered({ open: false })),
    h.OnMount(ChangesPopup({ buttonId: 'sidebar-changes-trigger' })),
    h.Class('absolute z-[60] w-[min(380px,calc(100vw-16px))] rounded-xl border border-border bg-surface p-3 shadow-xl'),
  ], [
    h.h2([h.Class('mb-2 text-sm font-semibold text-foreground')], [t('sidebar.changes.title')]),
    changes === null ? h.p([h.Class('py-3 text-sm text-muted')], [t('sidebar.changes.loading')])
      : changes.length === 0 ? h.p([h.Class('py-3 text-sm text-muted')], [t('sidebar.changes.empty')])
        : h.div([h.Class('max-h-80 overflow-y-auto')], changes.map((change, index) => h.button([
          h.Key(change.id), h.Type('button'), h.Disabled(model.undoing), h.Title(t('sidebar.changes.undoThis')), h.OnClick(Message.UndoRequested({ id: change.id })),
          h.Class('flex w-full gap-2 border-t border-border px-1 py-2.5 text-left first:border-t-0 enabled:hover:bg-surface-muted disabled:cursor-default'),
        ], [
          h.span([h.Class('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-surface-muted text-muted')], [icon(h, ICON[change.action], 'size-[15px]')]),
          h.span([h.Class('min-w-0 flex-1')], [
            h.span([h.Class('block truncate text-sm font-medium text-foreground')], [change.after.title]),
            h.span([h.Class('mt-0.5 block truncate text-xs text-muted')], [describe(t, change)]),
          ]),
          h.span([h.Class('shrink-0 text-xs tabular-nums text-muted')], [`${time.format(new Date(change.at))} · #${index + 1}`]),
        ]))),
  ]);
};

/** The undo control below the list: a click undoes the latest change at once, hover or focus opens the list. */
export const changesButton = (h: H, t: T, model: Model): Html => {
  const latest = model.changes?.[0];
  const off = !latest || model.undoing;
  const open = model.popup?._tag === 'Changes';

  return h.div([h.Key('changes-button'), h.Class('shrink-0 border-t border-border px-2 py-1.5')], [
    h.button([
      h.Id('sidebar-changes-trigger'), h.Type('button'), h.AriaDisabled(off), h.AriaLabel(t('sidebar.changes.undoLatest')), h.AriaHasPopup('dialog'), h.AriaExpanded(open),
      h.OnMouseEnter(Message.ChangesHovered({ open: true })), h.OnMouseLeave(Message.ChangesHovered({ open: false })), h.OnFocus(Message.ChangesHovered({ open: true })),
      h.OnClick(Message.UndoRequested({ id: null })),
      h.Class(`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-muted hover:bg-surface-muted ${off ? 'cursor-default opacity-45' : ''}`),
    ], [
      icon(h, 'undo', 'size-[15px]'), h.span([], [model.undoing ? t('sidebar.changes.undoing') : t('sidebar.changes.undoLatest')]),
      ...((model.changes?.length ?? 0) > 0 ? [h.span([h.Class('ml-auto text-xs tabular-nums text-muted')], [String(model.changes?.length ?? 0)])] : []),
    ]),
    ...(open ? [panel(h, t, model)] : []),
  ]);
};
