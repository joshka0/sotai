import { Predicate } from 'effect';
// Gate tests for one Cmd-Z order across screens (`screens.pure`), written from the failure list
// (/share/effect-folio/malleable/failure-list-m6.md, X1–X6) and the doc comments, not from the implementation.
// Each screen keeps a real undo stack (`undo.pure`); the order only sees its counts and newest log index.
import { describe, expect, it } from 'vitest';
import { afterOriginUndo, afterPress, emptyOrder, nextScreen, recordStep, type ScreenOrder, type ScreenStack } from './screens.pure';
import { emptyUndo, MAX_UNDO, observeStep, undo, undoOrigin, type UndoState } from './undo.pure';

type Ui = { value: number };

type Screen = { undo: UndoState<Ui>; ui: Ui; next: number };

type World = { order: ScreenOrder; screens: Record<string, Screen> };

const stackOf = (state: UndoState<Ui>): ScreenStack => ({ done: state.done.length, undone: state.undone.length, last: state.done.at(-1)?.index ?? null });

const fresh = (...keys: string[]): World => ({ order: emptyOrder, screens: Object.fromEntries(keys.map(key => [key, { undo: emptyUndo<Ui>(), ui: { value: 0 }, next: 0 }])) });

/** One step on one screen: a local UI change, or a barrier (a server effect). */
const step = (world: World, key: string, origin: 'person' | 'agent' = 'person', barrier = false): World => {
  const screen = world.screens[key]!;
  const after = barrier ? screen.ui : { value: screen.ui.value + 1 };
  const undoState = observeStep(screen.undo, { index: screen.next, origin, tag: barrier ? 'Saved' : 'Changed', before: screen.ui, after, effects: barrier ? ['Save'] : [] });

  return { order: recordStep(world.order, key, stackOf(screen.undo), stackOf(undoState)),
    screens: { ...world.screens, [key]: { undo: undoState, ui: after, next: screen.next + 1 } } };
};

/** Cmd-Z: the order picks the host; that host undoes; the order follows. `current` overrides the UI (a data reply). */
const press = (world: World, current?: Ui): World => {
  const key = nextScreen(world.order, false);

  if (key === null) return world;
  const screen = world.screens[key]!;
  const ui = current ?? screen.ui;
  const { state, outcome } = undo(screen.undo, ui);
  const restored = Predicate.isTagged(outcome, 'Restore') ? { ...ui, ...outcome.patch } : ui;

  return { order: afterPress(world.order, key, false, stackOf(screen.undo), stackOf(state)),
    screens: { ...world.screens, [key]: { ...screen, undo: state, ui: restored } } };
};

describe('cross-screen undo order (failure list X1–X6)', () => {
  it('X1 the newest step of any screen is the next Cmd-Z', () => {
    let world = step(fresh('sidebar', 'header'), 'header');
    world = step(world, 'sidebar');
    expect(nextScreen(world.order, false)).toBe('sidebar');
    world = step(world, 'header');
    expect(nextScreen(world.order, false)).toBe('header');
    world = press(world);
    expect(nextScreen(world.order, false)).toBe('sidebar');
    world = press(world);
    expect(nextScreen(world.order, false)).toBe('header');
  });

  it('X2 a push at MAX_UNDO entries on one screen is still recorded', () => {
    let world = fresh('sidebar', 'header');

    for (let at = 0; at < MAX_UNDO; at++) world = step(world, 'sidebar');
    world = step(world, 'header');
    expect(world.screens.sidebar!.undo.done).toHaveLength(MAX_UNDO);
    const before = stackOf(world.screens.sidebar!.undo);
    world = step(world, 'sidebar');
    expect(stackOf(world.screens.sidebar!.undo).done).toBe(before.done);
    expect(nextScreen(world.order, false)).toBe('sidebar');
    expect(world.order.done.at(-1)).toEqual({ screen: 'sidebar', index: MAX_UNDO });
    expect(world.order.done.filter(item => item.screen === 'sidebar')).toHaveLength(MAX_UNDO);
    expect(world.order.done.filter(item => item.screen === 'header')).toHaveLength(1);
  });

  it('X3 a scope reset drops only that screen from the order', () => {
    let world = step(fresh('sidebar', 'header'), 'header');
    world = step(world, 'sidebar');
    world = step(world, 'header');
    world = press(world);
    expect(world.order.undone).toEqual([{ screen: 'header', index: 1 }]);
    const header = world.screens.header!;
    const reset = { ...header, undo: emptyUndo<Ui>() };
    const order = recordStep(world.order, 'header', stackOf(header.undo), stackOf(reset.undo));
    expect(order.done).toEqual([{ screen: 'sidebar', index: 0 }]);
    expect(order.undone).toEqual([]);
    expect(nextScreen(order, false)).toBe('sidebar');
  });

  it('X4 after a barrier or a conflict the entry leaves done and does not enter undone', () => {
    let world = step(fresh('sidebar', 'header'), 'sidebar');
    world = step(world, 'header', 'person', true);
    world = press(world);
    expect(world.order.done).toEqual([{ screen: 'sidebar', index: 0 }]);
    expect(world.order.undone).toEqual([]);
    world = step(world, 'header');
    world = press(world, { value: 99 });
    expect(world.order.done).toEqual([{ screen: 'sidebar', index: 0 }]);
    expect(world.order.undone).toEqual([]);
    expect(nextScreen(world.order, false)).toBe('sidebar');
  });

  it('X5 undo by origin keeps exactly the surviving entries in order', () => {
    let world = step(fresh('a', 'b'), 'a', 'person');
    world = step(world, 'b', 'person');
    world = step(world, 'a', 'agent');

    const remaining = Object.fromEntries(Object.entries(world.screens).map(([key, screen]) =>
      [key, undoOrigin(screen.undo, 'agent', screen.ui).state.done.map(entry => entry.index)]));

    const order = afterOriginUndo(world.order, remaining);
    expect(order.done).toEqual([{ screen: 'a', index: 0 }, { screen: 'b', index: 0 }]);
    expect(order.undone).toEqual([]);
  });

  it('X6 a new step on any screen ends redo for every screen', () => {
    let world = step(fresh('sidebar', 'header'), 'sidebar');
    world = step(world, 'header');
    world = press(world);
    expect(nextScreen(world.order, true)).toBe('header');
    world = step(world, 'sidebar');
    expect(world.order.undone).toEqual([]);
    expect(nextScreen(world.order, true)).toBeNull();
  });
});
