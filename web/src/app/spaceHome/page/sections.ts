import { type Section } from './model';

export const sectionElementId = (id: string): string => `space-home-section-${id}`;

/** The rows that are on screen: a row shows when it is at the top or its parent shows and is open. */
export const visibleSections = (rows: ReadonlyArray<Section>, open: ReadonlyArray<string>): Section[] => {
  const opened = new Set(open);
  const revealed = new Set<string>();
  const shown: Section[] = [];

  for (const row of rows) {
    if (row.parent !== '' && !revealed.has(row.parent)) continue;
    shown.push(row);

    if (row.expandable && opened.has(row.id)) revealed.add(row.id);
  }

  return shown;
};

/** The one tab stop of the tree: the row that has the focus, else the first row. */
export const tabStopOf = (shown: ReadonlyArray<Section>, focus: string): string =>
  shown.some(row => row.id === focus) ? focus : shown[0]?.id ?? '';

const KEYS = new Set(['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End', 'Enter', ' ']);

export const isSectionKey = (key: string): boolean => KEYS.has(key);

export type Move = Readonly<{ focus: string; open: ReadonlyArray<string>; pick: string | null }>;

/**
 * What a key does on a row of the tree. Up and Down move, Right opens a branch and then enters it, Left closes it and then
 * leaves it, Home and End jump, Enter or Space picks the row. Null when the key does nothing here.
 */
export const moveSection = (rows: ReadonlyArray<Section>, open: ReadonlyArray<string>, id: string, key: string): Move | null => {
  const shown = visibleSections(rows, open);
  const at = shown.findIndex(row => row.id === id);

  if (at === -1) return null;
  const row = shown[at];
  const isOpen = open.includes(id);
  const to = (target: Section | undefined): Move | null => target ? { focus: target.id, open, pick: null } : null;

  switch (key) {
    case 'ArrowDown': return to(shown[at + 1]);
    case 'ArrowUp': return to(shown[at - 1]);
    case 'Home': return to(shown[0]);
    case 'End': return to(shown[shown.length - 1]);
    case 'ArrowRight':
      if (!row.expandable) return null;

      return isOpen ? to(shown[at + 1]) : { focus: id, open: [...open, id], pick: null };
    case 'ArrowLeft':
      if (row.expandable && isOpen) return { focus: id, open: open.filter(value => value !== id), pick: null };

      return row.parent === '' ? null : to(shown.find(candidate => candidate.id === row.parent));
    case 'Enter': case ' ': return { focus: id, open, pick: row.to };
    default: return null;
  }
};
