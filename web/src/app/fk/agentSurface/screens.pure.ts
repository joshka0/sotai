// Spike (malleable UI): one Cmd-Z order over several screens. Pure: no DOM.
// Each screen owns its host; the root owns only the order of those hosts' undo entries (STATUS.md J13).
import { MAX_UNDO } from './undo.pure';

export type ScreenKey = string;

/** A log index is unique within its screen, including after the bounded undo stack fills. */
export type ScreenEntry = Readonly<{ screen: ScreenKey; index: number }>;

export type ScreenStack = Readonly<{ done: number; undone: number; last: number | null }>;

/** Cross-screen undo and redo entries, oldest first. */
export type ScreenOrder = Readonly<{
  done: ReadonlyArray<ScreenEntry>;
  undone: ReadonlyArray<ScreenEntry>;
}>;

export const emptyOrder: ScreenOrder = { done: [], undone: [] };

const bounded = (items: ReadonlyArray<ScreenEntry>, screen: ScreenKey): ReadonlyArray<ScreenEntry> => {
  let excess = items.filter(item => item.screen === screen).length - MAX_UNDO;

  return excess > 0 ? items.filter(item => item.screen !== screen || excess-- <= 0) : items;
};

const sameEntry = (left: ScreenEntry, right: ScreenEntry): boolean => left.screen === right.screen && left.index === right.index;

/**
 * After a screen observed a step: counts plus its newest done log index identify a push even at MAX_UNDO.
 * A changed non-null `last` with `undone` empty appends {screen, index: last} and clears global redo.
 * A reset to no done entries removes this screen from both lists. Other steps leave the order unchanged.
 * Each screen contributes at most MAX_UNDO entries.
 */
export const recordStep = (order: ScreenOrder, screen: ScreenKey, before: ScreenStack, after: ScreenStack): ScreenOrder => {
  if (after.done === 0 && (before.done > 0 || before.undone > after.undone))
    return { done: order.done.filter(item => item.screen !== screen), undone: order.undone.filter(item => item.screen !== screen) };

  if (after.last !== null && after.last !== before.last && after.undone === 0)
    return { done: bounded([...order.done, { screen, index: after.last }], screen), undone: [] };

  return order;
};

/** The host for the next Cmd-Z or Cmd-Shift-Z, or null when that stack is empty. */
export const nextScreen = (order: ScreenOrder, redo: boolean): ScreenKey | null =>
  (redo ? order.undone : order.done).at(-1)?.screen ?? null;

/**
 * After the selected host handled a press: move its exact {screen,index} when its stacks moved; drop that
 * entry on conflict or barrier. Undo identifies it by before.last; successful redo identifies it by after.last.
 * A rejected redo consumes that screen's newest redo entry without adding it to done.
 */
export const afterPress = (order: ScreenOrder, screen: ScreenKey, redo: boolean, before: ScreenStack, after: ScreenStack): ScreenOrder => {
  if (redo) {
    if (after.undone >= before.undone) return order;
    const moved = after.last !== before.last && after.last !== null;

    const entry = moved ? order.undone.find(item => item.screen === screen && item.index === after.last)
      : [...order.undone].reverse().find(item => item.screen === screen);

    if (!entry) return order;

    return { undone: order.undone.filter(item => !sameEntry(item, entry)),
      done: moved ? bounded([...order.done, entry], screen) : order.done };
  }

  if (after.done >= before.done || before.last === null) return order;
  const entry = order.done.find(item => item.screen === screen && item.index === before.last);

  if (!entry) return order;

  return { done: order.done.filter(item => !sameEntry(item, entry)),
    undone: after.undone > before.undone ? [...order.undone, entry] : order.undone };
};

/** After undo by origin on every host: retain precisely its surviving done indexes, in global order; clear redo. */
export const afterOriginUndo = (order: ScreenOrder, remaining: Readonly<Record<ScreenKey, ReadonlyArray<number>>>): ScreenOrder => ({
  done: order.done.filter(item => Object.hasOwn(remaining, item.screen) && remaining[item.screen]?.includes(item.index)), undone: [],
});
