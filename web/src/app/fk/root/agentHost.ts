import { Predicate, Schema } from 'effect';
import { type Update } from 'foldkit';
import { acceptStage, agentUndoneNotice, pressUndo, rejectStage, undoAgent, type HostResult } from '../agentSurface/host.pure';
import { type PlanInput } from '../agentSurface/tour.pure';
import { latest } from '../agentSurface/log.pure';
import { admit, admitSecret, toolList, type Tool } from '../agentSurface/surface.pure';
import { afterOriginUndo, afterPress, nextScreen, type ScreenOrder } from '../agentSurface/screens.pure';
import { type UiState } from '../agentSurface/undo.pure';
import { stagedCount } from '../agentSurface/stage.pure';
import { ClearSecrets, ReadAgentMarks } from './agentCommands';
import { splitMark } from '../agentSurface/cue.pure';
import { type Message } from './message';
import { type Model } from './model';
import { type Resources } from './update';
import { startedTour, tourReadout } from './tourHost';
import { configOf, hostOf, leaseOf, SCREENS, stackOf, stateOf, withHost, withState, type AgentState, type AnyHost, type ScreenKey, type ScreenMessage, type ScreenModel, type Sender } from './agentHostState';

type Result = Update.Return<Model, Message, Resources>;

// Spike (malleable UI): the root's agent hosts, behind `sotai:agent-surface` (off by default).
// Each screen on the surface (sidebar, header, space settings page) has its own host (`fk/agentSurface/host.pure`):
// its message log, Cmd-Z over its UI state, its guided tour and its staged form values. The root keeps one undo order
// across them (`screens.pure`), so Cmd-Z undoes the newest step of any screen and Cmd-Alt-Z undoes the agent on all.
// What a host asks back (a restore, secret fields to empty) goes through that screen's own update as `system`.
// Remove with the spike, or move to each screen when the surface is adopted.

/** How the root applies a message to one screen (its own update, with the sender for the host). */
export type Appliers = Readonly<Record<ScreenKey, (root: Model, message: ScreenMessage, sender: Sender) => Result>>;

/** Applies what a host action asks: the restore, the cleared secrets, then the follow-up messages, all as `system`. */
const applyHost = (root: Model, key: ScreenKey, outcome: HostResult<ScreenModel, ScreenMessage, UiState>, apply: Appliers[ScreenKey], order?: ScreenOrder): Result => {
  let next = withHost(root, key, outcome.host, order);
  const commands: Array<NonNullable<Result['commands']>[number]> = [];

  if (outcome.clearSecrets.length) commands.push(ClearSecrets({ ids: [...outcome.clearSecrets] }));

  const restoreMessages = outcome.restore ? [outcome.restore] : [];

  for (const message of [...restoreMessages, ...outcome.followUps]) {
    const applied = apply(next, message, 'host');
    next = applied.model;
    const appliedCommands = applied.commands ?? [];

    commands.push(...appliedCommands);
  }

  return { model: next, commands };
};

