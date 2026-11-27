// The running guided tour (ADR 0050): one tour across the screens shown (sidebar, header, settings page), for every
// signed-in person, with or without the agent surface flag. A tour starts from the Tours page, the welcome offer or
// an agent's plan; each goes through the same cross-screen check (`tours.pure.ts`). A step moves on only when the
// person sends its Message on its own screen. The tour belongs to the session it started in.
import { Predicate, type Schema } from 'effect';
import { type Update } from 'foldkit';
import i18next from 'i18next';
import { originOf } from '../agentSurface/log.pure';
import { type TourAnswer } from '../agentSurface/pageAgent';
import { readView } from '../agentSurface/surface.pure';
import { type PlanInput } from '../agentSurface/tour.pure';
import { advanceTour, checkTour, currentScreen, type Tour, type TourCheck, type TourScreens } from '../agentSurface/tours.pure';
import { Announce } from './agentCommands';
import { sidebarView } from '../../sidebar/page/agentPolicy';
import { draftTour, TOUR_IDS, type TourId } from './tourCatalogue.pure';
import { SaveWelcomeHint } from './tourCommands';
import { configOf, leaseOf, SCREENS, type ScreenKey, type ScreenMessage, type ScreenModel, type Sender } from './agentHostState';
import { type Message } from './message';
import { type Model } from './model';
import { type Resources } from './update';

type Result = Update.Return<Model, Message, Resources>;

export type RootTour = Tour<ScreenKey, ScreenMessage>;

/** What `Model.tour` holds: the tour, the session (`reporter`) it started in, and the built-in tour it is (else null). */
type TourSlot = Readonly<{ reporter: number; tour: RootTour; builtIn: TourId | null }>;

/** The screens as a tour sees them now: a tool's screen by its prefix, and each shown screen's policy and model. */
export const tourScreens = (root: Model): TourScreens<ScreenKey, ScreenModel, ScreenMessage> => ({
  screenOf: tool => SCREENS.find(key => tool.startsWith(`${key}.`)) ?? null,
  shown: key => {
    const lease = leaseOf(root, key);

    return lease ? { policy: configOf(key, lease.tab).tour, model: lease.model } : null;
  },
});

/** The tour of this session, or null. */
const slotOf = (root: Model): TourSlot | null => {
  // SAFETY: withTour is the only writer of this opaque model field and always stores a TourSlot.
  const slot = root.tour as TourSlot | null;

  return slot && root.session && slot.reporter === root.session.reporter ? slot : null;
};

export const tourOf = (root: Model): RootTour | null => slotOf(root)?.tour ?? null;

/** The built-in tour that runs now, or null (none runs, or an agent's tour runs). */
export const runningBuiltIn = (root: Model): TourId | null => {
  const slot = slotOf(root);

  return slot && slot.tour.state.status === 'running' ? slot.builtIn : null;
};

const withTour = (root: Model, tour: RootTour, builtIn: TourId | null = slotOf(root)?.builtIn ?? null): Model =>
  (root.session ? { ...root, tour: { reporter: root.session.reporter, tour, builtIn } } : root);

/** Checks a plan against the screens shown now. */
export const checkRootTour = (root: Model, plan: PlanInput): TourCheck<ScreenKey, ScreenModel, ScreenMessage> => checkTour(tourScreens(root), plan);

/** Starts a plan that still passes the check now; a running tour is replaced. A refused plan changes nothing. */
export const startedTour = (root: Model, plan: PlanInput, builtIn: TourId | null = null): Model => {
  const checked = checkRootTour(root, plan);

  return checked.ok ? withTour(root, checked.tour, builtIn) : root;
};

const sayIn = (root: Model) => {
  const t = i18next.getFixedT(root.locale, 'app');

  return (key: string, values?: Readonly<Record<string, string>>): string => String(t(key, values));
};

/**
 * A built-in tour for this space now: its plan, or why it cannot run here (an i18n key). A draft that the screens
 * refuse shows its own `refused` key: the person may not do one of its steps here, or its control is not shown.
 */
export const builtInTour = (root: Model, id: TourId): Readonly<{ ok: true; plan: PlanInput }> | Readonly<{ ok: false; reason: string }> => {
  const sidebar = root.sidebar?.model;
  const draft = draftTour(id, sidebar ? sidebarView(sidebar) : null, sayIn(root));

  if (!draft.ok) return draft;

  return checkRootTour(root, draft.plan).ok ? { ok: true, plan: draft.plan } : { ok: false, reason: draft.refused };
};

/** Every built-in tour in the owner's order, with whether it can run here now. */
export const tourCatalogue = (root: Model) => TOUR_IDS.map(id => {
  const tour = builtInTour(root, id);

  return { id, reason: tour.ok ? null : tour.reason };
});

/** The person starts a built-in tour. Starting the welcome tour also ends its offer for good. */
export const startedBuiltIn = (root: Model, id: TourId): Result => {
  const tour = builtInTour(root, id);

  if (!tour.ok) return { model: root };
  const started = startedTour(root, tour.plan, id);

  return id === 'welcome' ? dismissedWelcome(started) : { model: started };
};

