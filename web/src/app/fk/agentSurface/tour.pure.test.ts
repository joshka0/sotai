import { Schema, Predicate, Match, Data } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { describe, expect, it } from 'vitest';
import { advance, cancelTour, checkPlan, highlightSelector, MAX_SAY, MAX_STEPS, messageKey, personStepList, startTour, stepAvailable, tagKey, type PlanInput, type TourPolicy } from './tour.pure';

const Message = defineMessageUnion({ Open: {}, OtherOpen: {}, Typed: { value: Schema.String }, Submit: {}, Admin: {}, Reply: {} });

type Msg = typeof Message.Type;

type Model = { open: boolean; value: string; submitted: boolean };

const initial: Model = { open: false, value: '', submitted: false };

const policy: TourPolicy<Model, Msg> = {
  surface: { screen: 'form', view: model => ({ open: model.open, value: model.value, submitted: model.submitted }),
    exposures: {
      Open: { variant: Message.Open, description: 'Open' },
      Typed: { variant: Message.Typed, description: 'Typed', offered: model => model.open ? null : 'open the form first' },
      Admin: { variant: Message.Admin, description: 'Admin', allowed: () => false },
    },
    effects: (_model, message) => Predicate.isTagged(message, 'Submit') ? ['Save'] : [],
  },
  personSteps: { Submit: { variant: Message.Submit, description: 'Confirm', offered: model => model.open ? null : 'no form' } },
  typing: { Typed: message => Predicate.isTagged(message, 'Typed') ? message.value : '' },
  step: (model, message) => Match.value(message).pipe(
    Match.tag('Open', 'OtherOpen', () => ({ ...model, open: true })),
    Match.tag('Typed', message => ({ ...model, value: message.value })),
    Match.tag('Submit', () => ({ ...model, submitted: true })),
    Match.orElse(() => model),
  ),
};

type CanonicalMessage = Data.TaggedEnum<{
  Open: { popup: Data.TaggedEnum<{ Menu: { z: number; a: ReadonlyArray<{ x: number; y: number }> } }> };
}>;

const CanonicalMessage = Data.taggedEnum<CanonicalMessage>();

const CanonicalMenu = Data.taggedEnum<CanonicalMessage['popup']>();

const input: PlanInput = { question: 'How do I save?', steps: [
  { tool: 'form.Open', say: ' Open the form. ' },
  { tool: 'form.Typed', args: { value: 'Example' }, say: 'Type Example.' },
  { tool: 'form.Submit', say: 'Confirm.' },
] };

const plan = () => { const result = checkPlan(policy, initial, input);

 if (!result.ok) throw new Error(JSON.stringify(result));

 return result.plan; };

