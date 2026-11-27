import { type Schema } from 'effect';
// Spike (malleable UI): one page agent over several screens. Each tool name starts with its screen (`sidebar.`,
// `header.`, `settings.`); a call goes to that screen's own page agent, so each screen admits its own calls.
import { type CallResult, type PageAgent, type TourAnswer } from './pageAgent';
import { type PlanInput } from './tour.pure';

const HIDDEN = (name: string): CallResult => ({ ok: false, refusal: { code: 'hidden', reason: `${name} is not a tool of this page` } });

/**
 * `agents()` gives the page agent of each screen shown now (built fresh, so a screen's policy may depend on its state,
 * such as the open settings tab). `primary` names the screen whose view is the top level of `view()`, as it was before
 * other screens joined; the others are under `screens`.
 */
export const combineAgents = (
  primary: string, agents: () => Readonly<Record<string, PageAgent | null>>, read: () => Schema.Json,
  /** The root's guided tour over all screens (ADR 0050): checks a plan, and with `show` also shows it. */
  tour: (plan: PlanInput, show: boolean) => TourAnswer,
): PageAgent => {
  const screenOf = (name: string): PageAgent | null => {
    const all = agents();
    const key = Object.keys(all).find(screen => name.startsWith(`${screen}.`));

    return key ? all[key] ?? null : null;
  };

  return {
    tools: () => Object.values(agents()).flatMap(agent => agent?.tools() ?? []),
    view: () => {
      const all = agents();
      const top = all[primary]?.view() ?? null;
      const screens = Object.fromEntries(Object.entries(all).filter(([key]) => key !== primary).map(([key, agent]) => [key, agent?.view() ?? null]));

      return top ? { ...top, screens } : { screens };
    },
    call: async (name, args) => { const agent = screenOf(name);

 return agent ? agent.call(name, args) : HIDDEN(name); },
    checkTour: plan => tour(plan, false),
    proposeTour: plan => tour(plan, true),
    host: read,
  };
};
