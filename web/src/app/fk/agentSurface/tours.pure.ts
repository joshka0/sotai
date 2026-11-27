import { Predicate } from 'effect';
// The guided tour across screens (ADR 0050). Pure: no DOM.
//
// A plan's steps may belong to different screens (sidebar, header, settings): each step belongs to the screen its
// tool names. The check runs the steps in order, each on its own screen's tour policy and that screen's dry-run
// model, so a later step on a screen sees what the earlier steps on that screen did, and a step on another screen
// changes nothing here. A step moves on only when the person sends its Message on its own screen (`tour.pure.ts`
// `advance`); an agent call, a host restore or a data reply never moves it.
import { type Refusal } from './surface.pure';
import { advance, checkPlan, highlightSelector, MAX_STEPS, startTour, stepAvailable,
  type PlanInput, type TourPolicy, type TourState, type TourStep } from './tour.pure';

/** A screen that is shown now: its tour policy and its model. */
export type TourScreen<Model, Msg> = Readonly<{ policy: TourPolicy<Model, Msg>; model: Model }>;

/** How a tour meets the screens: which screen a tool belongs to, and the screen when it is shown (else null). */
export type TourScreens<S extends string, Model, Msg> = Readonly<{
  screenOf: (tool: string) => S | null;
  shown: (screen: S) => TourScreen<Model, Msg> | null;
}>;

/** A running tour: the state of `tour.pure.ts`, and per step the screen it belongs to. */
export type Tour<S extends string, Msg> = Readonly<{ state: TourState<Msg>; screens: ReadonlyArray<S> }>;

/**
 * The result of a check. `models` holds each screen's dry-run model that the plan changed: at the end, or before the
 * refused step. An agent reads the view it leads to from them.
 */
export type TourCheck<S extends string, Model, Msg> =
  | Readonly<{ ok: true; tour: Tour<S, Msg>; models: ReadonlyMap<S, Model> }>
  /** `at` is the 0-based step that failed; -1 for a fault of the whole plan. */
  | Readonly<{ ok: false; at: number; refusal: Refusal; models: ReadonlyMap<S, Model> }>;

/**
 * Checks a plan across screens and returns the tour to start. Refusals: `invalid` for a plan with 0 or more than
 * MAX_STEPS steps; `hidden` for a tool of no screen; `unavailable` for a step whose screen is not shown; else the
 * refusal of `checkPlan` for that step on its screen.
 */
export const checkTour = <S extends string, Model, Msg>(screens: TourScreens<S, Model, Msg>, input: PlanInput): TourCheck<S, Model, Msg> => {
  const models = new Map<S, Model>();

  if (!input || !Array.isArray(input.steps) || !input.steps.length || input.steps.length > MAX_STEPS)
    return { ok: false, at: -1, refusal: { code: 'invalid', reason: `a tour needs between 1 and ${MAX_STEPS} steps and a question` }, models };
  const steps: TourStep<Msg>[] = [];
  const owners: S[] = [];

  for (const [at, step] of input.steps.entries()) {
    const key = step && Predicate.isString(step.tool) ? screens.screenOf(step.tool) : null;

    if (key === null) return { ok: false, at, refusal: { code: 'hidden', reason: 'the step is not a tool of any screen' }, models };
    const screen = screens.shown(key);

    if (!screen) return { ok: false, at, refusal: { code: 'unavailable', reason: `the ${key} is not shown` }, models };
    const model = models.has(key) ? models.get(key)! : screen.model;
    const checked = checkPlan(screen.policy, model, { question: input.question, steps: [step] });

    if (!checked.ok) return { ok: false, at, refusal: checked.refusal, models };
    const accepted = checked.plan.steps[0]!;
    steps.push(accepted);
    owners.push(key);
    models.set(key, screen.policy.step(model, accepted.message));
  }

  return { ok: true, tour: { state: startTour({ question: input.question, steps }), screens: owners }, models };
};

/** The screen of the current step, or null when the tour is not running. */
export const currentScreen = <S extends string, Msg>(tour: Tour<S, Msg>): S | null =>
  tour.state.status === 'running' ? tour.screens[tour.state.at] ?? null : null;

/**
 * One Message a screen took. It moves the tour only when the current step belongs to that screen; then `advance`
 * decides (a `person` message whose outcome matches the step).
 */
export const advanceTour = <S extends string, Model, Msg>(
  tour: Tour<S, Msg>, screen: S, policy: TourPolicy<Model, Msg>,
  observed: Readonly<{ origin: 'person' | 'agent' | 'system'; message: Msg; before: Model; after: Model }>,
): Tour<S, Msg> => currentScreen(tour) === screen ? { ...tour, state: advance(policy, tour.state, observed) } : tour;

/** Where the current step is: the selector of its control, and why it cannot be done now (its screen is gone, or the step is refused). */
export type StepPlace = Readonly<{ selector: string | null; away: string | null }>;

export const stepPlace = <S extends string, Model, Msg>(screens: TourScreens<S, Model, Msg>, tour: Tour<S, Msg>): StepPlace => {
  const key = currentScreen(tour);

  if (key === null) return { selector: null, away: null };
  const screen = screens.shown(key);

  if (!screen) return { selector: null, away: `the ${key} is not shown` };
  const refusal = stepAvailable(screen.policy, tour.state, screen.model);

  return { selector: highlightSelector(screen.policy, tour.state), away: refusal?.reason ?? null };
};
