/** The faces the header shows for the people on a page. React and Foldkit headers both use this, so they cannot disagree. */
export const MAX_FACES = 3;

const firstCharacter = (word: string): string => {
  const [first] = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(word);

  return first?.segment ?? '';
};

/** First letters of the first and last words of a name. A person with no usable name gets `?`. */
export function initialsOf(name: string): string {
  const words = name.replace(/^@/, '').trim().split(/\s+/).filter(Boolean);

  if (words.length === 0) return '?';
  const edges = words.length === 1 ? [words[0]] : [words[0], words[words.length - 1]];

  return edges.map(firstCharacter).join('').toLocaleUpperCase();
}

export interface PresenceFace {
  key: string;
  initials: string;
  color: string;
}

export function presenceFaces(people: ReadonlyArray<{ key: string; name: string; color: string }>): { faces: PresenceFace[]; more: number } {
  const faces = people.slice(0, MAX_FACES).map(({ key, name, color }) => ({ key, initials: initialsOf(name), color }));

  return { faces, more: Math.max(0, people.length - MAX_FACES) };
}

export const TRIGGER_CLASS = 'inline-flex h-6 items-center rounded-full pr-1 text-[11px] font-medium text-muted hover:bg-surface-muted dark:text-muted dark:hover:bg-surface-muted';

export const FACE_CLASS = 'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white border-2 border-surface [&:not(:first-child)]:-ml-1';

export const MORE_CLASS = 'pl-1';
