import { type Html, type HtmlBuilder } from 'foldkit/html';
import { type T } from '../../sidebar/page/viewTypes';
import { actionIcon, type ActionIconName } from './actionIcons';
import { ExportPanel } from './bellMount';
import { EXPORT_FORMATS, type ExportFormat } from './exportModel';
import { Message } from './message';
import { type Model } from './model';
import { controlId, type Placement } from './placement';

type H = HtmlBuilder<Message>;

const FORMAT_ICONS: Readonly<Record<ExportFormat, ActionIconName>> = { md: 'fileCode', pdf: 'fileText', docx: 'fileType', yaml: 'braces' };

/** The same size as the React menu trigger: p-1, not the p-1.5 of the other header icons. */
const ICON_BUTTON = 'inline-flex shrink-0 items-center justify-center rounded-md p-1 text-muted hover:bg-surface-muted hover:text-foreground max-md:min-h-10 max-md:min-w-10';

const panel = (h: H, t: T, model: Model, buttonId: string): Html => {
  const state = model.actions.exports;
  const table = model.context.actions?.table;
  const busy = state.pending !== null;
  const feedback = state.feedback;

  return h.div([
    h.Key('panel'), h.Role('dialog'), h.AriaLabel(t('export.button')), h.DataAttribute('header-panel', ''), h.Style({ visibility: 'hidden' }), h.OnMount(ExportPanel({ buttonId })),
    h.Class('absolute z-[80] w-64 rounded-lg border border-border bg-surface p-1 text-sm text-foreground shadow-lg'),
  ], [
    h.div([h.Role('menu'), h.Class('flex flex-col')], [
      h.div([h.Class('px-1.5 pb-1 pt-1.5 text-xs font-medium text-muted')], [t('export.button')]),
      ...EXPORT_FORMATS.map(format => h.button([
        h.Key(format), h.Type('button'), h.Role('menuitem'), h.Disabled(busy), h.OnClick(Message.ExportRequested({ format })),
        h.Class('flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm text-foreground hover:bg-surface-muted disabled:opacity-50'),
      ], [actionIcon(h, FORMAT_ICONS[format], 'size-3.5'), h.span([h.Class('truncate')], [state.pending === format ? t('export.exporting') : t(`export.format.${format}`)])])),
      // Which saved view of a table page to export. It shows only when there is a choice; with one view the export still names it.
      ...(table && table.views.length > 1 ? [h.label([h.Class('mt-1 flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-muted')], [
        h.span([h.Class('shrink-0')], [t('export.tableView')]),
        h.select([h.Class('kit-select__control min-w-0 flex-1'), h.Disabled(busy), h.OnChange(value => Message.ExportView({ value }))],
          table.views.map(view => h.option([h.Key(view.id), h.Value(view.id), h.Selected(view.id === (state.viewId ?? table.activeViewId))], [view.name]))),
      ])] : []),
      h.label([h.Class('mt-1 flex items-start gap-2 px-2.5 py-1.5 text-sm')], [
        h.input([h.Type('checkbox'), h.Class('mt-0.5'), h.Checked(state.children), h.Disabled(busy), h.OnChange(() => Message.ExportChildren({ value: !state.children }))]),
        h.span([h.Class('flex flex-col')], [t('export.includeChildren'), h.span([h.Class('text-xs text-muted')], [t('export.includeChildrenHint')])]),
      ]),
      ...(feedback ? [h.p([
        h.Role('alert'), h.Title(feedback.detail ?? ''),
        h.Class(`flex items-start gap-1.5 px-2.5 pb-1 pt-1.5 text-xs leading-snug ${feedback.tone === 'warning' ? 'text-warning' : 'text-danger'}`),
      ], [actionIcon(h, 'alertTriangle', 'mt-px size-[13px] shrink-0'), h.span([], [feedback.text])])] : []),
    ]),
  ]);
};

/** Export, for every page that is not a file page. The panel opens at the control that was pressed. */
export const exportControl = (h: H, t: T, model: Model, placement: Placement): ReadonlyArray<Html> => {
  const target = model.context.actions;

  if (!target || target.fileActions) return [];
  const id = controlId('export', placement);
  const open = model.actions.exports.open === placement;

  return [h.div([h.Key('export'), h.Class('relative shrink-0')], [
    h.button([h.Id(id), h.Type('button'), h.AriaLabel(t('export.button')), h.Title(t('export.button')), h.AriaHasPopup('dialog'), h.AriaExpanded(open),
      h.OnClick(Message.ExportToggled({ placement })), h.Class(ICON_BUTTON)], [actionIcon(h, 'download')]),
    ...(open ? [panel(h, t, model, id)] : []),
  ])];
};
