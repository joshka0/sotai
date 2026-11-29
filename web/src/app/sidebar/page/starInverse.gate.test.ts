import { describe, expect, it } from 'vitest';
import { observe, pressUndo, startHost } from '../../fk/agentSurface/host.pure';
import { fixtureModel, fixtureServe } from './agentFixture';
import { sidebarHostConfig } from './agentForm';
import { Message } from './message';
import type { Model } from './model';
import { update } from './update';

const config = sidebarHostConfig();
const toggle = (id = 'p-start', kind: 'page' | 'space' = 'page') => Message.ToggledStar({ kind, id });
const recorded = (model: Model, message: Message, viaAgent = true) => {
  const result = update(model, message);
  const host = observe(config, startHost(config, model), {
    at: 0, viaAgent, message, before: model, after: result.model,
    effects: config.surface.effects?.(model, message) ?? [],
  });
  return { host, pending: result.model, model: fixtureServe(result.model, result.commands ?? []) };
};

describe('star inverse gate', () => {
  it('I1 Cmd-Z inverts a person or agent star only while its server fact still matches', () => {
    for (const viaAgent of [false, true]) {
      for (const message of [toggle(), toggle('p-roadmap'), toggle('one', 'space')]) {
        const state = recorded(fixtureModel(), message, viaAgent);
        expect(state.host.undo.done.at(-1)).toMatchObject({
          kind: 'inverse', origin: viaAgent ? 'agent' : 'person',
          before: { [`star:${message.kind}:${message.id}`]: message.id === 'p-roadmap' },
          after: { [`star:${message.kind}:${message.id}`]: message.id !== 'p-roadmap' },
        });
        const sent = pressUndo(config, state.host, state.model, false);
        expect(sent.followUps).toEqual([message]);
        expect(sent.restore).toBeNull();
        expect(sent.host.notice?.key).toBe('agentSurface.undo.sent');
        for (const stale of [state.pending, fixtureModel()]) {
          const skipped = pressUndo(config, state.host, stale, false);
          expect(skipped.followUps).toEqual([]);
          expect(skipped.restore).toBeNull();
          expect(skipped.host.notice?.key).toBe('agentSurface.undo.conflict');
          expect(skipped.host.undo).toEqual({ done: [], undone: [] });
        }
      }
    }
  });

  it('I3 the inverse uses the original star server command with the opposite write', () => {
    const original = fixtureModel();
    const state = recorded(original, toggle());
    const sent = pressUndo(config, state.host, state.model, false);
    expect(sent.followUps).toEqual([toggle()]);
    const message = sent.followUps[0];
    if (!message) throw new Error('star inverse was not dispatched');
    const inverse = update(state.model, message);
    expect(inverse.commands?.map(command => ({ name: command.name, args: command.args }))).toEqual([
      { name: 'SidebarToggleStar', args: { kind: 'page', id: 'p-start', starred: false } },
    ]);
    expect(inverse.model.stars).toEqual(state.model.stars);
    expect(fixtureServe(inverse.model, inverse.commands ?? []).stars).toEqual(original.stars);
  });

  it('I9 a missing inverse stays a barrier; unknown pages and changed spaces are never inverted', () => {
    const known = recorded(fixtureModel(), toggle());
    expect(pressUndo(config, known.host, known.model, false).followUps).toEqual([toggle()]);
    const missing = recorded(fixtureModel(), toggle('page-gone'));
    const skipped = pressUndo(config, missing.host, missing.model, false);
    expect(missing.host.undo.done.at(-1)?.kind).toBe('barrier');
    expect(skipped.followUps).toEqual([]);
    expect(skipped.host.notice?.key).toBe('agentSurface.undo.barrier');
    const next = update(known.model, Message.Synced({ context: { ...known.model.context, space: 'other' } })).model;
    const switched = observe(config, known.host, {
      at: 1, viaAgent: false, message: Message.Synced({ context: next.context }),
      before: known.model, after: next, effects: [],
    });
    expect(switched.undo).toEqual({ done: [], undone: [] });
    expect(pressUndo(config, switched, next, false).followUps).toEqual([]);
  });
});
