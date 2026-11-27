import { type Html, type HtmlBuilder } from 'foldkit/html';
import { formatDateTime } from '../../formatDate';
import { TRASH_PAGE_SIZE } from '../../fk/api/trash';
import { button } from '../../fk/kit/button';
import { icon } from './icons';
import { Message } from './message';
import { type Model, purgeName } from './model';
import { type Translate } from './viewTypes';

export const table = (model: Model, t: Translate, h: HtmlBuilder<Message>): Html | null => {
  if (model.list._tag !== 'Ready' || model.list.data.items.length === 0) return null;

  return h.div([h.Class('overflow-x-auto rounded-lg border border-edge bg-panel')], [
    h.table([h.Class('w-full min-w-[640px] text-sm')], [
      h.thead([], [h.tr([h.Class('border-b border-edge text-left text-xs text-muted')], [
        ...(['what', 'kind', 'where', 'who', 'when'] as const).map(key => h.th([h.Key(key), h.Class('px-3 py-2 font-medium')], [t(`trash.columns.${key}`)])),
        h.th([h.Class('px-3 py-2')], []),
      ])]),
      h.tbody([], model.list.data.items.map(item => h.tr([h.Key(item.id), h.Class('border-b border-edge last:border-b-0')], [
        h.td([h.Class('px-3 py-2')], [
          h.span([h.Class('font-medium text-foreground dark:text-foreground')], [item.restricted ? t('trash.restrictedItem') : item.title]),
          item.childrenCount > 0 ? h.span([h.Class('ml-2 rounded bg-surface-muted px-1.5 py-0.5 text-xs text-muted dark:bg-surface-muted dark:text-muted')], [t('trash.childrenCount', { count: item.childrenCount })]) : null,
        ]),
        h.td([h.Class('px-3 py-2 text-muted dark:text-muted')], [t(`trash.kinds.${item.kind}`)]),
        h.td([h.Class('px-3 py-2')], [h.code([h.Class('text-xs text-muted dark:text-muted')], [
          `${item.space}${!item.restricted && item.origPath ? `/${item.origPath}` : ''}`,
        ])]),
        h.td([h.Class('px-3 py-2 text-muted dark:text-muted')], [item.deletedBy?.name ?? t('trash.unknownUser')]),
        h.td([h.Class('px-3 py-2 whitespace-nowrap text-muted dark:text-muted')], [formatDateTime(item.deletedAt, model.locale)]),
        h.td([h.Class('px-3 py-2')], [h.div([h.Class('flex items-center justify-end gap-1.5')], [
          button(h, { size: 'sm', isDisabled: model.restorePending, onClick: Message.Restore({ item }) }, [icon(h, 'restore', 12), ` ${t('trash.restore')}`]),
          button(h, { variant: 'danger', size: 'sm', onClick: Message.OpenPurge({ item, name: purgeName(item, t('trash.restrictedItem')) }) }, [icon(h, 'delete', 12), ` ${t('trash.deleteForever')}`]),
        ])]),
      ]))),
    ]),
  ]);
};

export const pagination = (model: Model, t: Translate, h: HtmlBuilder<Message>): Html | null => {
  const total = model.list._tag === 'Ready' ? model.list.data.total : 0;

  if (total === 0) return null;
  const hasPage = model.filters.offset < total;
  const from = hasPage ? model.filters.offset + 1 : 0;
  const to = hasPage ? Math.min(model.filters.offset + TRASH_PAGE_SIZE, total) : 0;

  return h.div([h.Class('mt-3 flex items-center justify-between gap-3 text-xs text-muted dark:text-muted')], [
    h.span([], [t('trash.pagination.range', { from, to, total })]),
    h.div([h.Class('flex items-center gap-1.5')], [
      button(h, { size: 'sm', isDisabled: model.filters.offset === 0, onClick: Message.PreviousPage() }, [icon(h, 'previous', 12), ` ${t('trash.pagination.prev')}`]),
      button(h, { size: 'sm', isDisabled: model.filters.offset + TRASH_PAGE_SIZE >= total, onClick: Message.NextPage() }, [`${t('trash.pagination.next')} `, icon(h, 'next', 12)]),
    ]),
  ]);
};
