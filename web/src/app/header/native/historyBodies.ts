import { diffLines } from '../../history';

/**
 * The text of the versions of the open history dialog: a document, a board's image, the version it is compared with.
 * It can be large and it is the page's content, so it stays out of the Model and the Messages (DevTools records both).
 * The dialog's commands put it here, and the view and the Markdown island read it from here.
 */
const bodies = new Map<number, string>();

let shown: number | null = null;

let diffed: { before: number; after: number; lines: ReturnType<typeof diffLines> } | null = null;

const listeners = new Set<() => void>();

const changed = () => {
  for (const listener of listeners) listener();
};

export const holdBody = (rev: number, body: string): void => {
  bodies.set(rev, body);
  changed();
};

export const bodyOf = (rev: number): string | undefined => bodies.get(rev);

export const clearBodies = (): void => {
  bodies.clear();
  shown = null;
  diffed = null;
  changed();
};

/** The version that the Markdown island draws. The version's view sets it while it is on screen. */
export const showBody = (rev: number | null): void => {
  shown = rev;
  changed();
};

export const shownMarkdown = (): string | null => (shown === null ? null : (bodies.get(shown) ?? null));

export const subscribeBodies = (listener: () => void): (() => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

/** The line diff of two held versions, worked out once: the view draws many times. */
export const diffBetween = (before: number, after: number) => {
  if (diffed && diffed.before === before && diffed.after === after) return diffed.lines;
  const left = bodies.get(before);
  const right = bodies.get(after);

  if (left === undefined || right === undefined) return null;
  diffed = { before, after, lines: diffLines(left, right) };

  return diffed.lines;
};
