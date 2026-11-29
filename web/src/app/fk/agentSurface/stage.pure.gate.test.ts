import { Data } from 'effect';
// Gate tests for staged form fill (`observeStage`, `revertStage`, `stagedCount`), written from the failure list
// (S1–S9), not from the implementation. A toy screen: one open form with text fields and a token field
// whose text lives outside the form (as a DOM input would hold it).
import { describe, expect, it } from 'vitest';
import { observeStage, revertStage, stagedCount, type FormPolicy, type Stage } from './stage.pure';

const Msg = Data.taggedEnum<Msg>();

type Fields = { name: string; kind: string };

type Model = { form: { id: string; fields: Fields } | null; token: string; hasToken: boolean };

type Msg =
  | Data.TaggedEnum<{ 'Edited': { field: keyof Fields; value: string } }>
  | Data.TaggedEnum<{ 'TokenTyped': { filled: boolean } }>
  | Data.TaggedEnum<{ 'Restored': { id: string; patch: Partial<Fields> } }>
  | Data.TaggedEnum<{ 'Other': {  } }>;

type Origin = 'person' | 'agent' | 'system';

const SECRET = 'TOKEN-EXAMPLE-STAGE-1';

const blank: Fields = { name: '', kind: 'pat' };

const opened = (id = 'import', fields: Fields = blank): Model => ({ form: { id, fields }, token: '', hasToken: false });

// SAFETY: This fixture stages only the name and kind fields from Fields; restoring a stage returns a subset of those fields.
const policy: FormPolicy<Model, Msg> = {
  form: model => model.form ? { id: model.form.id, fields: { ...model.form.fields } } : null,
  fieldTags: new Set(['Edited']),
  restore: (_model, id, patch) => (Msg.Restored({ id, patch: patch as Partial<Fields> })),
  secrets: { TokenTyped: { target: 'token-input', cleared: Msg.TokenTyped({ filled: false }) } },
};

const edit = (model: Model, field: keyof Fields, value: string): Model =>
  model.form ? { ...model, form: { ...model.form, fields: { ...model.form.fields, [field]: value } } } : model;

/** One step through the stage: returns the stage and the model after it. */
const step = (stage: Stage | null, origin: Origin, tag: string, before: Model, after: Model) =>
  ({ stage: observeStage(policy, stage, { origin, tag, before, after }), model: after });

/** Runs steps from a model; each step is (origin, tag, change). */
const run = (start: Model, steps: ReadonlyArray<readonly [Origin, string, (model: Model) => Model]>) => {
  let stage: Stage | null = null;
  let model = start;

  for (const [origin, tag, change] of steps) ({ stage, model } = step(stage, origin, tag, model, change(model)));

  return { stage, model };
};

const typedToken = (value: string) => (model: Model): Model => ({ ...model, token: value, hasToken: value !== '' });

