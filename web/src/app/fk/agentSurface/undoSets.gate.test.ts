import { expect, it } from 'vitest';
import { emptyUndo, observeStep, undo, undoOrigin, type UndoState } from './undo.pure';

type Ui = { rows: string[]; order: string[] };

type Step = { origin: 'agent' | 'person' | 'system'; rows?: string[]; order?: string[]; effects?: string[] };

const sets = new Set(['rows']);

const history = (steps: Step[], initial: Ui = { rows: [], order: ['first', 'second'] }) => {
  let ui = initial;
  let state: UndoState<Ui> = emptyUndo();
  steps.forEach(({ origin, effects = [], ...patch }, index) => {
    const after = { ...ui, ...patch };
    state = observeStep(state, { index, origin, effects, tag: `Step${index}`, before: ui, after });
    ui = after;
  });

  return { ui, state };
};

const run = (steps: Step[], initial?: Ui) => {
  const { ui, state } = history(steps, initial);
  const result = undoOrigin(state, 'agent', ui, sets);

  return { ...result, ui: { ...ui, ...result.patch } };
};

it('U1 agent opens A then person opens B: only B stays open', () => {
  expect(run([{ origin: 'agent', rows: ['a'] }, { origin: 'person', rows: ['a', 'b'] }]).ui.rows).toEqual(['b']);
});

it('U2 person opens A then agent opens B: only A stays open', () => {
  expect(run([{ origin: 'person', rows: ['a'] }, { origin: 'agent', rows: ['a', 'b'] }]).ui.rows).toEqual(['a']);
});

it('U3 person closes A after agent opens it: A stays closed', () => {
  const result = run([{ origin: 'agent', rows: ['a'] }, { origin: 'person', rows: [] }]);
  expect(result.ui.rows).toEqual([]);
  expect(result.skipped).toEqual([]);
});

it('U4 agent closes a row the person opened: the row reopens', () => {
  expect(run([{ origin: 'person', rows: ['a'] }, { origin: 'agent', rows: [] }]).ui.rows).toEqual(['a']);
});

it('U5 repeated agent open close open restores the state before the run', () => {
  const result = run([{ origin: 'agent', rows: ['a'] }, { origin: 'agent', rows: [] }, { origin: 'agent', rows: ['a'] }]);
  expect(result.ui.rows).toEqual([]);
  expect(result.undone).toBe(3);
});

it('U6 system changes membership after the agent: skip that row and name the field', () => {
  const result = run([{ origin: 'agent', rows: ['a', 'b'] }, { origin: 'system', rows: ['b', 'server'] }]);
  expect(result.ui.rows).toEqual(['server']);
  expect(result.skipped).toEqual(['rows']);
  expect(result.state.done).toEqual([]);
});

it('U7 ordered lists retain whole-value undo and their exact order', () => {
  const initial = { rows: [], order: ['z', 'a', 'm'] };
  expect(run([{ origin: 'agent', order: ['m', 'z', 'a'] }], initial).ui.order).toEqual(['z', 'a', 'm']);
  expect(run([{ origin: 'agent', order: ['m', 'z', 'a'] }, { origin: 'person', order: ['a', 'm', 'z'] }], initial).ui.order).toEqual(['a', 'm', 'z']);
});

it('U8 surviving rows keep their order and restored rows occur once', () => {
  const initial = { rows: ['a', 'b', 'c'], order: [] };
  expect(run([{ origin: 'agent', rows: ['c'] }, { origin: 'system', rows: ['d', 'c'] }], initial).ui.rows).toEqual(['d', 'c', 'a', 'b']);
  const result = run([{ origin: 'agent', rows: ['c'] }, { origin: 'system', rows: ['b', 'd', 'c'] }], initial);
  expect(result.ui.rows).toEqual(['b', 'd', 'c', 'a']);
  expect(new Set(result.ui.rows).size).toBe(result.ui.rows.length);
});

it('U9 no agent entry preserves state and redo; removing agent entries clears redo', () => {
  const person = history([{ origin: 'person', rows: ['p'] }]);
  const redone = undo(person.state, person.ui);
  const untouched = undoOrigin(redone.state, 'agent', { ...person.ui, rows: [] }, sets);
  expect(untouched.state).toBe(redone.state);
  expect(untouched.patch).toBeNull();
  expect(untouched.state.undone).toHaveLength(1);
  const mixed = history([{ origin: 'agent', rows: ['a'] }, { origin: 'person', order: ['second', 'first'] }]);
  const popped = undo(mixed.state, mixed.ui);
  expect(popped.state.undone).toHaveLength(1);
  const removed = undoOrigin(popped.state, 'agent', { ...mixed.ui, order: ['first', 'second'] }, sets);
  expect(removed.state.undone).toEqual([]);
  expect(removed.patch).toEqual({ rows: [] });
});

it('U10 person entries stay in order and every agent local and barrier is counted', () => {
  const { state, ui } = history([
    { origin: 'person', rows: ['p'] }, { origin: 'agent', rows: ['p', 'a'] },
    { origin: 'agent', effects: ['SaveIcon'] }, { origin: 'person', order: ['second', 'first'] },
    { origin: 'agent', rows: ['p', 'a', 'b'] }, { origin: 'agent', effects: ['SaveStar'] },
  ]);

  const result = undoOrigin(state, 'agent', ui, sets);
  expect(result.state.done).toEqual([state.done[0], state.done[3]]);
  expect(result.undone).toBe(2);
  expect(result.kept).toBe(2);
  expect(result.patch).toEqual({ rows: ['p'] });
});
