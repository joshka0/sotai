import { type Html } from 'foldkit/html';
import { type ExportFormat } from '../../../tables/export';
import { RunExport, WaitExportFeedback } from './fileCommand';
import { icon } from './icons';
import { Message } from './message';
import { type Model } from './model';
import { panelButton, panelFrame, type PanelSpec } from './panelView';
import { type Result } from './result';
import { type H, type Translate } from './viewTypes';

const FORMATS: ReadonlyArray<ExportFormat> = ['csv', 'tsv', 'md', 'yaml', 'json'];

export const changedExportScope = (model: Model, scope: 'view' | 'all'): Result => ({ model: { ...model, exportState: { ...model.exportState, scope } } });

export const toggledIncludeIds = (model: Model, includeIds: boolean): Result => ({ model: { ...model, exportState: { ...model.exportState, includeIds } } });

/** One export runs at a time. The current view exports its rows and shown columns, the whole dataset every row and column. */
export const requestedExport = (model: Model, format: string): Result => {
  const doc = model.doc;
  const state = model.exportState;

  if (!doc || state.pending !== null || !FORMATS.some(item => item === format)) return { model };
  const all = state.scope === 'all';

  return {
    model: { ...model, exportState: { ...state, pending: format, failed: null, done: null, generation: state.generation + 1 } },
    commands: [RunExport({ format, doc, rows: all ? doc.rows : model.rows, columns: all ? doc.columns : model.columns, includeIds: state.includeIds })],
  };
};

/** A finished or failed export shows its mark for a moment. */
export const endedExport = (model: Model, format: string, failed: boolean): Result => {
  const state = model.exportState;

  return {
    model: { ...model, exportState: { ...state, pending: null, done: failed ? null : format, failed: failed ? format : null } },
    commands: [WaitExportFeedback({ generation: state.generation })],
  };
};

export const clearedExportFeedback = (model: Model, generation: number): Result =>
  generation === model.exportState.generation ? { model: { ...model, exportState: { ...model.exportState, done: null, failed: null } } } : { model };

export const exportMenu = (h: H, model: Model, t: Translate): ReadonlyArray<Html | null> => {
  const state = model.exportState;
  const spec: PanelSpec = { panel: 'export', label: t('export.aria'), buttonLabel: t('export.button'), icon: 'download', popup: 'menu', compact: true, placement: 'bottom-end', portal: true };

  const scope = (value: 'view' | 'all', text: string): Html => h.label([h.Class('flex items-center gap-2')], [
    h.input([h.Type('radio'), h.Attribute('name', `export-scope-${model.key}`), h.Checked(state.scope === value), h.OnChange(() => Message.ChangedExportScope({ scope: value }))]), h.span([], [text]),
  ]);

  return [panelButton(h, model, spec), panelFrame(h, model, t, spec, [
    h.div([h.Class('flex flex-col gap-1.5 border-b border-border px-2 py-2 text-xs'), h.Role('radiogroup'), h.AriaLabel(t('export.scope'))], [
      scope('view', t('export.scopeView', { n: model.rows.length })), scope('all', t('export.scopeAll', { n: model.doc?.rows.length ?? 0 })),
      h.label([h.Class('flex items-center gap-2')], [
        h.input([h.Type('checkbox'), h.Checked(state.includeIds), h.OnChange(() => Message.ToggledIncludeIds({ on: !state.includeIds }))]), h.span([], [t('export.includeIds')]),
      ]),
    ]),
    ...FORMATS.map(format => h.button([
      h.Key(format), h.Type('button'), h.Role('menuitem'), h.Disabled(state.pending !== null),
      h.Class('flex w-full items-center gap-1.5 rounded px-2 py-1.5 text-left text-xs text-foreground hover:bg-surface-muted disabled:opacity-50'),
      h.OnClick(Message.RequestedExport({ format })),
    ], [...(state.done === format ? [h.span([h.Class('text-success')], [icon(h, 'check', 12)])] : []), t(`export.format.${format}`)])),
    ...(state.failed ? [h.p([h.Role('alert'), h.Class('px-2 pb-1 pt-1 text-xs text-danger')], [t('export.failed')])] : []),
  ])];
};