/** Cmd-Z / Cmd-Shift-Z go to the screen that holds the newest step; Cmd-Alt-Z (`agent`) undoes the agent on every screen. */
export const agentUndo = (root: Model, generation: number, redo: boolean, agent: boolean, apply: Appliers): Result => {
  const state = stateOf(root);

  if (!state || root.session?.reporter !== generation) return { model: root };

  if (agent) {
    const withAgentSteps = SCREENS.filter(key => { const host = hostOf(root, key);

 return host && (host.stage || host.undo.done.some(entry => entry.origin === 'agent')); });
    // With no agent step anywhere, one screen still answers, so the person hears that there is nothing to undo.

    const keys = withAgentSteps.length ? withAgentSteps : SCREENS.filter(key => hostOf(root, key)).slice(0, 1);
    let next = root;
    const commands: Array<NonNullable<Result['commands']>[number]> = [];
    let count = 0, kept = 0;

    for (const key of keys) {
      const host = hostOf(next, key)!;
      const lease = leaseOf(next, key)!;
      const outcome = undoAgent(configOf(key, lease.tab), host, lease.model);
      const values = outcome.host.notice?.values ?? {};
      count += Number(values['count'] ?? 0); kept += Number(values['kept'] ?? 0);
      // One action, one notice: each screen keeps the notice it had, and the first screen states the totals below.
      const quiet = key === keys[0] ? outcome.host : { ...outcome.host, notice: host.notice, noticeSeq: host.noticeSeq };
      // SAFETY: This path already holds an active agent host; withHost and withState preserve its AgentState.
      const applied = applyHost(next, key, { ...outcome, host: quiet }, apply[key], (stateOf(next) as AgentState).order);
      next = applied.model;
      const appliedCommands2 = applied.commands ?? [];

      commands.push(...appliedCommands2);
    }

    const first = hostOf(next, keys[0]!);

    if (first) next = withHost(next, keys[0]!, { ...first, notice: agentUndoneNotice(count, kept) }, (/* SAFETY: This path already holds an active agent host; withHost and withState preserve its AgentState. */ stateOf(next) as AgentState).order);
    const remaining = Object.fromEntries(SCREENS.map(key => [key, (hostOf(next, key)?.undo.done ?? []).map(entry => entry.index)]));
    // SAFETY: This path already holds an active agent host; withHost and withState preserve its AgentState.
    const order = afterOriginUndo((stateOf(next) as AgentState).order, remaining);

    // Undo by origin empties the redo order, so no screen keeps a redo entry the order no longer names (Bend spec Q11).
    for (const key of SCREENS) {
      const host = hostOf(next, key);

      if (host?.undo.undone.length) next = withHost(next, key, { ...host, undo: { ...host.undo, undone: [] } }, order);
    }

    // SAFETY: This path already holds an active agent host; withHost and withState preserve its AgentState.
    return { model: withState(next, { ...(stateOf(next) as AgentState), order }), commands };
  }

  const key = (/* SAFETY: Only SCREENS keys enter this root’s ScreenOrder; nextScreen returns one of those recorded keys or null. */ nextScreen(state.order, redo) as ScreenKey | null) ?? SCREENS.find(candidate => hostOf(root, candidate)) ?? null;
  const host = key ? hostOf(root, key) : null;
  const lease = key ? leaseOf(root, key) : null;

  if (!key || !host || !lease) return { model: root };
  const outcome = pressUndo(configOf(key, lease.tab), host, lease.model, redo);

  return applyHost(root, key, outcome, apply[key], afterPress(state.order, key, redo, stackOf(host), stackOf(outcome.host)));
};

/** The person keeps or reverts a screen's staged values. */
export const choseStage = (root: Model, key: ScreenKey, keep: boolean, apply: Appliers[ScreenKey]): Result => {
  const host = hostOf(root, key);
  const lease = leaseOf(root, key);

  if (!host || !lease) return { model: root };

  if (keep) return { model: withHost(root, key, acceptStage(host)) };

  return applyHost(root, key, rejectStage(configOf(key, lease.tab), host, lease.model), apply);
};

/** A panel control keeps the generation of the view that rendered it. */
export const agentPanelMessage = (root: Model, message: ReturnType<typeof Message.AgentPanel>, apply: Appliers): Result => {
  if (root.session?.reporter !== message.generation) return { model: root };

  if (message.action === 'toggleDetails') return { model: { ...root, agentDetails: !root.agentDetails } };

  if (message.action === 'readMarks') return { model: root, commands: [ReadAgentMarks({ generation: message.generation })] };

  return agentUndo(root, message.generation, false, true, apply);
};

/**
 * Keeps the drawn marks the agent may drive now: a click mark whose message its screen admits (so a person-only menu
 * item such as Sign out is left out), and a typing mark of a listed tool. A mark of an earlier session is dropped.
 */
export const agentMarks = (root: Model, message: ReturnType<typeof Message.AgentMarks>): Model => {
  if (!root.agentSurface || root.session?.reporter !== message.generation) return root;
  const listed = new Set(toolsNow(root).map(tool => tool.name));
  const clicks = message.clicks.filter(mark => {
    const call = splitMark(mark);
    const key = call ? screenOfTool(call.name) : null;
    const lease = key ? leaseOf(root, key) : null;

    return call && key && lease ? !Predicate.isTagged(admit(configOf(key, lease.tab).surface, lease.model, call), 'Refused') : false;
  });

  return { ...root, agentOutline: { clicks, typing: message.typing.filter(tag => listed.has(tag)) } };
};

/** The tools of the screens shown now, as the page agent lists them (`tools()`): what the cue shows and outlines. */
export const toolsNow = (root: Model): ReadonlyArray<Tool> => SCREENS.flatMap(key => {
  const lease = leaseOf(root, key);

  return lease ? toolList(configOf(key, lease.tab).surface, lease.model) : [];
});

/** The screen whose tools a name belongs to, by its prefix (`sidebar.`, `header.`, `settings.`). */
export const screenOfTool = (name: string): ScreenKey | null => SCREENS.find(key => name.startsWith(`${key}.`)) ?? null;