describe('staged form fill gate', () => {
  it('S1: a person\'s field edit is not staged', () => {
    expect(run(opened(), [['person', 'Edited', model => edit(model, 'name', 'Ada')]]).stage).toBeNull();

    // Nor when the agent staged another field before.
    const { stage } = run(opened(), [
      ['agent', 'Edited', model => edit(model, 'kind', 'basic')],
      ['person', 'Edited', model => edit(model, 'name', 'Ada')],
    ]);

    expect(stage?.after).toEqual({ kind: 'basic' });
  });

  it('S2: an agent field edit while no form is open creates no stage', () => {
    const closed: Model = { form: null, token: '', hasToken: false };
    expect(run(closed, [['agent', 'Edited', model => model]]).stage).toBeNull();
    expect(run(closed, [['agent', 'TokenTyped', typedToken(SECRET)]]).stage).toBeNull();
  });

  it('S3: the person edits a staged field and revert leaves the person\'s value', () => {
    const { stage, model } = run(opened(), [
      ['agent', 'Edited', model => edit(model, 'name', 'Agent value')],
      ['agent', 'Edited', model => edit(model, 'kind', 'basic')],
      ['person', 'Edited', model => edit(model, 'name', 'Person value')],
    ]);

    expect(stage).not.toBeNull();
    const reverted = revertStage(policy, stage!, model);
    const patch = reverted.restore?._tag === 'Restored' ? reverted.restore.patch : {};
    expect(Object.hasOwn(patch, 'name')).toBe(false);
    expect(patch).toEqual({ kind: 'pat' });
    expect(reverted.count).toBe(1);
  });

  it('S4: the agent sets a field back to its original value: the field leaves the stage', () => {
    const { stage } = run(opened(), [
      ['agent', 'Edited', model => edit(model, 'name', 'Draft')],
      ['agent', 'Edited', model => edit(model, 'kind', 'basic')],
      ['agent', 'Edited', model => edit(model, 'name', '')],
    ]);

    expect(stage?.after).toEqual({ kind: 'basic' });
    expect(stage?.before).toEqual({ kind: 'pat' });
    expect(run(opened(), [
      ['agent', 'Edited', model => edit(model, 'name', 'Draft')],
      ['agent', 'Edited', model => edit(model, 'name', '')],
    ]).stage).toBeNull();
  });

  it('S5: closing the form or opening another form drops the stage', () => {
    const filled = run(opened(), [['agent', 'Edited', model => edit(model, 'name', 'Draft')], ['agent', 'TokenTyped', typedToken(SECRET)]]);
    expect(filled.stage).not.toBeNull();
    expect(step(filled.stage, 'person', 'Other', filled.model, { ...filled.model, form: null }).stage).toBeNull();
    expect(step(filled.stage, 'system', 'Other', filled.model, { ...filled.model, form: null }).stage).toBeNull();
    expect(step(filled.stage, 'person', 'Other', filled.model, opened('credentials', { name: 'Draft', kind: 'pat' })).stage).toBeNull();
    // An agent field edit on another form starts afresh: nothing of the first form's stage is left.
    const other = opened('credentials');
    const next = step(filled.stage, 'agent', 'Edited', other, edit(other, 'kind', 'basic')).stage;
    expect(next === null || (next.form === 'credentials' && next.secrets.length === 0 && !Object.hasOwn(next.after, 'name'))).toBe(true);
  });

  it('S6: revert empties a secret the agent filled, but not one the person typed after', () => {
    const agentFilled = run(opened(), [['agent', 'TokenTyped', typedToken(SECRET)]]);
    expect(agentFilled.stage?.secrets).toEqual(['TokenTyped']);
    const reverted = revertStage(policy, agentFilled.stage!, agentFilled.model);
    expect(reverted.clearSecrets).toEqual(['token-input']);
    expect(reverted.cleared).toEqual([Msg.TokenTyped({ filled: false })]);
    expect(reverted.count).toBe(1);

    const personAfter = run(opened(), [
      ['agent', 'Edited', model => edit(model, 'name', 'Draft')],
      ['agent', 'TokenTyped', typedToken(SECRET)],
      ['person', 'TokenTyped', typedToken('typed by the person')],
    ]);

    expect(personAfter.stage?.secrets).toEqual([]);
    const second = revertStage(policy, personAfter.stage!, personAfter.model);
    expect(second.clearSecrets).toEqual([]);
    expect(second.cleared).toEqual([]);
  });

  it('S7: the stage holds the secret\'s tag only, never its value', () => {
    const { stage } = run(opened(), [
      ['agent', 'Edited', model => edit(model, 'name', 'Draft')],
      ['agent', 'TokenTyped', typedToken(SECRET)],
      ['agent', 'TokenTyped', typedToken(SECRET)],
    ]);

    expect(stage?.secrets).toEqual(['TokenTyped']);
    expect(Object.keys(stage!.after)).toEqual(['name']);
    expect(JSON.stringify(stage)).not.toContain(SECRET);
  });

  it('S8: stagedCount counts a field the agent edited twice once', () => {
    const { stage } = run(opened(), [
      ['agent', 'Edited', model => edit(model, 'name', 'First')],
      ['agent', 'Edited', model => edit(model, 'name', 'Second')],
      ['agent', 'TokenTyped', typedToken(SECRET)],
    ]);

    expect(stage?.before).toEqual({ name: '' });
    expect(stage?.after).toEqual({ name: 'Second' });
    expect(stagedCount(stage!)).toBe(2);
  });

  it('S9: a server reply that changes a staged field takes it out of the stage', () => {
    const { stage } = run(opened(), [
      ['agent', 'Edited', model => edit(model, 'name', 'Draft')],
      ['agent', 'Edited', model => edit(model, 'kind', 'basic')],
      ['system', 'Other', model => edit(model, 'name', 'From the server')],
    ]);

    expect(stage?.after).toEqual({ kind: 'basic' });
    expect(Object.hasOwn(stage!.before, 'name')).toBe(false);

    // A reply that leaves the staged value as it is keeps the field.
    const kept = run(opened(), [
      ['agent', 'Edited', model => edit(model, 'name', 'Draft')],
      ['system', 'Other', model => ({ ...model, hasToken: model.hasToken })],
    ]);

    expect(kept.stage?.after).toEqual({ name: 'Draft' });
  });
});
