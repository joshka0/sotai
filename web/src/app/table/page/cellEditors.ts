import { parseLink, serializeLink } from '../../../tables/linkValue';
import { updatePatch } from '../grid/cells';
import { CreateOptions } from './command';
import { commit } from './editing';
import { type Model } from './model';
import { type Result, applied, withFocus } from './result';

/** Each key press in the link panel writes `[label](url)`, the plain URL, or null: the person sees the cell change as they type. */
export const changedLinkField = (model: Model, field: 'url' | 'label', text: string): Result => {
  const edit = model.edit;

  if (!edit || !model.canEdit) return { model };
  const { label, url } = parseLink(edit.draft);
  const value = field === 'url' ? serializeLink(label, text) : serializeLink(text, url);
  const typed: Model = { ...model, edit: { ...edit, draft: value ?? '' } };

  return applied(typed, updatePatch([{ id: edit.rowId, values: { [edit.colId]: value } }]));
};

/** A value the column's list lost joins the list, so the cell no longer shows it as missing. */
export const addedEditorOption = (model: Model, value: string): Result => {
  const column = model.columns.find(item => item.id === model.edit?.colId);

  return column && model.canEdit ? { model, commands: [CreateOptions({ key: model.key, column, values: [value] })] } : { model };
};

/** A click on Create "value" commits the typed text, which adds the option and picks it. */
export const clickedCreate = (model: Model): Result => withFocus(commit(model));
