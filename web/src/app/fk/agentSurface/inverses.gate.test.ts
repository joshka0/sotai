import { Schema } from 'effect';
import { describe, expect, it } from 'vitest';
import { fixtureModel, fixtureServe } from '../../sidebar/page/agentFixture';
import { sidebarHostConfig } from '../../sidebar/page/agentForm';
import { Message } from '../../sidebar/page/message';
import type { Model } from '../../sidebar/page/model';
import { update } from '../../sidebar/page/update';
import { observe, pressUndo, startHost, undoAgent } from './host.pure';
import { UndoOutcome, emptyUndo, observeStep, redo, undo, undoOrigin, type UiState, type UndoState } from './undo.pure';

const config = sidebarHostConfig();
type Host = ReturnType<typeof start>['host'];
const start = () => {
  const model = fixtureModel();
  return { model, host: startHost(config, model) };
};
const take = (state: { model: Model; host: Host }, message: Message, viaAgent = false, asSystem = false) => {
  const result = update(state.model, message);
  return { model: fixtureServe(result.model, result.commands ?? []), host: observe(config, state.host, {
    at: state.host.log.next, viaAgent, asSystem, message, before: state.model, after: result.model,
    effects: config.surface.effects?.(state.model, message) ?? [],
  }) };
};
const star = (id = 'p-start') => Message.ToggledStar({ kind: 'page', id });

const Write = Schema.TaggedStruct('Write', { key: Schema.String, value: Schema.Json });
const write = (key: string, value: Schema.Json) => Write.make({ key, value });

const inverseStep = (
  state: UndoState<UiState>, index: number, key: string, before: Schema.Json, after: Schema.Json,
  origin: 'person' | 'agent' = 'agent',
) => {
  const step = {
    index, origin, tag: 'ServerWrite', before: { menu: 'open' }, after: { menu: 'closed' }, effects: ['ServerWrite'],
    inverse: { before: { [key]: before, unchanged: 'same' }, after: { [key]: after, unchanged: 'same' },
      undo: write(key, before), redo: write(key, after) },
  };
  return observeStep(state, step);
};

