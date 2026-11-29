import { Predicate, Match } from 'effect';
import { type Update } from 'foldkit';
import i18next from 'i18next';
import { announcement, observe, startHost, type AgentHost, type HostConfig, type Notice } from '../agentSurface/host.pure';
import { emptyOrder, recordStep, type ScreenOrder, type ScreenStack } from '../agentSurface/screens.pure';
import { type UiState } from '../agentSurface/undo.pure';
import { type Policy } from '../agentSurface/surface.pure';
import { sidebarHostConfig } from '../../sidebar/page/agentForm';
import { headerHostConfig } from '../../header/native/agentHeader';
import { settingsHostConfig } from '../../settings/page/agentSettings';
import { parseTab } from '../../settings/appearanceLogic';
import { Announce } from './agentCommands';
import { observeTour } from './tourHost';
import { type Message } from './message';
import { type Model } from './model';
import { type Message as SidebarMessage } from '../../sidebar/page/message';
import { type Model as SidebarModel } from '../../sidebar/page/model';
import { type Message as HeaderMessage } from '../../header/native/message';
import { type Model as HeaderModel } from '../../header/native/model';
import { type Message as SettingsMessage } from '../../settings/page/message';
import { type Model as SettingsModel } from '../../settings/page/model';
import { type Resources } from './update';

type Result = Update.Return<Model, Message, Resources>;

/** Who sent a screen message: the agent (admitted), the host itself (a restore), or the page (the person's controls and data replies; the record policy tells them apart). */
export type Sender = 'page' | 'agent' | 'host';

export const SCREENS = ['sidebar', 'header', 'settings'] as const;

export type ScreenKey = typeof SCREENS[number];

/** A message of one screen on the surface. */
export type ScreenMessage = SidebarMessage | HeaderMessage | SettingsMessage;

/** The model of one screen on the surface. */
export type ScreenModel = SidebarModel | HeaderModel | SettingsModel;

// The hosts hold each screen's own model and message types; here they meet as one map, typed by the unions of the screens.
export type AnyHost = AgentHost<ScreenModel, ScreenMessage, UiState>;

type AnyConfig = HostConfig<ScreenModel, ScreenMessage, UiState>;

type Slot = Readonly<{ generation: number; lifetime: number; tab: string | null; host: AnyHost }>;

/** What `Model.agent` holds: one slot per screen shown, the undo order across them, and which screen spoke last. */
export type AgentState = Readonly<{ order: ScreenOrder; slots: Readonly<Partial<Record<ScreenKey, Slot>>>; lastNotice: ScreenKey | null }>;

/** Where a screen is now: its model, the lease its messages carry, and (settings) the tab from the address. */
type Lease = Readonly<{ model: ScreenModel; generation: number; lifetime: number; tab: string | null }>;

export const leaseOf = (root: Model, key: ScreenKey): Lease | null => {
  if (!root.session) return null;

  switch (key) {
    case 'sidebar': {
      const sidebar = root.sidebar?.model;

      return sidebar ? { model: sidebar, generation: sidebar.context.generation, lifetime: sidebar.context.lifetime, tab: null } : null;
    }

    case 'header': {
      const header = root.header?.model;

      return header ? { model: header, generation: header.context.generation, lifetime: header.context.lifetime, tab: null } : null;
    }

    case 'settings': return Predicate.isTagged(root.child, 'SpaceSettings')
      ? { model: root.child.model, generation: root.session.reporter, lifetime: root.child.lifetime, tab: parseTab(new URLSearchParams(root.location.search).get('tab')) }
      : null;
  }
};

const configs = new Map<string, AnyConfig>();

/** A screen's host configuration; the settings page's depends on the open tab. Built once per screen and tab. */
export const configOf = (key: ScreenKey, tab: string | null): AnyConfig => {
  const id = `${key}:${tab ?? ''}`;
  let config = configs.get(id);

  if (!config) {
    // SAFETY: The screen key pairs each erased config with its own model and Message. Settings leases use parseTab.
    config = Match.value(key).pipe(
      Match.when('sidebar', () => sidebarHostConfig()),
      Match.when('header', () => headerHostConfig()),
      Match.orElse(() => settingsHostConfig(tab as Parameters<typeof settingsHostConfig>[0])),
    ) as AnyConfig;
    configs.set(id, config);
  }

  return config;
};

export const policyOf = (root: Model, key: ScreenKey): Policy<ScreenModel, ScreenMessage> | null => {
  const lease = leaseOf(root, key);

  return lease ? configOf(key, lease.tab).surface : null;
};

// SAFETY: withState is the only writer of this opaque model field and always stores AgentState.
export const stateOf = (root: Model): AgentState | null => root.agent as AgentState | null;

/** The host of a screen shown now, or null when the surface is off or the screen is not shown. */
export const hostOf = (root: Model, key: ScreenKey): AnyHost | null => {
  const slot = stateOf(root)?.slots[key];
  const lease = leaseOf(root, key);

  return slot && lease && slot.generation === lease.generation && slot.lifetime === lease.lifetime && slot.tab === lease.tab ? slot.host : null;
};

