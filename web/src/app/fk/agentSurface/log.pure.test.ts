import { Predicate, Data } from 'effect';
import { describe, expect, it } from 'vitest';
import { latest, modelAt, originOf, record, startLog, toRecording, type RecordPolicy } from './log.pure';

type Model = { count: number; secret?: string };

type Msg = Data.TaggedEnum<Record<string, { value: number }>>;

const Msg = Data.taggedEnum<Msg>();

const policy: RecordPolicy<Model, Msg> = {
  screen: 'counter', scrubModel: model => ({ count: model.count }),
  scrubMessage: message => Predicate.isTagged(message, 'Set') ? message : null, personTags: new Set(['Set']),
};

const observed = (count: number, tag = 'Set', viaAgent = false) => ({
  before: { count, secret: 'private' }, at: count * 10, viaAgent, message: Msg[tag]!({ value: count + 1 }), effects: ['Save'],
});

describe('message log', () => {
  it('starts with a detached scrubbed keyframe', () => {
    const live = { count: 0, secret: 'private' };
    const log = startLog(policy, live);
    live.count = 8;
    expect(log).toEqual({ next: 0, entries: [], keyframes: [{ index: 0, model: { count: 0 } }] });
  });
  it('classifies admitted agent messages before person and system tags', () => {
    expect(originOf(policy, 'Set', true)).toBe('agent');
    expect(originOf(policy, 'Set', false)).toBe('person');
    expect(originOf(policy, 'Reply', false)).toBe('system');
  });
  it('keeps a tag and effects when a payload is denied, and supplies model context to the scrubber', () => {
    let context: Model | undefined;

    const scoped = { ...policy, scrubMessage: (_message: Msg, model?: Model) => { context = model;

 return null; } };

    const observation = observed(0, 'Secret');
    const log = record(startLog(scoped, { count: 0 }), scoped, observation);
    expect(context).toBe(observation.before);
    expect(log.entries[0]).toEqual({ index: 0, at: 0, origin: 'system', tag: 'Secret', message: null, effects: ['Save'] });
  });
  it('takes keyframes before the message and evicts complete segments without renumbering', () => {
    let log = startLog(policy, { count: 0 });

    for (let i = 0; i < 7; i++) log = record(log, policy, observed(i), { maxEntries: 4, keyframeInterval: 2 });
    expect(log.next).toBe(7);
    expect(log.entries.map(entry => entry.index)).toEqual([4, 5, 6]);
    expect(log.keyframes).toEqual([{ index: 4, model: { count: 4 } }, { index: 6, model: { count: 6 } }]);
  });
  it('replays to just before an index, skips omitted messages and rejects missing history', () => {
    let log = startLog(policy, { count: 0 });
    log = record(log, policy, observed(0));
    log = record(log, policy, observed(1, 'Secret'));
    const step = (_model: Model, message: Msg) => ({ count: message.value });
    expect(modelAt(log, step, 0)).toEqual({ count: 0 });
    expect(modelAt(log, step, 1)).toEqual({ count: 1 });
    expect(modelAt(log, step, 2)).toEqual({ count: 1 });
    expect(modelAt(log, step, -1)).toBeNull();
    expect(modelAt(log, step, 3)).toBeNull();
    expect(modelAt(log, step, 0.5)).toBeNull();
  });
  it('reads selected origins newest first with a limit', () => {
    let log = startLog(policy, { count: 0 });
    log = record(log, policy, observed(0));
    log = record(log, policy, observed(1, 'Set', true));
    log = record(log, policy, observed(2, 'Reply'));
    expect(latest(log, ['person', 'agent'], 1).map(entry => entry.index)).toEqual([1]);
    expect(latest(log, ['person'], 0)).toEqual([]);
  });
  it('exports a detached plain JSON recording with its version and screen', () => {
    const log = record(startLog(policy, { count: 0 }), policy, observed(0));
    const recording = toRecording(policy, log);
    expect(recording).toEqual({ version: 1, screen: 'counter', log });
    expect(recording.log).not.toBe(log);
    expect(JSON.stringify(recording)).not.toContain('private');
  });
});
