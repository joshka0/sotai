import { type Schema } from 'effect';
import { describe, expect, it } from 'vitest';
import { UndoOutcome, emptyUndo, MAX_UNDO, observeStep, redo, undo, type UndoState } from './undo.pure';

type Ui = { menu: string | null; rows: string[]; nested: Record<string, Schema.Json> };

const initial: Ui = { menu: null, rows: [], nested: {} };

const action = (before: Ui, after: Ui, origin: 'person' | 'agent' | 'system' = 'person', effects: string[] = []) =>
  ({ index: 0, tag: 'Toggle', origin, before, after, effects });

describe('UI undo', () => {
  it('ignores system messages and actions without UI changes or server effects', () => {
    const state = emptyUndo<Ui>();
    expect(observeStep(state, action(initial, { ...initial, menu: 'row' }, 'system'))).toBe(state);
    expect(observeStep(state, action(initial, initial))).toBe(state);
    expect(undo(state, initial).outcome).toEqual(UndoOutcome.Nothing());
    expect(redo(state, initial).outcome).toEqual(UndoOutcome.Nothing());
  });
  it('undoes and redoes only changed fields, preserving unrelated system changes', () => {
    const changed = { ...initial, menu: 'row' };
    const state = observeStep(emptyUndo<Ui>(), action(initial, changed, 'agent'));
    const undone = undo(state, { ...changed, rows: ['new-data'] });
    {
      const actual = undone.outcome;

      expect(actual).toHaveProperty('_tag', 'Restore');
      expect(actual).toMatchObject({ patch: { menu: null }, entry: { origin: 'agent' } });
    }

    const redone = redo(undone.state, { ...initial, rows: ['new-data'] });
    {
      const actual = redone.outcome;

      expect(actual).toHaveProperty('_tag', 'Restore');
      expect(actual).toMatchObject({ patch: { menu: 'row' } });
    }

    expect(redone.state.undone).toEqual([]);
  });
  it('compares nested values with canonical JSON', () => {
    const before = { ...initial, nested: { b: { y: 2, x: 1 }, a: 0 } };
    const same = { ...initial, nested: { a: 0, b: { x: 1, y: 2 } } };
    const state = emptyUndo<Ui>();
    expect(observeStep(state, action(before, same))).toBe(state);
    const changed = { ...initial, nested: { b: 2, a: 1 } };
    const entry = observeStep(state, action(before, changed));
    expect(undo(entry, { ...changed, nested: { a: 1, b: 2 } }).outcome._tag).toBe('Restore');
  });
  it('drops a server barrier and lets the next undo reach an earlier local action', () => {
    const changed = { ...initial, menu: 'row' };
    const local = observeStep(emptyUndo<Ui>(), action(initial, changed));
    const state = observeStep(local, action(changed, { ...changed, menu: null }, 'person', ['Delete']));
    expect(state.done.at(-1)).toMatchObject({ kind: 'barrier', before: {}, after: {} });
    const blocked = undo(state, changed);
    expect(blocked.outcome._tag).toBe('Barrier');
    expect(blocked.state.undone).toEqual([]);
    expect(undo(blocked.state, changed).outcome._tag).toBe('Restore');
  });
  it('drops conflicting undo and redo entries without a patch', () => {
    const changed = { ...initial, menu: 'row' };
    const state = observeStep(emptyUndo<Ui>(), action(initial, changed));
    {
      const actual = undo(state, initial).outcome;

      expect(actual).toHaveProperty('_tag', 'Conflict');
      expect(actual).toMatchObject({ fields: ['menu'] });
    }

    const undone = undo(state, changed);
    const conflicted = redo(undone.state, changed);
    {
      const actual = conflicted.outcome;

      expect(actual).toHaveProperty('_tag', 'Conflict');
      expect(actual).toMatchObject({ fields: ['menu'] });
    }

    expect(conflicted.state.undone).toEqual([]);
  });
  it('clears redo on a new action and bounds the history', () => {
    const changed = { ...initial, menu: 'row' };
    const state = observeStep(emptyUndo<Ui>(), action(initial, changed));
    const undone = undo(state, changed);
    expect(observeStep(undone.state, action(initial, changed)).undone).toEqual([]);
    let bounded: UndoState<Ui> = emptyUndo();

    for (let i = 0; i <= MAX_UNDO; i++) bounded = observeStep(bounded, { ...action(initial, changed), index: i });
    expect(bounded.done).toHaveLength(MAX_UNDO);
    expect(bounded.done[0]!.index).toBe(1);
  });
});
