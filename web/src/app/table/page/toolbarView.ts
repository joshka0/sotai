import { Match } from 'effect';
import { type Html } from 'foldkit/html';
import { exportMenu } from './exportMenu';
import { compactSelect } from './fields';
import { columnsPanel } from './columnsPanel';
import { filterPanel } from './filterPanelView';
import { hintTrigger, tooltip } from './hintView';
import { icon } from './icons';
import { Message } from './message';
import { type Model } from './model';
import { sortPanel } from './sortPanel';
import { type H, type Translate } from './viewTypes';

const ROW_HEIGHTS = ['short', 'medium', 'tall'] as const;

const searchBox = (h: H, model: Model, t: Translate): Html => h.label([h.Class('flex min-w-0 flex-1 items-center gap-1.5 rounded-md border border-border px-2 py-1')], [
  h.span([h.Class('shrink-0 text-muted')], [icon(h, 'search', 12)]),
  h.input([
    h.Type('search'), h.Value(model.search), h.AriaLabel(t('toolbar.search')), h.Placeholder(t('toolbar.searchPlaceholder')),
    h.Class('w-full min-w-0 bg-transparent text-xs outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden'),
    h.OnInput(search => Message.ChangedSearch({ search })),
  ]),
  ...(model.search === '' ? [] : [h.button([
    h.Type('button'), h.AriaLabel(t('common.close')), h.Class('shrink-0 text-muted hover:text-foreground'), h.OnClick(Message.ClearedSearch()),
  ], [icon(h, 'close', 12)])]),
]);

const rowHeight = (h: H, model: Model, t: Translate): ReadonlyArray<Html | null> => {
  const view = model.view;

  if (!view) return [];
  const anchor = `native-table-${model.key}-row-height`;

  return [
    h.span([h.Id(anchor), h.Class('inline-flex shrink-0 items-center gap-1'), ...hintTrigger(h, model, 'rowHeight')], [
      h.span([h.Class('shrink-0 text-muted')], [icon(h, 'rows', 13)]),
      compactSelect(h, {
        label: t('toolbar.rowHeight'), value: view.rowHeight, choices: ROW_HEIGHTS.map(value => ({ value, label: t(`rowHeight.${value}`) })),
        onChange: value => Message.ChangedRowHeight({ rowHeight: Match.value(value).pipe(
          Match.withReturnType<NonNullable<Model['view']>['rowHeight']>(),
          Match.when('medium', () => 'medium'),
          Match.when('tall', () => 'tall'),
          Match.orElse(() => 'short'),
        ) }),
      }),
    ]),
    tooltip(h, model, { hint: 'rowHeight', anchorId: anchor, content: [t('toolbar.rowHeight')] }),
  ];
};

/** Filter, Sort and Columns, then the search box, the row count and the row height. */
export const toolbar = (h: H, model: Model, t: Translate): Html => h.div([h.Class('relative flex flex-wrap items-center gap-2 border-b border-border px-2 py-1.5')], [
  ...filterPanel(h, model, t), ...sortPanel(h, model, t), ...columnsPanel(h, model, t),
  searchBox(h, model, t),
  h.span([h.Class('shrink-0 text-[11px] text-muted')], [t('toolbar.rowCount', { shown: model.rows.length, total: model.doc?.rows.length ?? 0 })]),
  ...rowHeight(h, model, t),
  ...exportMenu(h, model, t),
  ...(model.canEdit ? [] : [h.span([h.Class('shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] text-muted')], [t('toolbar.readOnly')])]),
  ...(model.notice ? [h.span([h.Role('status'), h.Class('shrink-0 text-[11px] text-danger')], [t(`native.${model.notice}`)])] : []),
]);
