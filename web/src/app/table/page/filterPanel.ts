import type { TableColumn, TableView } from '@shared/contracts';
import { isRuleComplete } from '../../../tables/core';
import { blankValueFor, defaultOperatorForColumn, type TableFilterOperator } from '../../../tables/operators';
import { updateView } from './draft';
import { type Model } from './model';
import { type Result } from './result';

type Filter = TableView['filter'];

type Rule = Filter['rules'][number];

export const completeRules = (filter: Filter): number => filter.rules.filter(isRuleComplete).length;

const change = (model: Model, filter: Filter): Result => updateView(model, { filter });

const editRule = (model: Model, index: number, patch: Partial<Rule>): Result => {
  const filter = model.view?.filter;

  return filter ? change(model, { ...filter, rules: filter.rules.map((rule, at) => at === index ? { ...rule, ...patch } : rule) }) : { model };
};

const columnOf = (model: Model, id: string): TableColumn | undefined => model.doc?.columns.find(column => column.id === id);

/** A rule on the first column with its first operator and a blank value. */
export const addedFilter = (model: Model): Result => {
  const filter = model.view?.filter;
  const column = model.doc?.columns[0];

  if (!filter || !column) return { model };
  const operator = defaultOperatorForColumn(column);

  return change(model, { ...filter, rules: [...filter.rules, { column: column.id, operator, value: blankValueFor(operator, column) }] });
};

export const changedFilterColumn = (model: Model, index: number, columnId: string): Result => {
  const column = columnOf(model, columnId);

  if (!column) return { model };
  const operator = defaultOperatorForColumn(column);

  return editRule(closePicker(model), index, { column: columnId, operator, value: blankValueFor(operator, column) });
};

export const changedFilterOperator = (model: Model, index: number, operator: string): Result => {
  const rule = model.view?.filter.rules[index];
  const column = rule && (columnOf(model, rule.column) ?? model.doc?.columns[0]);

  return column ? editRule(closePicker(model), index, { operator: operator as Rule['operator'], value: blankValueFor(operator as TableFilterOperator, column) }) : { model };
};

export const changedFilterValue = (model: Model, index: number, value: unknown): Result => editRule(model, index, { value });

export const changedFilterJoiner = (model: Model, op: 'and' | 'or'): Result => {
  const filter = model.view?.filter;

  return filter ? change(model, { ...filter, op }) : { model };
};

export const removedFilter = (model: Model, index: number): Result => {
  const filter = model.view?.filter;

  return filter ? change(closePicker(model), { ...filter, rules: filter.rules.filter((_, at) => at !== index) }) : { model };
};

export const clearedFilters = (model: Model): Result => {
  const filter = model.view?.filter;

  return filter ? change(closePicker(model), { ...filter, rules: [] }) : { model };
};

const closePicker = (model: Model): Model => model.picker ? { ...model, picker: null } : model;

export const setRuleValue = (model: Model, index: number, value: unknown): Result => editRule(model, index, { value });
