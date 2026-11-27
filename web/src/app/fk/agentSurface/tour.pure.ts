import { Predicate,  Schema } from 'effect';
// Spike (malleable UI): the agent-guided tour. Pure: no DOM.
//
// The person asks "How do I delete a page?". The agent answers with a plan: the Messages the person would
// send, in order, each with a sentence. The plan is checked by running it: every step is admitted against
// the model the steps before it lead to (`update` is pure, so this is a dry run; no Command runs). The page
// then shows one step at a time and highlights the control that sends it. The tour advances only when the
// person sends that Message: the agent never clicks. A confirmation stays with the person, so a plan may
// end with a step the agent itself could not send (a `personStep`, such as confirming a dialog).
import { admit, type Exposure, type Policy, type Refusal } from './surface.pure';

/**
 * A plan as the agent writes it: the question, and per step a tool name of the surface (or a person step), its
 * arguments as JSON, and the sentence to show. The relay and the root decode a plan with this schema.
 */
export const PlanInput = Schema.Struct({
  question: Schema.String,
  steps: Schema.Array(Schema.Struct({ tool: Schema.String, say: Schema.String, args: Schema.optional(Schema.Json) })),
});

export type PlanInput = typeof PlanInput.Type;

export type StepInput = PlanInput['steps'][number];

export type TourStep<Msg> = Readonly<{
  tool: string;
  message: Msg;
  /** The sentence the page shows, as the agent wrote it (trimmed, at most `MAX_SAY` characters). */
  say: string;
  /** For a typing step: the text the person types. The control is found by tag, not by value. */
  type: string | null;
  /** Server effects this step starts, from the dry run. */
  effects: ReadonlyArray<string>;
}>;

export type TourPlan<Msg> = Readonly<{ question: string; steps: ReadonlyArray<TourStep<Msg>> }>;

export type PlanResult<Msg> =
  | Readonly<{ ok: true; plan: TourPlan<Msg>; view: Schema.Json }>
  /** `at` is the 0-based step that failed; -1 for a fault of the whole plan (no steps, too many). */
  | Readonly<{ ok: false; at: number; refusal: Refusal; view: Schema.Json }>;

export type TourPolicy<Model, Msg> = Readonly<{
  surface: Policy<Model, Msg>;
  /**
   * Messages the person sends by hand that a tour may show but the agent may never send: confirmations.
   * Keyed by tag; the tool name is `${surface.screen}.${tag}`. `allowed` and `offered` apply as on the surface.
   */
  personSteps: Readonly<Record<string, Exposure<Model, Msg>>>;
  /** Tags of typing Messages: the step carries the text (`type`), and the control is matched by tag. */
  typing: Readonly<Record<string, (message: Msg) => string>>;
  /** The dry run: `update(model, message).model`. */
  step: (model: Model, message: Msg) => Model;
}>;

/** Person-only messages a tour may include, generated from the policy rather than offered as agent tools. */
export const personStepList = <Model, Msg>(policy: TourPolicy<Model, Msg>): ReadonlyArray<Readonly<{ tool: string; description: string }>> =>
  Object.entries(policy.personSteps).map(([tag, exposure]) => ({ tool: `${policy.surface.screen}.${tag}`, description: exposure.description }));

export const MAX_STEPS = 12;

export const MAX_SAY = 200;

export type TourStatus = 'running' | 'done' | 'cancelled';

export type TourState<Msg> = Readonly<{ plan: TourPlan<Msg>; at: number; status: TourStatus }>;

const canonical = (value: Schema.Json): string => JSON.stringify(value, (_key, nested: Schema.Json) =>
  nested && Predicate.isObjectOrArray(nested) && !Array.isArray(nested)
    ? Object.fromEntries(Object.entries(nested).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) : nested);

const admissionPolicy = <Model, Msg>(policy: TourPolicy<Model, Msg>): Policy<Model, Msg> => ({
  ...policy.surface, exposures: { ...policy.personSteps, ...policy.surface.exposures },
});

type TaggedMessage = Schema.TaggedStruct<string, {}>['Type'];

const argsOf = <Msg>(message: Msg): Schema.JsonObject => {
  // SAFETY: Callers supply screen Messages from tagged schemas whose fields are plain JSON (an agent's are decoded from
  // JSON tool arguments). This removes only the tag and keeps the remaining fields.
  const { _tag: _, ...args } = message as TaggedMessage & Schema.JsonObject;

  return args;
};

/**
 * The key of one exact Message: `${screen}.${tag}` and, when it has fields, `:` and the canonical JSON of
 * its fields (keys sorted at every depth, `_tag` of the message itself left out, nested `_tag`s kept).
 * The view puts it on the control that sends the Message (`data-msg`); the tour matches by it.
 */
export const messageKey = (screen: string, message: TaggedMessage): string => {
  const args = argsOf(message);

  return `${tagKey(screen, message._tag)}${Object.keys(args).length ? `:${canonical(args)}` : ''}`;
};

/** The key of a typing control: `${screen}.${tag}`. The view puts it on the input (`data-msg-tag`). */
export const tagKey = (screen: string, tag: string): string => `${screen}.${tag}`;

/**
 * Checks a plan by running it from `model`. Each step must be a surface tool the agent may use, admitted
 * by `admit` against the model so far, or a person step whose schema decodes (no extra fields, no `_tag`
 * in args) and whose `allowed`/`offered` pass. Refusal codes are the surface's; a fault of the plan as a
 * whole (0 or more than MAX_STEPS steps, an empty `say`) is `invalid` with `at: -1` or the step.
 * The returned read view is the dry-run end state, or the state before the failing step on refusal.
 */