export const stackOf = (host: AnyHost): ScreenStack => ({ done: host.undo.done.length, undone: host.undo.undone.length, last: host.undo.done.at(-1)?.index ?? null });

export const withState = (root: Model, state: AgentState): Model => ({ ...root, agent: state });

/**
 * Puts a screen's new host in its slot and keeps the order in step (`order` when the caller computed it). When the
 * order's redo list empties (a push), every other host's redo empties too, so a redo never reaches past a newer step.
 */
export const withHost = (root: Model, key: ScreenKey, host: AnyHost, order?: ScreenOrder): Model => {
  const state = stateOf(root);
  const slot = state?.slots[key];

  if (!state || !slot) return root;
  const next = order ?? recordStep(state.order, key, stackOf(slot.host), stackOf(host));
  const slots: Partial<Record<ScreenKey, Slot>> = { ...state.slots, [key]: { ...slot, host } };

  if (next.undone.length === 0) for (const other of SCREENS) {
    const otherSlot = slots[other];

    if (other !== key && otherSlot?.host.undo.undone.length) slots[other] = { ...otherSlot, host: { ...otherSlot.host, undo: { ...otherSlot.host.undo, undone: [] } } };
  }

  return withState(root, { ...state, order: next, slots });
};

/** Feeds one screen step to its host and the order. */
export const observeScreen = (screenRoot: Model, key: ScreenKey, message: ScreenMessage, before: ScreenModel, after: ScreenModel, sender: Sender): Model => {
  // The guided tour sees every screen step, with or without the agent surface (ADR 0050).
  const root = observeTour(screenRoot, { key, message, before, after, sender });
  const host = hostOf(root, key);
  const lease = leaseOf(root, key);

  if (!host || !lease) return root;
  const config = configOf(key, lease.tab);

  // Spike: wall-clock time in update, for the log's timestamps only; nothing decides on it.
  const next = observe(config, host, {
    at: Date.now(), viaAgent: sender === 'agent', asSystem: sender === 'host', message, before, after,
    effects: config.surface.effects?.(before, message) ?? [],
  });

  const stepped = withHost(root, key, next);
  // A person or agent step clears its screen's notice (`observe`); the panel then shows this screen's notice, so an
  // older notice of another screen does not stay on screen. A data reply (`system`) changes nothing here.
  const origin = next.log.next > host.log.next ? next.log.entries.at(-1)?.origin : undefined;

  // SAFETY: This path already holds an active agent host; withHost and withState preserve its AgentState.
  return origin === 'person' || origin === 'agent' ? withState(stepped, { ...(stateOf(stepped) as AgentState), lastNotice: key }) : stepped;
};

/** The undo order without one screen's items: what is left when that screen's host goes. */
const withoutScreen = (order: ScreenOrder, key: ScreenKey): ScreenOrder =>
  ({ done: order.done.filter(entry => entry.screen !== key), undone: order.undone.filter(entry => entry.screen !== key) });

/**
 * Runs after every root update. A screen that appears gets a host; one that goes (or starts again: a new session,
 * shell or route lifetime) loses its host and its place in the order. A new settings tab keeps the host but drops its
 * stage marker: the edited values stay in the form, unsaved. Then the newest notice of any screen is announced.
 */
export const withAgentHost = (before: Model, result: Result): Result => {
  const root = result.model;

  if (!root.agentSurface) return result;
  const old: AgentState = stateOf(root) ?? { order: emptyOrder, slots: {}, lastNotice: null };
  let order = old.order;
  const slots: Partial<Record<ScreenKey, Slot>> = {};

  for (const key of SCREENS) {
    const lease = leaseOf(root, key);
    const slot = old.slots[key];

    if (lease && slot && slot.generation === lease.generation && slot.lifetime === lease.lifetime) {
      slots[key] = slot.tab === lease.tab ? slot : { ...slot, tab: lease.tab, host: { ...slot.host, stage: null } };
      continue;
    }

    if (slot) order = withoutScreen(order, key);

    if (lease) slots[key] = { generation: lease.generation, lifetime: lease.lifetime, tab: lease.tab, host: startHost(configOf(key, lease.tab), lease.model) };
  }

  const next = withState(root, { order, slots, lastNotice: old.lastNotice });

  for (const key of SCREENS) {
    const after = hostOf(next, key);
    const notice = after ? announcement(hostOf(before, key), after) : null;

    const resultCommands = result.commands ?? [];

    if (notice) return {
      model: withState(next, { ...(/* SAFETY: This path already holds an active agent host; withHost and withState preserve its AgentState. */ stateOf(next) as AgentState), lastNotice: key }),
      commands: [...resultCommands, Announce({ text: say(next, notice) })],
    };
  }

  return { ...result, model: next };
};

const say = (root: Model, notice: Notice): string => String(i18next.getFixedT(root.locale, 'app')(notice.key, notice.values));
