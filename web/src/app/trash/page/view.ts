import { type HtmlBuilder } from 'foldkit/html';
import { defineView } from 'foldkit/submodel';
import { button, buttonClass } from '../../fk/kit/button';
import { confirmationDialog } from './dialog';
import { filters } from './filters';
import { icon } from './icons';
import { Message } from './message';
import { type Model } from './model';
import { pagination, table } from './table';
import { type ViewInputs } from './viewTypes';

export const view = defineView<Model, Message, ViewInputs>((model, { t }, h: HtmlBuilder<Message>) => {
  const list = model.list;
  const total = list._tag === 'Ready' ? list.data.total : 0;
  const retention = model.retentionInput ?? (model.retentionDays === null ? '' : String(model.retentionDays));

  return h.div([h.Class('h-full overflow-y-auto bg-surface dark:bg-background')], [
    h.header([h.Class('flex h-14 items-center gap-2 border-b border-border px-3 dark:border-border md:gap-3 md:px-4')], [
      h.a([
        h.Href('/'), h.AriaLabel(t('ui.back')), h.OnClick(Message.Navigate({ url: '/' })),
        h.Class(buttonClass('ghost', 'md', true, 'shrink-0')),
      ], [icon(h, 'back', 17)]),
      h.h1([h.Class('truncate text-sm font-semibold text-foreground dark:text-foreground')], [t('trash.title')]),
      h.div([h.Class('ml-auto flex shrink-0 items-center gap-2')], [button(h, {
        variant: 'danger', isDisabled: total === 0, onClick: Message.OpenEmpty(), attributes: [h.AriaLabel(t('trash.emptyTrash'))],
      }, [icon(h, 'delete', 14, 'shrink-0'), ' ', h.span([h.Class('hidden md:inline')], [t('trash.emptyTrash')])])]),
    ]),
    h.main([h.Class('mx-auto max-w-6xl p-4 md:p-6')], [
      filters(model, t, h),
      list._tag === 'Loading' ? h.p([h.Class('text-sm text-muted')], [t('ui.loading')]) : null,
      list._tag === 'Failed' || (list._tag === 'Ready' && list.failed)
        ? h.p([h.Class('text-sm text-danger dark:text-danger')], [t('trash.loadFailed')]) : null,
      list._tag === 'Ready' && !list.failed && list.data.items.length === 0
        ? h.p([h.DataAttribute('testid', 'empty-state'), h.Class('text-sm text-muted dark:text-muted')], [t('trash.empty')]) : null,
      table(model, t, h),
      pagination(model, t, h),
      model.isAdmin ? h.div([h.Class('mt-6 flex flex-wrap items-end gap-2 rounded-lg border border-edge bg-panel p-3')], [
        h.label([h.Class('kit-field')], [
          t('trash.retention.label'),
          h.input([
            h.Type('number'), h.Min('1'), h.Max('3650'), h.Value(retention), h.Placeholder('∞'),
            h.OnInput(value => Message.ChangedRetention({ value })),
            h.Class('input kit-well w-28'),
          ]),
        ]),
        button(h, { variant: 'primary', isDisabled: model.retentionPending || model.retentionInput === null, onClick: Message.SaveRetention() }, [t('trash.retention.save')]),
        h.p([h.Class('basis-full text-xs text-muted dark:text-muted')], [t('trash.retention.hint')]),
      ]) : null,
    ]),
    confirmationDialog(model, t, h),
  ]);
});
