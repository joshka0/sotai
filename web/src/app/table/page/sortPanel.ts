import { type Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { updateView } from './draft';
import { compactSelect } from './fields';
import { icon } from './icons';
import { Message } from './message';
import { type Model } from './model';
import { panelButton, panelFrame, type PanelSpec } from './panelView';
import { type Result } from './result';
import { type H, type Translate } from './viewTypes';

type Sort = NonNullable<Model['view']>['sort'];

const change = (model: Model, edit: (sort: Sort) => Sort): Result => model.view ? updateView(model, { sort: edit(model.view.sort) }) : { model };

/** The first column that has no level, ascending. */
export const addedSort = (model: Model): Result => change(model, sort => {
  const used = new Set(sort.map(level => level.column));
  const column = model.doc?.columns.find(item => !used.has(item.id));

  return column ? [...sort, { column: column.id, dir: 'asc' }] : sort;
});

export const changedSortColumn = (model: Model, index: number, column: string): Result =>
  change(model, sort => sort.some((level, at) => at !== index && level.column === column) ? sort : sort.map((level, at) => at === index ? { ...level, column } : level));

export const changedSortDir = (model: Model, index: number, dir: 'asc' | 'desc'): Result =>
  change(model, sort => sort.map((level, at) => at === index ? { ...level, dir } : level));

/** The level order is the sort priority. A move past either end changes nothing. */
export const movedSort = (model: Model, index: number, delta: number): Result => change(model, sort => {
  const target = index + delta;

  if (target < 0 || target >= sort.length || index < 0 || index >= sort.length) return sort;
  const next = [...sort];
  const [level] = next.splice(index, 1);

  if (level) next.splice(target, 0, level);

  return next;
});

export const removedSort = (model: Model, index: number): Result => change(model, sort => sort.filter((_, at) => at !== index));

export const sortPanel = (h: H, model: Model, t: Translate): ReadonlyArray<Html | null> => {
  const sort = model.view?.sort;
  const columns = model.doc?.columns ?? [];

  if (!sort) return [];
  const used = new Set(sort.map(level => level.column));
  const spec: PanelSpec = { panel: 'sort', label: t('toolbar.sort'), icon: 'sort', count: sort.length };

  const level = (item: Sort[number], index: number): Html => h.div([h.Key(`sort-${index}`), h.Class('flex items-center gap-1.5'), h.DataAttribute('sort-level', '')], [
    h.span([h.Class('w-4 shrink-0 text-[11px] text-muted')], [String(index + 1)]),
    compactSelect(h, {
      label: t('sort.column'), value: item.column, onChange: value => Message.ChangedSortColumn({ index, column: value }),
      choices: columns.map(column => ({ value: column.id, label: column.name, isDisabled: used.has(column.id) && column.id !== item.column })),
    }),
    compactSelect(h, {
      label: t('sort.direction'), value: item.dir, onChange: value => Message.ChangedSortDir({ index, dir: value === 'desc' ? 'desc' : 'asc' }),
      choices: [{ value: 'asc', label: t('sort.asc') }, { value: 'desc', label: t('sort.desc') }],
    }),
    button(h, { size: 'sm', variant: 'ghost', isIconOnly: true, isDisabled: index === 0, onClick: Message.MovedSort({ index, delta: -1 }), attributes: [h.AriaLabel(t('sort.moveUp'))] }, [icon(h, 'up', 12)]),
    button(h, { size: 'sm', variant: 'ghost', isIconOnly: true, isDisabled: index === sort.length - 1, onClick: Message.MovedSort({ index, delta: 1 }), attributes: [h.AriaLabel(t('sort.moveDown'))] }, [icon(h, 'down', 12)]),
    button(h, { size: 'sm', variant: 'ghost', isIconOnly: true, onClick: Message.RemovedSort({ index }), attributes: [h.AriaLabel(t('sort.remove'))] }, [icon(h, 'trash', 12)]),
  ]);

  return [panelButton(h, model, spec), panelFrame(h, model, t, spec, [
    h.div([h.Class('flex flex-col gap-2')], [
      ...(sort.length === 0 ? [h.p([h.Class('py-2 text-center text-xs text-muted')], [t('sort.empty')])] : []),
      ...sort.map(level),
      ...(columns.some(column => !used.has(column.id)) ? [button(h, { size: 'sm', variant: 'ghost', onClick: Message.AddedSort() }, [icon(h, 'plus', 12), t('sort.add')])] : []),
    ]),
  ])];
};