describe('server inverse host and history gate', () => {
  it('I4 a refused inverse is only reported as sent; redo conflicts while the server fact stayed unchanged', () => {
    const state = take(start(), star(), true);
    const sent = pressUndo(config, state.host, state.model, false);
    expect(sent.followUps).toEqual([star()]);
    expect(sent.host.notice).toEqual({ key: 'agentSurface.undo.sent' });
    expect(sent.host.undo.done).toEqual([]);
    expect(sent.host.undo.undone).toHaveLength(1);
    // A refusal gives no GotStars reply: the fact still equals the original step's after value.
    const refused = pressUndo(config, sent.host, state.model, true);
    expect(refused.followUps).toEqual([]);
    expect(refused.restore).toBeNull();
    expect(refused.host.notice?.key).toBe('agentSurface.undo.conflict');
    expect(refused.host.undo).toEqual({ done: [], undone: [] });
  });

  it('I5 applying the inverse as host records system and creates no undo entry', () => {
    for (const viaAgent of [false, true]) {
      const state = take(start(), star(), viaAgent);
      const sent = pressUndo(config, state.host, state.model, false);
      expect(sent.followUps).toEqual([star()]);
      const message = sent.followUps[0];
      if (!message) throw new Error('host did not dispatch the inverse');
      const applied = take({ host: sent.host, model: state.model }, message, false, true);
      expect(applied.host.log.entries.at(-1)).toMatchObject({ origin: 'system', tag: 'ToggledStar', effects: ['SidebarToggleStar'] });
      expect(applied.host.undo).toEqual(sent.host.undo);
      expect(applied.host.notice).toEqual(sent.host.notice);
      expect(applied.model.stars?.pages).not.toContain('p-start');
    }
  });

  it('I6 successive Cmd-Z moves to the next entry rather than repeating or skipping an inverse', () => {
    let state: UndoState<UiState> = emptyUndo();
    state = inverseStep(state, 0, 'star:page:a', false, true);
    state = observeStep(state, { index: 1, origin: 'person', tag: 'Menu', before: { menu: 'closed' }, after: { menu: 'open' }, effects: [] });
    state = inverseStep(state, 2, 'icon:b', null, '🧭', 'person');
    const current = { menu: 'open', 'star:page:a': true, 'icon:b': '🧭' };
    const first = undo(state, current);
    expect(first.outcome).toMatchObject(UndoOutcome.Invert({ entry: expect.objectContaining({ index: 2 }), message: write('icon:b', null) }));
    expect(first.state.done.map(entry => entry.index)).toEqual([0, 1]);
    expect(first.state.undone.map(entry => entry.index)).toEqual([2]);
    const second = undo(first.state, { ...current, 'icon:b': null });
    expect(second.outcome).toMatchObject(UndoOutcome.Restore({ entry: expect.objectContaining({ index: 1 }), patch: { menu: 'closed' } }));
    const third = undo(second.state, { ...current, menu: 'closed', 'icon:b': null });
    expect(third.outcome).toMatchObject(UndoOutcome.Invert({ entry: expect.objectContaining({ index: 0 }), message: write('star:page:a', false) }));
    expect(third.state.done).toEqual([]);
    expect(third.state.undone.map(entry => entry.index)).toEqual([2, 1, 0]);
  });

  it('I7 redo re-applies the original server write only while the inverse fact still matches', () => {
    const state = take(start(), star(), true);
    const sent = pressUndo(config, state.host, state.model, false);
    expect(sent.followUps).toEqual([star()]);
    const message = sent.followUps[0];
    if (!message) throw new Error('inverse was not dispatched');
    const applied = take({ host: sent.host, model: state.model }, message, false, true);
    const redone = pressUndo(config, applied.host, applied.model, true);
    expect(redone.followUps).toEqual([star()]);
    expect(redone.host.notice?.key).toBe('agentSurface.undo.sent');
    const replayed = take({ host: redone.host, model: applied.model }, star(), false, true);
    expect(replayed.model.stars?.pages).toContain('p-start');
    const conflicting = pressUndo(config, applied.host, state.model, true);
    expect(conflicting.followUps).toEqual([]);
    expect(conflicting.host.notice?.key).toBe('agentSurface.undo.conflict');
    expect(conflicting.host.undo).toEqual({ done: [], undone: [] });
    const pure = inverseStep(emptyUndo(), 0, 'icon:p', '📚', '🧭');
    const undone = undo(pure, { 'icon:p': '🧭' });
    expect(redo(undone.state, { 'icon:p': '📚' }).outcome).toMatchObject(UndoOutcome.Invert({ entry: expect.anything(), message: write('icon:p', '🧭') }));
    expect(redo(undone.state, { 'icon:p': '🌳' }).outcome).toMatchObject(UndoOutcome.Conflict({ entry: expect.anything(), fields: ['icon:p'] }));
  });

  it('I8 undo-the-agent inverts star and icon runs, keeps other server writes, and respects person and data boundaries', () => {
    const starKey = 'star:page:a', iconKey = 'icon:b';
    let state = inverseStep(emptyUndo(), 0, starKey, false, true);
    state = inverseStep(state, 1, iconKey, null, '📚');
    state = inverseStep(state, 2, iconKey, '📚', '🧭');
    for (const [index, tag] of [[3, 'Rename'], [4, 'Delete'], [5, 'Import']] as const)
      state = observeStep(state, { index, origin: 'agent', tag, before: {}, after: {}, effects: [tag] });
    expect(state.done[0]).toMatchObject({ kind: 'inverse', before: { [starKey]: false }, after: { [starKey]: true } });
    expect(state.done[0]?.before).not.toHaveProperty('unchanged');
    expect(state.done[0]?.before).not.toHaveProperty('menu');
    const result = undoOrigin(state, 'agent', { [starKey]: true, [iconKey]: '🧭' });
    expect(result).toMatchObject({ undone: 3, kept: 3, patch: null, skipped: [], state: { done: [], undone: [] } });
    expect(result.inverses).toEqual([write(iconKey, '📚'), write(iconKey, null), write(starKey, false)]);

    let boundary = inverseStep(emptyUndo(), 0, iconKey, null, '📚');
    boundary = inverseStep(boundary, 1, iconKey, 'server-value', '🧭');
    expect(undoOrigin(boundary, 'agent', { [iconKey]: '🧭' }).inverses).toEqual([write(iconKey, 'server-value')]);
    const stale = undoOrigin(boundary, 'agent', { [iconKey]: 'newer-server-value' });
    expect(stale.inverses).toEqual([]);
    expect(stale.skipped).toEqual([iconKey]);
    boundary = inverseStep(boundary, 2, iconKey, '🧭', 'person-value', 'person');
    const person = undoOrigin(boundary, 'agent', { [iconKey]: 'person-value' });
    expect(person.inverses).toEqual([]);
    expect(person.state.done.map(entry => entry.index)).toEqual([2]);
    boundary = inverseStep(boundary, 3, iconKey, 'person-value', 'agent-value');
    expect(undoOrigin(boundary, 'agent', { [iconKey]: 'agent-value' }).inverses).toEqual([write(iconKey, 'person-value')]);

    const hostState = take(take(start(), star(), true), star('p-style'), true);
    const hostResult = undoAgent(config, hostState.host, hostState.model);
    expect(hostResult.followUps).toEqual([star('p-style'), star()]);
    expect(hostResult.restore).toBeNull();
    expect(hostResult.host.notice).toEqual({ key: 'agentSurface.undo.agentUndone', values: { count: 2, kept: 0 } });
  });
});
