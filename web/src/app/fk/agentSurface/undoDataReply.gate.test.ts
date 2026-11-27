import { expect, it } from 'vitest';
import { emptyUndo, observeStep, undoOrigin, type UndoState } from './undo.pure';

type Ui = { value: number; rows: string[] };
type Step = { origin: 'agent' | 'person' | 'system'; set: Partial<Ui> };

const history = (steps: ReadonlyArray<Step>) => {
  let ui: Ui = { value: 10, rows: [] };
  let state: UndoState<Ui> = emptyUndo();
  steps.forEach(({ origin, set }, index) => {
    const after = { ...ui, ...set };
    state = observeStep(state, { index, origin, tag: `Step${index}`, before: ui, after, effects: [] });
    ui = after;
  });

  return { state, ui };
};

it('U13 agent 10→11, data reply 11→15, agent 15→16: undo restores 15', () => {
  const { state, ui } = history([
    { origin: 'agent', set: { value: 11 } },
    { origin: 'system', set: { value: 15 } },
    { origin: 'agent', set: { value: 16 } },
  ]);

  expect(state.done.map(entry => entry.index)).toEqual([0, 2]);
  const result = undoOrigin(state, 'agent', ui);
  expect({ ...ui, ...result.patch }).toEqual({ value: 15, rows: [] });
});

it('U14 agent adds then removes A, data reply adds A, agent removes A: undo restores A', () => {
  const { state, ui } = history([
    { origin: 'agent', set: { rows: ['a'] } },
    { origin: 'agent', set: { rows: [] } },
    { origin: 'system', set: { rows: ['a'] } },
    { origin: 'agent', set: { rows: [] } },
  ]);

  expect(state.done.map(entry => entry.index)).toEqual([0, 1, 3]);
  const result = undoOrigin(state, 'agent', ui, new Set(['rows']));
  expect({ ...ui, ...result.patch }).toEqual({ value: 10, rows: ['a'] });
});

it('U15 agent 10→11 then 11→16 without a data reply: undo restores 10', () => {
  const { state, ui } = history([
    { origin: 'agent', set: { value: 11 } },
    { origin: 'agent', set: { value: 16 } },
  ]);

  const result = undoOrigin(state, 'agent', ui);
  expect({ ...ui, ...result.patch }).toEqual({ value: 10, rows: [] });
});

it('U16 a person ends the agent run; a current value unlike the last after is skipped', () => {
  const person = history([
    { origin: 'agent', set: { value: 11 } },
    { origin: 'person', set: { value: 12 } },
    { origin: 'agent', set: { value: 13 } },
  ]);

  const restored = undoOrigin(person.state, 'agent', person.ui);
  expect({ ...person.ui, ...restored.patch }).toEqual({ value: 12, rows: [] });
  expect(restored.skipped).toEqual([]);

  const changed = history([
    { origin: 'agent', set: { value: 11 } },
    { origin: 'person', set: { value: 12 } },
    { origin: 'agent', set: { value: 13 } },
    { origin: 'system', set: { value: 15 } },
  ]);

  const skipped = undoOrigin(changed.state, 'agent', changed.ui);
  expect(skipped.skipped).toEqual(['value']);
  expect(skipped.patch).toBeNull();
  expect({ ...changed.ui, ...skipped.patch }).toEqual({ value: 15, rows: [] });
});
