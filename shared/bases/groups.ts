/**
 * Groups the sorted rows of a view by its `groupBy` property. A table, cards
 * or list view puts each row in the one group of its whole value, in
 * `groupOrder` (only those groups) or sorted. A board puts a row in one column
 * per item of a list-valued property, in `columns` order (empty columns too),
 * then the other values sorted, and "No value" last. Pure; the engine passes
 * how a value is read and shown.
 */
import type { BaseGroup, BaseGroupBy, BaseView } from './types.js';
import { equals, isEmptyValue, sortCompare, toText, BDate, dateIso, type Value } from './values.js';

/** The key a value groups under: typed (the number 1 and the text "1" are two keys), null for an empty value. A card moves by this key too. */
export function groupKeyText(v: Value): string | null {
  if (isEmptyValue(v)) return null;

  if (v instanceof BDate) return `d:${dateIso(v)}`;

  if (typeof v === 'number') return `n:${v}`;

  if (typeof v === 'boolean') return `b:${v}`;

  return `s:${toText(v)}`;
}

function groupOrderMatches(entry: string | number | boolean | null, key: Value): boolean {
  if (entry === null) return isEmptyValue(key);

  if (isEmptyValue(key)) return false;

  return toText(key) === String(entry) || equals(key, entry);
}

interface Slot<W> {
  value: Value;
  members: W[];
}

export interface Grouped<W> {
  groups: BaseGroup[];
  /** The members of each group, in the order of `groups`. */
  members: W[][];
  /** The groups of each row: one for a table, cards or list, several for a board. */
  of: Map<W, number[]>;
  /** The rows to lay out: grouped (and, for `groupOrder`, filtered) for a table; unchanged for a board. */
  ordered: W[];
}

export interface GroupInput<W> {
  ordered: W[];
  view: BaseView & { groupBy: BaseGroupBy };
  board: boolean;
  valueOf: (row: W, property: string) => Value;
  /** The cell that names a group. */
  keyCell: (value: Value, property: string) => BaseGroup['key'];
}

export function groupRows<W>(input: GroupInput<W>): Grouped<W> {
  const { view, valueOf } = input;
  const gb = view.groupBy;
  const slots = input.board ? boardSlots(input.ordered, view, valueOf) : tableSlots(input.ordered, view, valueOf);
  const groups: BaseGroup[] = [];
  const members: W[][] = [];
  const of = new Map<W, number[]>();
  const kept: W[] = [];
  slots.forEach((slot, gi) => {
    groups.push({ key: input.keyCell(slot.value, gb.property), count: slot.members.length });
    members.push(slot.members);

    for (const w of slot.members) {
      of.set(w, [...(of.get(w) ?? []), gi]);
      kept.push(w);
    }
  });

  return { groups, members, of, ordered: input.board ? input.ordered : kept };
}

function tableSlots<W>(ordered: W[], view: BaseView & { groupBy: BaseGroupBy }, valueOf: GroupInput<W>['valueOf']): Slot<W>[] {
  const gb = view.groupBy;
  const byKey = new Map<string | null, Slot<W>>();

  for (const w of ordered) {
    const value = valueOf(w, gb.property);
    const key = groupKeyText(value);
    const slot = byKey.get(key);

    if (slot) slot.members.push(w);
    else byKey.set(key, { value: isEmptyValue(value) ? null : value, members: [w] });
  }

  const entries = [...byKey.entries()];

  if (view.groupOrder) {
    const picked: typeof entries = [];

    for (const want of view.groupOrder) {
      const hit = entries.find(([, slot]) => groupOrderMatches(want, slot.value));

      if (hit && !picked.includes(hit)) picked.push(hit);
    }

    return picked.map(([, slot]) => slot);
  }

  entries.sort(([ka, a], [kb, b]) => {
    if (ka === null || kb === null) return ka === kb ? 0 : ka === null ? 1 : -1;
    const c = sortCompare(a.value, b.value);

    return gb.direction === 'DESC' ? -c : c;
  });

  return entries.map(([, slot]) => slot);
}

function boardSlots<W>(ordered: W[], view: BaseView & { groupBy: BaseGroupBy }, valueOf: GroupInput<W>['valueOf']): Slot<W>[] {
  const gb = view.groupBy;
  const slotOf = new Map<string | null, Slot<W>>();

  const slotFor = (key: string | null, value: Value) => {
    let slot = slotOf.get(key);

    if (!slot) {
      slot = { value, members: [] };
      slotOf.set(key, slot);
    }

    return slot;
  };

  for (const w of ordered) {
    const value = valueOf(w, gb.property);
    const items = (Array.isArray(value) ? value : [value]).filter((item) => !isEmptyValue(item));

    if (items.length === 0) slotFor(null, null).members.push(w);

    for (const item of items) {
      const slot = slotFor(groupKeyText(item), item);

      if (!slot.members.includes(w)) slot.members.push(w);
    }
  }

  // Listed columns first, in the listed order (empty ones too); the rest by value; "No value" last unless listed.
  const placed: Slot<W>[] = [];

  for (const want of view.columns ?? []) {
    const hit = [...slotOf.values()].find((slot) => !placed.includes(slot) && groupOrderMatches(want, slot.value));
    placed.push(hit ?? { value: want, members: [] });
  }

  const rest = [...slotOf.values()].filter((slot) => !placed.includes(slot));
  rest.sort((a, b) => {
    if (a.value === null || b.value === null) return a.value === b.value ? 0 : a.value === null ? 1 : -1;
    const c = sortCompare(a.value, b.value);

    return gb.direction === 'DESC' ? -c : c;
  });

  return [...placed, ...rest];
}