/**
 * A plan from the page agent, while its first step's screen is still the one the agent saw: checked again across
 * the screens shown now (`tourHost.ts`), and shown only if it still holds.
 */
export const proposedTour = (root: Model, generation: number, lifetime: number, plan: PlanInput): Model => {
  const first = plan.steps[0]?.tool;
  const key = Predicate.isString(first) ? screenOfTool(first) : null;
  const lease = key ? leaseOf(root, key) : null;

  return key && hostOf(root, key) && lease && lease.generation === generation && lease.lifetime === lifetime ? startedTour(root, plan) : root;
};

/** An agent call, admitted again against the screen it meets. */
export const agentCall = (root: Model, generation: number, lifetime: number, name: string, args: Schema.Json, apply: Appliers): Result => {
  const key = screenOfTool(name);
  const lease = key ? leaseOf(root, key) : null;

  if (!key || !lease || lease.generation !== generation || lease.lifetime !== lifetime) return { model: root };
  const admission = admit(configOf(key, lease.tab).surface, lease.model, { name, args });

  return Predicate.isTagged(admission, 'Accepted') ? apply[key](root, admission.message, 'agent') : { model: root };
};

/** The page agent wrote a secret field. Admitted again without the value; the screen learns only that it is filled. */
export const secretFilled = (root: Model, generation: number, lifetime: number, name: string, apply: Appliers): Result => {
  const key = screenOfTool(name);
  const lease = key ? leaseOf(root, key) : null;

  if (!key || !lease || !hostOf(root, key) || lease.generation !== generation || lease.lifetime !== lifetime) return { model: root };
  const admission = admitSecret(configOf(key, lease.tab).surface, lease.model, { name, args: undefined }, false);

  return Predicate.isTagged(admission, 'Accepted') ? apply[key](root, admission.filled, 'agent') : { model: root };
};

const readoutOf = (host: AnyHost) => ({
  // `latest` is newest first; a driver reads them oldest first.
  messages: [...latest(host.log, ['person', 'agent', 'system'], 400)].reverse().map(entry => ({ index: entry.index, origin: entry.origin, tag: entry.tag, kept: entry.message !== null, effects: entry.effects })),
  undo: { done: host.undo.done.map(entry => `${entry.kind}:${entry.tag}`), undone: host.undo.undone.map(entry => `${entry.kind}:${entry.tag}`) },
  stage: host.stage ? { form: host.stage.form, fields: Object.keys(host.stage.after), secrets: [...host.stage.secrets] } : null,
  notice: host.notice?.key ?? null,
});

/**
 * What `window.sotaiAgent.host()` shows a driver, without payloads and never a secret: the sidebar's host at the top
 * level (as before), each other screen's under `screens`, and the cross-screen undo order.
 */
export const hostReadout = (root: Model | null) => {
  const sidebar = root ? hostOf(root, 'sidebar') : null;

  if (!root || !sidebar) return null;
  const state = stateOf(root)!;

  return {
    ...readoutOf(sidebar),
    tour: tourReadout(root),
    screens: Object.fromEntries(SCREENS.flatMap(key => {
      if (key === 'sidebar') return [];
      const host = hostOf(root, key);

      return [[key, host ? readoutOf(host) : null]];
    })),
    order: { done: state.order.done.map(entry => entry.screen), undone: state.order.undone.map(entry => entry.screen) },
  };
};

/**
 * For the agent panel: the newest notice, and how many agent steps Cmd-Alt-Z would undo. Null only when this browser
 * did not opt in: with the surface on, the panel is always drawn (JOS-39).
 */
export const panelOf = (root: Model) => {
  if (!root.agentSurface) return null;
  const state = stateOf(root);

  if (!state) return { notice: null, agentSteps: 0 };

  const noticeHost = state.lastNotice ? hostOf(root, state.lastNotice) : null;

  return {
    notice: noticeHost?.notice ?? null,
    agentSteps: SCREENS.reduce((sum, key) => { const host = hostOf(root, key);

 return sum + (host ? host.undo.done.filter(entry => entry.origin === 'agent' && entry.kind === 'local').length + (host.stage ? stagedCount(host.stage) : 0) : 0); }, 0),
  };
};

export const stagedCountOf = (root: Model, key: ScreenKey): number | null => {
  const stage = hostOf(root, key)?.stage;

  return stage ? Object.keys(stage.after).length + stage.secrets.length : null;
};

export const tourPolicyOf = (key: ScreenKey, tab: string | null) => configOf(key, tab).tour;
