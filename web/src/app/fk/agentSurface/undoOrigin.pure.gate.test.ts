// Gate tests for `undoOrigin` (undo by origin), written from the failure list (O1–O8), not from the implementation.
import { describe, expect, it } from 'vitest';
import { emptyUndo, observeStep, undo, undoOrigin, type UndoState } from './undo.pure';

type Ui = { menu: string | null; rows: string[]; layout: string };

const initial: Ui = { menu: null, rows: [], layout: 'comfortable' };

type Origin = 'person' | 'agent' | 'system';

/** Feeds steps in order; each changes some fields of the UI. Returns the history and the UI now. */
const history = (steps: ReadonlyArray<{ origin: Origin; set: Partial<Ui>; effects?: string[] }>, start: Ui = initial) => {
  let state: UndoState<Ui> = emptyUndo<Ui>();
  let ui = start;
  steps.forEach((step, index) => {
    const after = { ...ui, ...step.set };
    state = observeStep(state, { index, origin: step.origin, tag: `Step${index}`, before: ui, after, effects: step.effects ?? [] });
    ui = after;
  });

  return { state, ui };
};

describe('undo by origin gate', () => {
  it('O1: undoing the agent keeps every person entry, in order', () => {
    const { state, ui } = history([
      { origin: 'person', set: { layout: 'compact' } },
      { origin: 'agent', set: { menu: 'row' } },
      { origin: 'person', set: { rows: ['a'] } },
      { origin: 'agent', set: { rows: ['a', 'b'] } },
    ]);

    const result = undoOrigin(state, 'agent', ui);
    expect(result.state.done.map(entry => [entry.origin, entry.tag])).toEqual([['person', 'Step0'], ['person', 'Step2']]);
    expect(result.undone).toBe(2);
    expect(result.patch).toEqual({ menu: null, rows: ['a'] });
  });

  it('O2: a field the person changed after the agent keeps the person\'s value', () => {
    const { state, ui } = history([
      { origin: 'agent', set: { menu: 'agent-menu' } },
      { origin: 'person', set: { menu: 'person-menu' } },
    ]);

    const result = undoOrigin(state, 'agent', ui);
    expect(result.patch?.menu).toBeUndefined();
    expect(result.patch).toBeNull();
    expect(result.skipped).toEqual([]);
  });

  it('O3: agent A→B then B→C on one field goes back to A', () => {
    const { state, ui } = history([
      { origin: 'agent', set: { layout: 'B' } },
      { origin: 'agent', set: { layout: 'C' } },
    ]);

    expect(undoOrigin(state, 'agent', ui).patch).toEqual({ layout: 'comfortable' });
  });

  it('O4: agent, person, agent on one field goes back to the person\'s value, not past it', () => {
    const { state, ui } = history([
      { origin: 'agent', set: { layout: 'B' } },
      { origin: 'person', set: { layout: 'C' } },
      { origin: 'agent', set: { layout: 'D' } },
    ]);

    const result = undoOrigin(state, 'agent', ui);
    expect(result.patch).toEqual({ layout: 'C' });
    expect(result.state.done.map(entry => entry.origin)).toEqual(['person']);
  });

  it('O5: a field changed since the agent\'s last step (a data reply) is listed in skipped, not overwritten', () => {
    const { state, ui } = history([
      { origin: 'agent', set: { rows: ['a'] } },
      { origin: 'agent', set: { menu: 'row' } },
      { origin: 'system', set: { rows: ['a', 'from-server'] } },
    ]);

    expect(ui.rows).toEqual(['a', 'from-server']);
    const result = undoOrigin(state, 'agent', ui);
    expect(result.skipped).toEqual(['rows']);
    expect(result.patch).toEqual({ menu: null });
    expect(Object.hasOwn(result.patch ?? {}, 'rows')).toBe(false);
  });

  it('O6: agent barrier steps are counted in kept, never as undone', () => {
    const { state, ui } = history([
      { origin: 'agent', set: { menu: 'row' } },
      { origin: 'agent', set: {}, effects: ['SaveStar'] },
      { origin: 'agent', set: { layout: 'compact' }, effects: ['RenamePage'] },
      { origin: 'person', set: {}, effects: ['DeletePage'] },
    ]);

    const result = undoOrigin(state, 'agent', ui);
    expect(result.kept).toBe(2);
    expect(result.undone).toBe(1);
    expect(result.patch).toEqual({ menu: null });
    expect(result.state.done.map(entry => [entry.origin, entry.kind])).toEqual([['person', 'barrier']]);
  });

  it('O7: undo by origin empties the redo stack', () => {
    const built = history([
      { origin: 'agent', set: { menu: 'row' } },
      { origin: 'person', set: { layout: 'compact' } },
    ]);

    const undone = undo(built.state, built.ui);
    expect(undone.state.undone).toHaveLength(1);
    const result = undoOrigin(undone.state, 'agent', { ...built.ui, layout: 'comfortable' });
    expect(result.state.undone).toEqual([]);
  });

  it('O8: no agent entries: no patch, nothing undone, the stack stays as it was', () => {
    const { state, ui } = history([
      { origin: 'person', set: { menu: 'row' } },
      { origin: 'person', set: {}, effects: ['SaveStar'] },
    ]);

    const result = undoOrigin(state, 'agent', ui);
    expect(result.patch).toBeNull();
    expect(result).toMatchObject({ undone: 0, kept: 0, skipped: [] });
    expect(result.state).toEqual(state);
    const empty = undoOrigin(emptyUndo<Ui>(), 'agent', ui);
    expect(empty.patch).toBeNull();
    expect(empty.state).toEqual(emptyUndo<Ui>());

    // Decided 2026-11-14 (undo.pure.ts doc comment): with no entry of the origin, the redo stack is kept too.
    const built = history([
      { origin: 'person', set: { menu: 'row' } },
      { origin: 'person', set: { layout: 'compact' } },
    ]);

    const undone = undo(built.state, built.ui);
    expect(undone.state.undone).toHaveLength(1);
    const withRedo = undoOrigin(undone.state, 'agent', { ...built.ui, layout: 'comfortable' });
    expect(withRedo.patch).toBeNull();
    expect(withRedo).toMatchObject({ undone: 0, kept: 0, skipped: [] });
    expect(withRedo.state).toEqual(undone.state);
  });
});
