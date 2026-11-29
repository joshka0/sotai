import { openEditor } from './columnEditor';
import { Option } from 'effect';
import { type Html } from 'foldkit/html';
import type { TableColumn } from '@shared/contracts';
import { defaultColumnOptions } from '@shared/tables/columnDefaults';
import { uniqueColumnId } from '../../../tables/core';
import { COLUMN_TYPES, typeLabelKey } from '../../../tables/columnTypes';
import { icon } from './icons';
import { Message } from './message';
import { type Model, type Panel } from './model';
import { closePanel, panelButtonId } from './panel';
import { panelFrame, type PanelSpec } from './panelView';
import { type Result, applied, chain } from './result';
import { type H, type Translate } from './viewTypes';

export const ADD_PANELS: ReadonlyArray<Panel> = ['addColumn', 'addColumnFull'];

export const addNameId = (model: Pick<Model, 'key'>): string => `native-table-${model.key}-add-name`;

const typeOptionId = (model: Pick<Model, 'key'>, index: number): string => `native-table-${model.key}-add-type-${index}`;

const typeListId = (model: Pick<Model, 'key'>): string => `native-table-${model.key}-add-types`;

export const changedAddName = (model: Model, name: string): Result => ({ model: { ...model, addName: name } });

/** The arrow keys move over the nine types without wrapping, so Down at the end stays on Link. */
export const movedAddType = (model: Model, delta: number): Result =>
  ({ model: { ...model, addType: Math.min(COLUMN_TYPES.length - 1, Math.max(0, model.addType + delta)) } });

/** A new column of the chosen type goes after the last column. A blank name becomes the default name. A Status column starts with the preset. */
export const pickedColumnType = (model: Model, type: string): Result => {
  const doc = model.doc;
  const known = COLUMN_TYPES.find(item => item === type);

  if (!doc || !known || !model.canEdit) return { model };
  const name = model.addName.trim() === '' ? model.labels.newColumn : model.addName.trim();
  const id = uniqueColumnId(name, doc.columns.length, new Set(doc.columns.map(column => column.id)));
  const options = defaultColumnOptions(known);
  const column: TableColumn = { id, name, type: known, ...(options === undefined ? {} : { options }) };
  const added = chain(applied(model, [{ kind: 'columns:create', at: doc.columns.length, column }]), next => closePanel(next, true));

  // A formula column does nothing until it has an expression, so ask for one now.
  return known === 'formula' ? chain(added, next => openEditor(next, column)) : added;
};

const spec = (t: Translate, panel: Panel): PanelSpec => ({ panel, label: t('column.add'), compact: true, portal: true, focus: '[data-add-name]' });

/** The panel of one add-column button: a name field, then the nine types as a list. */
export const addColumnPanel = (h: H, model: Model, t: Translate, panel: Panel): Html | null => panelFrame(h, model, t, spec(t, panel), [
  h.label([h.Class('flex flex-col gap-1 px-1 pb-1.5 text-[11px] text-muted')], [
    t('column.name'),
    h.input([
      h.Id(addNameId(model)), h.DataAttribute('add-name', ''), h.Type('text'), h.Value(model.addName), h.Placeholder(t('column.newName')), h.Autocomplete('off'),
      h.Class('kit-well h-8 px-2 text-xs'), h.OnInput(name => Message.ChangedAddName({ name })),
      h.OnKeyDownPreventDefault(key => key === 'Enter' ? Option.some(Message.PickedColumnType({ type: 'text' })) : Option.none()),
    ]),
  ]),
  h.p([h.Class('px-1 pb-1 text-[11px] text-muted')], [t('column.type')]),
  h.div([
    h.Id(typeListId(model)), h.Role('listbox'), h.Tabindex(0), h.AriaLabel(t('column.type')), h.AriaActiveDescendant(typeOptionId(model, model.addType)),
    h.Class('flex max-h-64 flex-col gap-0.5 overflow-y-auto outline-none'),
    h.OnKeyDownPreventDefault(key => key === 'ArrowDown' ? Option.some(Message.MovedAddType({ delta: 1 }))
      : key === 'ArrowUp' ? Option.some(Message.MovedAddType({ delta: -1 }))
      : key === 'Enter' ? Option.some(Message.PickedColumnType({ type: COLUMN_TYPES[model.addType] ?? 'text' })) : Option.none()),
  ], COLUMN_TYPES.map((type, index) => h.div([
    h.Key(type), h.Id(typeOptionId(model, index)), h.Role('option'), h.AriaSelected(index === model.addType),
    h.Class(`flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs hover:bg-surface-muted${index === model.addType ? ' bg-surface-muted' : ''}`),
    h.OnClick(Message.PickedColumnType({ type })),
  ], [h.span([h.Class('text-muted')], [icon(h, type, 13)]), h.span([h.Class('truncate')], [t(typeLabelKey(type))])]))),
]);

/** The add-column button of the grid (icon) or the toolbar under it (with text). Both open the same panel. */
export const addColumnButton = (h: H, model: Model, t: Translate, panel: Panel): Html => {
  const full = panel === 'addColumnFull';

  return h.button([
    h.Id(panelButtonId(model, panel)), h.Type('button'), h.AriaHasPopup('dialog'), h.AriaExpanded(model.panel === panel), h.AriaLabel(t('column.add')), h.Title(t('column.add')),
    h.OnClick(Message.ToggledPanel({ panel })), h.DataAttribute('grid-control', ''),
    h.Class(full
      ? 'inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-surface-muted max-md:min-h-10'
      : 'flex h-full w-full items-center justify-start gap-1.5 px-2 text-muted transition-colors hover:text-foreground'),
  ], [icon(h, 'plus', full ? 12 : 14), h.span([h.Class('truncate text-xs')], [t('toolbar.addColumn')])]);
};