/** The welcome offer goes away now, and the saved hint keeps it away in every browser. */
export const dismissedWelcome = (root: Model): Result => ({
  model: { ...root, welcomeDismissed: true },
  commands: [SaveWelcomeHint()],
});

/**
 * Whether the space home offers the welcome tour: on a space home, to a person who has not had the offer, while no
 * tour runs, and only when the welcome tour can run in this space.
 */
export const welcomeOffered = (root: Model): boolean => {
  const phase = root.auth.phase;

  if (!Predicate.isTagged(root.route, 'SpaceHome') || !Predicate.isTagged(phase, 'Authenticated') || root.welcomeDismissed) return false;

  if (phase.state.user.dismissedHints?.includes('welcome-tour')) return false;
  const tour = tourOf(root);

  return (!tour || tour.state.status !== 'running') && builtInTour(root, 'welcome').ok;
};

/**
 * The person closes the tour panel: the tour goes, running or done. (`cancelTour` changes only a running tour, so a
 * finished tour's panel would never close.)
 */
export const endedTour = (root: Model): Model => (tourOf(root) ? { ...root, tour: null } : root);

/** One message a screen took, with its models before and after, and who sent it. */
export type ScreenStep = Readonly<{ key: ScreenKey; message: ScreenMessage; before: ScreenModel; after: ScreenModel; sender: Sender }>;

/** Only the current step's screen can move the tour, and only the person's message. */
export const observeTour = (root: Model, { key, message, before, after, sender }: ScreenStep): Model => {
  const tour = tourOf(root);
  const lease = leaseOf(root, key);

  if (!tour || !lease || currentScreen(tour) !== key) return root;
  const config = configOf(key, lease.tab);
  const origin = sender === 'host' ? 'system' : originOf(config.record, message._tag, sender === 'agent');
  const next = advanceTour(tour, key, config.tour, { origin, message, before, after });

  return next.state === tour.state ? root : withTour(root, next);
};

/**
 * The view a plan leads to, in the shape of the page agent's `view()`: the sidebar's at the top level, the other
 * screens under `screens`. A screen the plan changed shows its dry-run model; a screen not shown is null.
 */
const dryRunView = (root: Model, models: ReadonlyMap<ScreenKey, ScreenModel>): Schema.Json => {
  const viewOf = (key: ScreenKey): Schema.JsonObject | null => {
    const lease = leaseOf(root, key);

    return lease ? readView(configOf(key, lease.tab).surface, models.get(key) ?? lease.model) : null;
  };

  const screens = Object.fromEntries(SCREENS.filter(key => key !== 'sidebar').map(key => [key, viewOf(key)]));
  const top = viewOf('sidebar');

  return top ? { ...top, screens } : { screens };
};

/**
 * The page agent's tour answer: the check across the screens shown now, its steps, and the view it leads to (at
 * the end, or before the refused step). Nothing is shown here; `show` sends the plan to the root, which checks it again.
 */
export const tourAnswer = (root: Model | null, plan: PlanInput): TourAnswer => {
  if (!root) return { ok: false, at: -1, refusal: { code: 'unavailable', reason: 'the screen is not shown' } };
  const checked = checkRootTour(root, plan);
  const view = dryRunView(root, checked.models);

  return checked.ok
    ? { ok: true, steps: checked.tour.state.plan.steps.map(step => ({ tool: step.tool, say: step.say, type: step.type, effects: step.effects })), view }
    : { ok: false, at: checked.at, refusal: checked.refusal, view };
};

/** For a driver (`window.sotaiAgent.host()`): where the tour is, without its plan. */
export const tourReadout = (root: Model) => {
  const tour = tourOf(root);

  return tour ? { at: tour.state.at, status: tour.state.status, steps: tour.state.plan.steps.length } : null;
};

/**
 * Runs after every root update: announces a tour that started, moved to its next step, or finished. One
 * announcement per change, through the shared live region.
 */
export const withTourAnnouncement = (before: Model, result: Result): Result => {
  const was = tourOf(before);
  const now = tourOf(result.model);

  if (!now || now === was) return result;
  const key = noticeKey(was, now);

  if (!key) return result;
  const text = String(i18next.getFixedT(result.model.locale, 'app')(key, { at: now.state.at + 1, count: now.state.plan.steps.length }));
  const commands = result.commands ?? [];

  return { ...result, commands: [...commands, Announce({ text })] };
};

/** What a tour change says: a new tour started, the tour finished, or it moved to another step; else nothing. */
const noticeKey = (was: RootTour | null, now: RootTour): string | null => {
  if (!was || was.state.plan !== now.state.plan) return now.state.status === 'running' ? 'agentSurface.tour.started' : null;

  if (now.state.status === 'done' && was.state.status !== 'done') return 'agentSurface.tour.finished';

  return now.state.status === 'running' && now.state.at !== was.state.at ? 'agentSurface.tour.stepOf' : null;
};
