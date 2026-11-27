import { Predicate, type Schema } from 'effect';
// Spike (malleable UI): staged form proposals. Pure: no DOM.
//
// ui-sdk's `stageChanges` idea on Foldkit messages: the agent fills fields of an open form through the
// surface, and the person sees the values in the form, then keeps them or reverts them. Submit stays with the
// person. The stage remembers, per field, the value before the agent's first change and the agent's last
// value. A field the person or the server changes afterwards leaves the stage: their value wins.
// Secret fields hold no value in the model: the stage only remembers that the agent filled them.

export type FormFields = Readonly<Record<string, Schema.Json>>;

export type FormPolicy<Model, Msg> = Readonly<{
  /** The open form the agent may fill, with its field values as plain JSON; null when none is open. */
  form: (model: Model) => Readonly<{ id: string; fields: FormFields }> | null;
  /** Tags of the messages that fill fields. Only agent messages with these tags add to the stage. */
  fieldTags: ReadonlySet<string>;
  /** The message that puts back some fields of form `id` (sent by the host's caller as `system`). */
  restore: (model: Model, id: string, patch: FormFields) => Msg;
  /**
   * Secret fields, by the tag of the message that says a field has text (e.g. `TypedConfluenceToken`):
   * the DOM element id to empty, and the message that says it is empty again.
   */
  secrets: Readonly<Record<string, Readonly<{ target: string; cleared: Msg }>>>;
}>;

export type Stage = Readonly<{
  form: string;
  /** Per staged field: the value before the agent's first change to it. */
  before: FormFields;
  /** Per staged field: the agent's last value. Same keys as `before`. */
  after: FormFields;
  /** Tags of secret fields the agent filled and nobody has changed since. */
  secrets: ReadonlyArray<string>;
}>;

/** Fields plus secrets: what the page shows as "the agent filled N fields". */
export const stagedCount = (stage: Stage): number => Object.keys(stage.after).length + stage.secrets.length;

const canonical = (value: Schema.Json | undefined): string | undefined => JSON.stringify(value, (_key, nested: Schema.Json) =>
  nested && Predicate.isObjectOrArray(nested) && !Array.isArray(nested)
    ? Object.fromEntries(Object.entries(nested).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) : nested);

const copy = <A>(value: A): A => structuredClone(value);

/**
 * One step the screen took. Rules, in order:
 * 1. No form open after the step, or another form id than the stage's: null.
 * 2. Agent step with a tag in `fieldTags`: every field whose value differs between the form before and after
 *    (canonical JSON) is staged: `before` keeps the first value, `after` takes the new one. A field the agent
 *    sets back to its `before` value leaves the stage.
 * 3. Agent step with a tag in `secrets`: that tag joins `secrets` (once).
 * 4. Any other step (person, system, or an agent step outside 2 and 3): a staged field whose value is no longer
 *    its `after` leaves the stage; a person step with a tag in `secrets` takes that tag out of `secrets`.
 * An empty stage (no fields, no secrets) is null. A step that changes nothing returns `stage` itself.
 */
export const observeStage = <Model, Msg>(
  policy: FormPolicy<Model, Msg>, stage: Stage | null,
  step: Readonly<{ origin: 'person' | 'agent' | 'system'; tag: string; before: Model; after: Model }>,
): Stage | null => {
  const form = policy.form(step.after);

  if (!form || (stage && form.id !== stage.form)) return null;
  const previous = policy.form(step.before);
  const before = { ...stage?.before };
  const after = { ...stage?.after };
  const previousSecrets = stage?.secrets ?? [];

  let secrets = [...previousSecrets];

  if (step.origin === 'agent' && policy.fieldTags.has(step.tag)) {
    if (previous?.id === form.id) {
      for (const key of new Set([...Object.keys(previous.fields), ...Object.keys(form.fields)])) {
        if (canonical(previous.fields[key]) === canonical(form.fields[key])) continue;

        if (!Object.hasOwn(before, key)) before[key] = copy(previous.fields[key]);
        after[key] = copy(form.fields[key]);

        if (canonical(before[key]) === canonical(after[key])) { delete before[key]; delete after[key]; }
      }
    }
  } else if (step.origin === 'agent' && Object.hasOwn(policy.secrets, step.tag)) {
    if (!secrets.includes(step.tag)) secrets.push(step.tag);
  } else {
    for (const key of Object.keys(after)) {
      if (canonical(form.fields[key]) !== canonical(after[key])) { delete before[key]; delete after[key]; }
    }

    if (step.origin === 'person' && Object.hasOwn(policy.secrets, step.tag)) secrets = secrets.filter(tag => tag !== step.tag);
  }

  const next: Stage = { form: form.id, before, after, secrets };

  if (!stagedCount(next)) return null;

  return canonical(next) === canonical(stage) ? stage : next;
};

/**
 * Puts the form back as it was before the agent: the staged fields that still hold the agent's value get their
 * `before` value (`restore`, null when no field qualifies or the form is gone); every staged secret is emptied
 * (`clearSecrets` element ids, `cleared` messages). `count` is the number of fields restored plus secrets cleared.
 */
export type RevertedStage<Msg> = Readonly<{ restore: Msg | null; clearSecrets: ReadonlyArray<string>; cleared: ReadonlyArray<Msg>; count: number }>;

export const revertStage = <Model, Msg>(
  policy: FormPolicy<Model, Msg>, stage: Stage, model: Model,
): RevertedStage<Msg> => {
  const form = policy.form(model);

  const patch = Object.fromEntries(Object.entries(stage.before).filter(([key]) =>
    form?.id === stage.form && canonical(form.fields[key]) === canonical(stage.after[key])));

  const secrets = stage.secrets.flatMap(tag => Object.hasOwn(policy.secrets, tag) ? [policy.secrets[tag]!] : []);

  return {
    restore: Object.keys(patch).length ? policy.restore(model, stage.form, copy(patch)) : null,
    clearSecrets: secrets.map(secret => secret.target), cleared: secrets.map(secret => secret.cleared),
    count: Object.keys(patch).length + secrets.length,
  };
};
