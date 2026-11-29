import { type Model } from './model';
import { project } from './project';
import { openedRow } from './rowPanel';
import { type Result } from './result';

/**
 * Acts once on a `?row=` link, when the doc has arrived. A row the view hides opens in the row panel with the filters off and a notice.
 * A row the table does not hold opens nothing and says so.
 */
export const resolvedLink = (model: Model): Result => {
  const id = model.linkRow;
  const doc = model.doc;

  if (id === null || id === model.linkHandled || !doc || !model.seeded) return { model };
  const handled: Model = { ...model, linkHandled: id, linkNotice: null };

  if (!doc.rows.some(row => row.id === id)) return { model: { ...handled, linkNotice: 'rowMissing' } };

  if (model.rows.some(row => row.id === id)) return openedRow(handled, id);

  return openedRow(project({ ...handled, ignoreFilters: true, linkNotice: 'filtersOff' }, doc, model.search), id);
};