describe('guided tours', () => {
  it('lists every person step with the policy screen and its description', () => {
    expect(personStepList(policy)).toEqual([{ tool: 'form.Submit', description: 'Confirm' }]);
    expect(personStepList({ ...policy, surface: { ...policy.surface, screen: 'other' },
      personSteps: { ...policy.personSteps, Admin: { variant: Message.Admin, description: 'Approve by hand' } } }))
      .toEqual([{ tool: 'other.Submit', description: 'Confirm' }, { tool: 'other.Admin', description: 'Approve by hand' }]);
    expect(personStepList({ ...policy, personSteps: {} })).toEqual([]);
  });
  it('keys messages with canonical nested JSON and preserves nested tags', () => {
    const first = CanonicalMessage.Open({ popup: CanonicalMenu.Menu({ z: 1, a: [{ y: 2, x: 3 }] }) });
    const second = CanonicalMessage.Open({ popup: CanonicalMenu.Menu({ a: [{ x: 3, y: 2 }], z: 1 }) });
    expect(messageKey('form', first)).toBe(messageKey('form', second));
    expect(messageKey('form', first)).toBe('form.Open:{"popup":{"_tag":"Menu","a":[{"x":3,"y":2}],"z":1}}');
    expect(messageKey('form', Message.Open())).toBe('form.Open');
    expect(tagKey('form', 'Typed')).toBe('form.Typed');
  });
  it('checks sequentially, includes person confirmations and previews typing and effects without dispatch', () => {
    const checked = plan();
    expect(checked.steps[0]!.say).toBe('Open the form.');
    expect(checked.steps[1]).toMatchObject({ type: 'Example', effects: [] });
    expect(checked.steps[2]).toMatchObject({ message: Message.Submit(), type: null, effects: ['Save'] });
    expect(initial).toEqual({ open: false, value: '', submitted: false });
  });
  it('returns the projected dry-run end view or the view before a failing step without changing the live model', () => {
    const live = { ...initial, secret: 'private' };
    const completed = checkPlan(policy, live, input);
    expect(completed).toMatchObject({ ok: true, view: { open: true, value: 'Example', submitted: true } });
    const opened = { question: input.question, steps: [input.steps[0]!] };
    expect(checkPlan(policy, live, opened)).toMatchObject({ ok: true, view: { open: true, value: '', submitted: false } });

    for (const next of [{ tool: 'form.Reply', say: 'Reply.' }, { tool: 'form.Typed', say: ' ' }]) {
      expect(checkPlan(policy, live, { ...opened, steps: [...opened.steps, next] }))
        .toMatchObject({ ok: false, at: 1, view: { open: true, value: '', submitted: false } });
    }

    expect(checkPlan(policy, live, { question: input.question, steps: [] }))
      .toMatchObject({ ok: false, at: -1, view: initial });
    expect(completed.view).not.toHaveProperty('secret');
    expect(live).toEqual({ ...initial, secret: 'private' });
  });
  it('rejects malformed plans and empty instructions and caps displayed text', () => {
    expect(checkPlan(policy, initial, { question: '', steps: [] })).toMatchObject({ ok: false, at: -1, refusal: { code: 'invalid' } });
    expect(checkPlan(policy, initial, { question: '', steps: Array(MAX_STEPS + 1).fill(input.steps[0]) })).toMatchObject({ ok: false, at: -1 });
    expect(checkPlan(policy, initial, { question: '', steps: [{ tool: 'form.Open', say: '  ' }] })).toMatchObject({ ok: false, at: 0, refusal: { code: 'invalid' } });
    const result = checkPlan(policy, initial, { question: '', steps: [{ tool: 'form.Open', say: 'x'.repeat(MAX_SAY + 1) }] });
    expect(result.ok && result.plan.steps[0]!.say.length).toBe(MAX_SAY);
  });
  it.each([
    ['form.Reply', {}, 'hidden'], ['form.Admin', {}, 'forbidden'], ['form.Typed', { value: 'x' }, 'unavailable'],
    ['form.Submit', { extra: true }, 'invalid'], ['form.Submit', Message.Open(), 'invalid'], ['form.Submit', [], 'invalid'],
    ['form.Submit', {}, 'unavailable'],
  ])('refuses %s with %j as %s', (tool, args, code) => {
    expect(checkPlan(policy, initial, { question: '', steps: [{ tool, args, say: 'Do it.' }] })).toMatchObject({ ok: false, at: 0, refusal: { code } });
  });
  it('reports a later invalid step at its own position', () => {
    expect(checkPlan(policy, initial, { ...input, steps: [input.steps[0]!, { tool: 'form.Reply', say: 'Reply.' }] })).toMatchObject({ ok: false, at: 1 });
  });
  it('advances on a different person message with the same outcome, then completes', () => {
    let state = startTour(plan());
    const after = policy.step(initial, Message.OtherOpen());

    for (const origin of ['agent', 'system'] as const) expect(advance(policy, state, { origin, message: Message.OtherOpen(), before: initial, after })).toBe(state);
    expect(advance(policy, state, { origin: 'person', message: Message.Reply(), before: initial, after: initial })).toBe(state);
    state = advance(policy, state, { origin: 'person', message: Message.OtherOpen(), before: initial, after });
    expect(state.at).toBe(1);
    const typed = policy.step(after, Message.Typed({ value: 'Example' }));
    state = advance(policy, state, { origin: 'person', message: Message.Typed({ value: 'Example' }), before: after, after: typed });
    state = advance(policy, state, { origin: 'person', message: Message.Submit(), before: typed, after: policy.step(typed, Message.Submit()) });
    expect(state).toMatchObject({ status: 'done', at: 3 });
    expect(advance(policy, state, { origin: 'person', message: Message.OtherOpen(), before: initial, after })).toBe(state);
  });
  it('compares view outcomes canonically at every depth', () => {
    const reordered = { ...policy, surface: { ...policy.surface, view: (model: Model) => ({ open: model.open,
      nested: model.value ? { a: 1, b: 2 } : { b: 2, a: 1 } }) } };

    expect(advance(reordered, startTour(plan()), { origin: 'person', message: Message.OtherOpen(), before: initial,
      after: { ...initial, open: true, value: 'different ordering' } }).at).toBe(1);
  });
  it('falls back to exact message keys when the planned step has no visible outcome', () => {
    const invisible = { ...policy, surface: { ...policy.surface, view: (_model: Model) => ({ stable: { b: 2, a: 1 } }) } };
    const state = { ...startTour(plan()), at: 1 };
    const before = { ...initial, open: true };
    expect(advance(invisible, state, { origin: 'person', message: Message.Reply(), before, after: before })).toBe(state);
    expect(advance(invisible, state, { origin: 'person', message: Message.Typed({ value: 'Wrong' }), before, after: before })).toBe(state);
    expect(advance(invisible, state, { origin: 'person', message: Message.Typed({ value: 'Example' }), before, after: before }).at).toBe(2);
  });
  it('cancels a running tour and leaves completed tours unchanged', () => {
    const running = startTour(plan());
    const cancelled = cancelTour(running);
    expect(cancelled.status).toBe('cancelled');
    expect(cancelTour(cancelled)).toBe(cancelled);
    expect(highlightSelector(policy, cancelled)).toBeNull();
  });
  it('rechecks current step availability against the live model', () => {
    const state = { ...startTour(plan()), at: 1 };
    expect(stepAvailable(policy, state, initial)).toMatchObject({ code: 'unavailable' });
    expect(stepAvailable(policy, state, { ...initial, open: true })).toBeNull();
    expect(stepAvailable(policy, cancelTour(state), initial)).toBeNull();
  });
  it('selects exact message controls and typing controls with CSS escaping', () => {
    const running = startTour(plan());
    expect(highlightSelector(policy, running)).toBe('[data-msg="form.Open"]');
    expect(highlightSelector(policy, { ...running, at: 1 })).toBe('[data-msg-tag="form.Typed"]');
    const strange = { ...policy, surface: { screen: 'a\\b"c\nd' }, typing: {} };
    expect(highlightSelector(strange, running)).toBe('[data-msg="a\\\\b\\"c\\a d.Open"]');
  });
});
