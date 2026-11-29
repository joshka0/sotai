import type { TableView } from '@shared/contracts';
import { type DraftableFields, draftableOf, isDirty } from '../../../tables/views/viewDraft';
import { layoutColumns } from '../grid/layout';
import { ClearDraft, LoadDraft, SaveDraft } from './viewCommand';
import { type Model } from './model';
import { project } from './project';
import { type Result } from './result';

const same = (a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean => a.length === b.length && a.every((item, index) => item === b[index]);

/** A change to the filter, the sort or the shown columns changes the rows. Width, height and frozen count only change the layout. */
const changesRows = (view: TableView, patch: Partial<DraftableFields>): boolean =>
  patch.filter !== undefined || patch.sort !== undefined
  || (patch.columns !== undefined && (!same(patch.columns.hidden, view.columns.hidden) || !same(patch.columns.order, view.columns.order)));

/**
 * Every change to the view goes through here, so it reaches the draft and storage and never the saved view.
 * A change that leaves the draft equal to the saved view removes the draft.
 */
export const updateView = (model: Model, patch: Partial<DraftableFields>): Result => {
  const { saved, view } = model;

  if (!saved || !view) return { model };
  const merged: TableView = { ...view, ...patch };
  const dirty = isDirty(saved, merged);
  const draft = dirty ? draftableOf(merged) : null;
  const next: Model = { ...model, draft, draftFor: saved.id };

  const projected = changesRows(view, patch) ? project(next, model.doc, model.search)
    : { ...next, view: dirty ? { ...saved, ...draft } : saved, layout: layoutColumns(model.columns, merged, model.viewportWidth) };

  return { model: projected, commands: [SaveDraft({ pageId: model.pageId, base: saved, draft: dirty ? merged : null })] };
};

export const resetDraft = (model: Model): Result => {
  const saved = model.saved;

  if (!saved) return { model };

  return { model: project({ ...model, draft: null }, model.doc, model.search), commands: [ClearDraft({ pageId: model.pageId, viewId: saved.id })] };
};

/** The stored draft belongs to the saved view that is active. When that view changes, the draft is read again. */
export const syncDraft = (model: Model): Result => {
  const saved = model.saved;

  if (!saved || saved.id === model.draftFor) return { model };

  return { model: project({ ...model, draft: null, draftFor: saved.id }, model.doc, model.search), commands: [LoadDraft({ pageId: model.pageId, view: saved })] };
};
