import { Match } from 'effect';
import { type Html } from 'foldkit/html';
import type { TableColumn, TableView } from '@shared/contracts';

import { type TableFilterOperator, inputForOperator, operatorsForColumn } from '../../../tables/operators';
import { button } from '../../fk/kit/button';
import { chip } from './chips';
import { INPUT_CLASS, compactSelect } from './fields';
import { completeRules } from './filterPanel';
import { icon } from './icons';
import { Message } from './message';
import { type Model } from './model';
import { ruleValueId } from './panel';
import { pickerView } from './pickerView';
import { panelButton, panelFrame, type PanelSpec } from './panelView';
import { type H, type Translate } from './viewTypes';

type Rule = TableView['filter']['rules'][number];

const textInput = (h: H, t: Translate, type: 'text' | 'number' | 'date', rule: Rule, index: number): Html => h.input([
  h.Type(type), h.AriaLabel(t('filter.value')), h.Placeholder(t('filter.value')), h.Class(`${INPUT_CLASS} min-w-[6rem] flex-1`),
  h.Value(typeof rule.value === 'string' || typeof rule.value === 'number' ? String(rule.value) : ''),
  h.OnInput(value => Message.ChangedFilterValue({ index, value })),
]);

const rangeInput = (h: H, t: Translate, type: 'number' | 'date', rule: Rule, index: number): Html => {
  const pair = Array.isArray(rule.value) ? rule.value.map(String) : ['', ''];

  const one = (label: string, at: 0 | 1): Html => h.input([
    h.Type(type), h.AriaLabel(label), h.Class(`${INPUT_CLASS} w-full`), h.Value(pair[at] ?? ''),
    h.OnInput(value => Message.ChangedFilterValue({ index, value: at === 0 ? [value, pair[1] ?? ''] : [pair[0] ?? '', value] })),
  ]);

  return h.span([h.Class('flex flex-1 items-center gap-1')], [one(t('filter.from'), 0), h.span([h.Class('text-[11px] text-muted')], ['—']), one(t('filter.to'), 1)]);
};

const chips = (h: H, t: Translate, column: TableColumn, values: ReadonlyArray<string>): Html => h.span([h.Class('flex flex-wrap items-center gap-1')], values.map(value => chip(h, column, value, t('cell.outOfList'))));

const valueControl = (h: H, model: Model, t: Translate, column: TableColumn, rule: Rule, index: number): ReadonlyArray<Html | null> => {
  const kind = inputForOperator(rule.operator as TableFilterOperator, column);

  if (kind === 'none') return [];

  if (kind === 'options' || kind === 'option' || kind === 'user') {
    const held = Array.isArray(rule.value) ? rule.value.map(String) : [];

    return [
      h.button([
        h.Id(ruleValueId(model, index)), h.Type('button'), h.AriaExpanded(model.picker?.target._tag === 'Rule' && model.picker.target.index === index),
        h.Class('flex min-w-[7rem] flex-1 flex-wrap items-center gap-1 rounded-md border border-border px-2 py-1 text-left text-xs'),
        h.OnClick(Message.OpenedPicker({ target: { _tag: 'Rule', index } })),
      ], [held.length === 0 ? h.span([h.Class('text-muted')], [t('filter.pickValues')]) : chips(h, t, column, held)]),
      pickerView(h, model, t, { _tag: 'Rule', index }),
    ];
  }

  if (kind === 'number-range' || kind === 'date-range') return [rangeInput(h, t, kind === 'date-range' ? 'date' : 'number', rule, index)];

  return [textInput(h, t, Match.value(kind).pipe(
    Match.withReturnType<Parameters<typeof textInput>[2]>(),
    Match.when('number', () => 'number'),
    Match.when('date', () => 'date'),
    Match.orElse(() => 'text'),
  ), rule, index)];
};

const ruleRow = (h: H, model: Model, t: Translate, filter: TableView['filter'], columns: ReadonlyArray<TableColumn>, rule: Rule, index: number): Html | null => {
  const column = columns.find(item => item.id === rule.column) ?? columns[0];

  if (!column) return null;

  const lead = Match.value(index).pipe(
    Match.when(0, () => t('filter.where')),
    Match.when(1, () => compactSelect(h, { label: t('filter.joiner'), value: filter.op, choices: [{ value: 'and', label: t('filter.and') }, { value: 'or', label: t('filter.or') }], onChange: value => Message.ChangedFilterJoiner({ op: value === 'or' ? 'or' : 'and' }) })),
    Match.orElse(() => t(`filter.${filter.op}`)),
  );

  return h.div([h.Key(`rule-${index}`), h.Class('flex flex-wrap items-center gap-1.5'), h.DataAttribute('filter-rule', '')], [
    h.span([h.Class('w-10 shrink-0 text-[11px] text-muted')], [lead]),
    compactSelect(h, { label: t('filter.column'), value: column.id, choices: columns.map(item => ({ value: item.id, label: item.name })), onChange: value => Message.ChangedFilterColumn({ index, column: value }) }),
    compactSelect(h, { label: t('filter.operator'), value: rule.operator, choices: operatorsForColumn(column).map(operator => ({ value: operator, label: t(`operator.${operator}`) })), onChange: value => Message.ChangedFilterOperator({ index, operator: value }) }),
    ...valueControl(h, model, t, column, rule, index),
    button(h, { size: 'sm', variant: 'ghost', isIconOnly: true, onClick: Message.RemovedFilter({ index }), attributes: [h.AriaLabel(t('filter.remove'))] }, [icon(h, 'trash', 12)]),
  ]);
};

/** The Filter button and its panel. The count is the number of complete rules. */
export const filterPanel = (h: H, model: Model, t: Translate): ReadonlyArray<Html | null> => {
  const filter = model.view?.filter;
  const columns = model.doc?.columns ?? [];

  if (!filter) return [];
  const spec: PanelSpec = { panel: 'filter', label: t('toolbar.filter'), icon: 'filter', count: completeRules(filter), wide: true };

  return [panelButton(h, model, spec), panelFrame(h, model, t, spec, [
    h.div([h.Class('flex flex-col gap-2')], [
      ...(filter.rules.length === 0 ? [h.p([h.Class('py-2 text-center text-xs text-muted')], [t('filter.empty')])] : []),
      ...filter.rules.map((rule, index) => ruleRow(h, model, t, filter, columns, rule, index)),
      h.div([h.Class('flex items-center justify-between pt-1')], [
        button(h, { size: 'sm', variant: 'ghost', onClick: Message.AddedFilter() }, [icon(h, 'plus', 12), t('filter.add')]),
        ...(filter.rules.length > 0 ? [button(h, { size: 'sm', variant: 'ghost', onClick: Message.ClearedFilters() }, [t('filter.clear')])] : []),
      ]),
    ]),
  ])];
};