export const checkPlan = <Model, Msg>(policy: TourPolicy<Model, Msg>, model: Model, input: PlanInput): PlanResult<Msg> => {
  let current = model;
  const invalid = (at: number, reason: string): PlanResult<Msg> => ({ ok: false, at, refusal: { code: 'invalid', reason }, view: policy.surface.view(current) });

  if (!input || !Predicate.isString(input.question) || !Array.isArray(input.steps) || !input.steps.length || input.steps.length > MAX_STEPS)
    return invalid(-1, `a tour needs between 1 and ${MAX_STEPS} steps and a question`);
  const steps: TourStep<Msg>[] = [];

  for (const [at, inputStep] of input.steps.entries()) {
    if (!inputStep || !Predicate.isString(inputStep.tool) || !Predicate.isString(inputStep.say) || !inputStep.say.trim())
      return invalid(at, 'each step needs a tool and a nonempty sentence');
    const admission = admit(admissionPolicy(policy), current, { name: inputStep.tool, args: inputStep.args });

    if (Predicate.isTagged(admission, 'Refused')) return { ok: false, at, refusal: admission.refusal, view: policy.surface.view(current) };
    const message = admission.message;
    // SAFETY: The screen policy uses tagged Message schemas; observations and tour steps carry those screen messages.
    const tag = (message as Schema.TaggedStruct<string, {}>['Type'])._tag;
    const effects2 = policy.surface.effects?.(current, message) ?? [];

    steps.push({ tool: inputStep.tool, message, say: inputStep.say.trim().slice(0, MAX_SAY),
      type: Object.hasOwn(policy.typing, tag) ? policy.typing[tag]!(message) : null,
      effects: [...effects2] });
    current = policy.step(current, message);
  }

  return { ok: true, plan: { question: input.question, steps }, view: policy.surface.view(current) };
};

export const startTour = <Msg>(plan: TourPlan<Msg>): TourState<Msg> => ({ plan, at: 0, status: plan.steps.length ? 'running' : 'done' });

/**
 * One Message the screen took, with the model before and after it. Only the person's messages move the
 * tour. The person's control may send another Message than the agent's tool (the row's "more" button sends
 * `RowActionClicked`, the tool is `OpenedPopup`), so the match is by outcome: the step is done when the
 * surface's read view of `after` equals (canonical JSON) the view of `policy.step(before, step.message)`.
 * When the planned step leaves that view unchanged, only an exact message key match can complete it.
 * Then the tour goes to the next step, and to `done` after the last. A typing step is done when the text
 * typed so far reaches the step's text. Anything else leaves it as it is. A tour that is not running does
 * not change.
 */
export const advance = <Model, Msg>(
  policy: TourPolicy<Model, Msg>, state: TourState<Msg>,
  observed: Readonly<{ origin: 'person' | 'agent' | 'system'; message: Msg; before: Model; after: Model }>,
): TourState<Msg> => {
  if (state.status !== 'running' || observed.origin !== 'person') return state;
  const step = state.plan.steps[state.at];

  if (!step) return state;
  const expected = canonical(policy.surface.view(policy.step(observed.before, step.message)));
  const before = canonical(policy.surface.view(observed.before));

  // SAFETY: The screen policy uses tagged Message schemas; observations and tour steps carry those screen messages.
  const matches = expected === before
    ? messageKey(policy.surface.screen, observed.message as Schema.TaggedStruct<string, {}>['Type']) === messageKey(policy.surface.screen, step.message as Schema.TaggedStruct<string, {}>['Type'])
    : canonical(policy.surface.view(observed.after)) === expected;

  if (!matches) return state;
  const at = state.at + 1;

  return { ...state, at, status: at === state.plan.steps.length ? 'done' : 'running' };
};

export const cancelTour = <Msg>(state: TourState<Msg>): TourState<Msg> => state.status === 'running' ? { ...state, status: 'cancelled' } : state;

/**
 * Whether the current step is still available on the live model: null when it is, else the refusal (the
 * person went another way, a menu closed). The page then says so; it never sends the step itself.
 */
export const stepAvailable = <Model, Msg>(policy: TourPolicy<Model, Msg>, state: TourState<Msg>, model: Model): Refusal | null => {
  if (state.status !== 'running') return null;
  const step = state.plan.steps[state.at];

  if (!step) return { code: 'invalid', reason: 'no current step' };
  const admission = admit(admissionPolicy(policy), model, { name: step.tool, args: argsOf(step.message) });

  return Predicate.isTagged(admission, 'Refused') ? admission.refusal : null;
};

/**
 * The CSS selector of the control to highlight for the current step: `[data-msg="<key>"]`, or for a typing
 * step `[data-msg-tag="<key>"]`. The value is a CSS string: `\` and `"` escaped, newlines as `\a `.
 * Null when the tour is not running.
 */
export const highlightSelector = <Msg>(policy: Readonly<{ surface: { screen: string }; typing: Readonly<Record<string, (message: never) => string>> }>, state: TourState<Msg>): string | null => {
  if (state.status !== 'running') return null;
  const step = state.plan.steps[state.at];

  if (!step) return null;
  // SAFETY: The screen policy uses tagged Message schemas; observations and tour steps carry those screen messages.
  const message = step.message as Schema.TaggedStruct<string, {}>['Type'];
  const typing = Object.hasOwn(policy.typing, message._tag);
  const key = typing ? tagKey(policy.surface.screen, message._tag) : messageKey(policy.surface.screen, message);
  const escaped = key.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r\n|\r|\n/g, '\\a ').replace(/\0/g, '\\fffd ');

  return `[${typing ? 'data-msg-tag' : 'data-msg'}="${escaped}"]`;
};
