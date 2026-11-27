// Spike (malleable UI): the sidebar's layout as data. Pure: no DOM, no storage.
//
// Which sections show, in what order, and how dense the rows are. The person changes it, and so may an
// agent through the agent surface; both go through the same Messages. It is data, never code: a stored
// value is decoded and normalized, and whatever it holds, the page tree stays visible.
import { Option, Schema, Predicate } from 'effect';

export const SECTION_IDS = ['starred', 'tree', 'agent', 'tags', 'graph'] as const;

export const SectionId = Schema.Literals(SECTION_IDS);

export type SectionId = typeof SectionId.Type;

export const Density = Schema.Literals(['comfortable', 'compact']);

export type Density = typeof Density.Type;

export const SidebarLayout = Schema.Struct({
  version: Schema.Literal(1),
  order: Schema.mutable(Schema.Array(SectionId)),
  hidden: Schema.mutable(Schema.Array(SectionId)),
  density: Density,
});

export type SidebarLayout = typeof SidebarLayout.Type;

/** A section the person cannot hide: without it the sidebar has no way to reach a page. */
export const PINNED: ReadonlySet<SectionId> = new Set(['tree']);

export const defaultLayout = (): SidebarLayout => ({ version: 1, order: [...SECTION_IDS], hidden: [], density: 'comfortable' });

// SAFETY: Every literal section id is a string; this widens only the includes input, not the stored ids.
const isSection = (value: unknown): value is SectionId => Predicate.isString(value) && SECTION_IDS.some(id => id === value);

const unique = <A>(values: ReadonlyArray<A>): A[] => values.filter((value, index) => values.indexOf(value) === index);

/**
 * Any stored or received value as a valid layout. Unknown sections are dropped, repeats keep their first
 * place, missing sections join at the end in the default order, and a pinned section is never hidden.
 */
const isRecord = (value: Schema.Json): value is Schema.JsonObject => Predicate.isObject(value);

export const normalizeLayout = (value: Schema.Json): SidebarLayout => {
  // An array has no layout fields: it reads as an empty record, as a primitive does.
  const record: Schema.JsonObject = isRecord(value) ? value : {};
  const order = unique(Array.isArray(record.order) ? record.order.filter(isSection) : []);
  const hidden = unique(Array.isArray(record.hidden) ? record.hidden.filter(isSection) : []).filter(id => !PINNED.has(id));
  const density = Option.getOrElse(Schema.decodeUnknownOption(Density)(record.density), (): Density => 'comfortable');

  return { version: 1, order: [...order, ...SECTION_IDS.filter(id => !order.includes(id))], hidden, density };
};

/** Moves a section one place up or down. At an end it stays. */
export const moveSection = (layout: SidebarLayout, id: SectionId, direction: 'up' | 'down'): SidebarLayout => {
  const from = layout.order.indexOf(id);
  const to = direction === 'up' ? from - 1 : from + 1;

  if (from < 0 || to < 0 || to >= layout.order.length) return layout;
  const order = [...layout.order];
  [order[from], order[to]] = [order[to]!, order[from]!];

  return { ...layout, order };
};

/** Puts the sections in the given order. Sections left out keep their relative place after the named ones. */
export const arrangeSections = (layout: SidebarLayout, order: ReadonlyArray<SectionId>): SidebarLayout =>
  ({ ...layout, order: normalizeLayout({ order: [...order, ...layout.order] }).order });

/** Shows or hides a section. Hiding a pinned section changes nothing. */
export const showSection = (layout: SidebarLayout, id: SectionId, visible: boolean): SidebarLayout => {
  if (!visible && PINNED.has(id)) return layout;
  const hidden = visible ? layout.hidden.filter(entry => entry !== id) : unique([...layout.hidden, id]);

  return { ...layout, hidden };
};

export const chooseDensity = (layout: SidebarLayout, density: Density): SidebarLayout => ({ ...layout, density });

/** The sections to draw, in order. */
export const visibleSections = (layout: SidebarLayout): ReadonlyArray<SectionId> => layout.order.filter(id => !layout.hidden.includes(id));

export const sameLayout = (a: SidebarLayout, b: SidebarLayout): boolean => JSON.stringify(a) === JSON.stringify(b);
