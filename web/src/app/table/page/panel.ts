import { FocusControl } from './command';
import { type Model, type Panel } from './model';
import { type Result } from './result';

export const panelButtonId = (model: Pick<Model, 'key'>, panel: Panel): string => `native-table-${model.key}-${panel}-button`;

export const panelId = (model: Pick<Model, 'key'>, panel: Panel): string => `native-table-${model.key}-${panel}-panel`;

/** Closes the open panel. Focus goes back to the button that opened it unless the person already moved it elsewhere. */
export const closePanel = (model: Model, restoreFocus: boolean): Result => {
  const open = model.panel;

  if (!open) return { model };

  return { model: { ...model, panel: null, picker: null, addName: '', addType: 0 }, commands: restoreFocus ? [FocusControl({ id: panelButtonId(model, open) })] : [] };
};

export const toggledPanel = (model: Model, panel: Panel): Result => {
  if (model.panel === panel) return closePanel(model, false);
  // A phone sheet has no anchor that takes focus, so it takes focus itself.
  const sheet = model.phone && (panel === 'filter' || panel === 'sort' || panel === 'columns');

  return { model: { ...model, panel, picker: null, addName: '', addType: 0 }, commands: sheet ? [FocusControl({ id: panelId(model, panel) })] : [] };
};

/** Escape closes the picker inside a panel first, and the panel next. */
export const pressedEscape = (model: Model): Result => model.picker ? closedPicker(model) : closePanel(model, true);

/** Closes the open picker and returns focus to the control that opened it. */
export const closedPicker = (model: Model): Result => {
  const target = model.picker?.target;

  if (!target) return { model };
  const id = target._tag === 'Rule' ? ruleValueId(model, target.index) : target._tag === 'Field' ? fieldButtonId(model, target.colId) : bulkValueId(model);

  return { model: { ...model, picker: null }, commands: [FocusControl({ id })] };
};

export const pressedOutside = (model: Model, focusable: boolean): Result => closePanel(model, !focusable);

export const ruleValueId = (model: Pick<Model, 'key'>, rule: number): string => `native-table-${model.key}-rule-${rule}-value`;

export const pickerInputId = (model: Pick<Model, 'key'>): string => `native-table-${model.key}-picker-input`;

export const fieldButtonId = (model: Pick<Model, 'key'>, colId: string): string => `native-table-${model.key}-field-${colId}`;

export const bulkValueId = (model: Pick<Model, 'key'>): string => `native-table-${model.key}-bulk-value`;
