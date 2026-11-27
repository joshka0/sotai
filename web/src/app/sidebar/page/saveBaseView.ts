import { type Html } from 'foldkit/html';
import { basesText } from './baseRules';
import { Message } from './message';
import { type Dialogs, type Model } from './model';
import { type H } from './viewTypes';

type SaveBase = Extract<Dialogs, { _tag: 'SaveBase' }>;

const FIELD = 'kit-well h-9 w-full px-3 text-body outline-none';

/** The search, a name, a folder, what the search could not keep, the file text and a failure. */
export const saveBaseBody = (h: H, model: Model, dialog: SaveBase): ReadonlyArray<Html> => {
  const t = basesText(model.context.locale);

  return [h.div([h.Class('flex flex-col gap-3 text-sm')], [
    h.code([h.Class('block truncate rounded bg-surface-muted px-2 py-1 text-xs text-foreground'), h.Title(dialog.query)], [dialog.query]),
    h.label([h.Class('flex flex-col gap-1')], [
      h.span([h.Class('text-muted')], [t('saveAs.name')]),
      h.input([h.Id('sidebar-savebase-name'), h.Type('text'), h.Autofocus(true), h.Value(dialog.name), h.Maxlength(120), h.OnInput(value => Message.EditedBaseField({ field: 'name', value })), h.Class(FIELD)]),
    ]),
    h.label([h.Class('flex flex-col gap-1')], [
      h.span([h.Class('text-muted')], [t('saveAs.folder')]),
      h.input([h.Type('text'), h.Value(dialog.folder), h.OnInput(value => Message.EditedBaseField({ field: 'folder', value })), h.Class(FIELD)]),
      h.span([h.Class('text-xs text-muted')], [t('saveAs.folderHint')]),
    ]),
    ...(dialog.nothing ? [h.p([h.Class('text-xs text-warning')], [t('saveAs.nothing')])] : []),
    ...(dialog.dropped.length > 0 ? [h.p([h.Class('text-xs text-warning')], [t('saveAs.dropped', { parts: dialog.dropped.join(', ') })])] : []),
    h.pre([h.Class('max-h-48 overflow-auto rounded bg-surface-muted p-2 font-mono text-xs')], [dialog.source]),
    ...(dialog.error ? [h.p([h.Role('alert'), h.Class('text-xs text-danger')], [dialog.error])] : []),
  ])];
};
