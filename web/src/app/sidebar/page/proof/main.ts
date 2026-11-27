// Spike page for the malleable UI proof: the real sidebar submodel, its real update and view, with the agent
// surface installed. A stand-in server answers the API effects (they are logged, not sent); local effects run.
// Open /malleable-proof.html?role=editor|viewer|admin&instanceAdmin=1 on the Vite dev server.
import { Effect, Schema, Predicate, Match } from 'effect';
import { Command, Port, Runtime, Subscription } from 'foldkit';
import { type Html, type HtmlBuilder } from 'foldkit/html';
import { defineMessageUnion } from 'foldkit/message';
import { initI18n } from '../../../../i18n';
import './proof.css';
import { initTheme } from '../../../../theme';
import { admit } from '../../../fk/agentSurface/surface.pure';
import { latest, originOf } from '../../../fk/agentSurface/log.pure';
import { advance, cancelTour, checkPlan, highlightSelector, startTour, stepAvailable, type PlanInput, type TourPlan, type TourState } from '../../../fk/agentSurface/tour.pure';
import { observe, pressUndo, startHost, type AgentHost, type HostResult } from '../../../fk/agentSurface/host.pure';
import { tourView } from '../../../fk/agentSurface/tourView';
import { sidebarUi } from '../agentRecord';
import { sidebarHostConfig } from '../agentForm';
import { translate } from '../viewTypes';
import { type SidebarUi } from '../model';
import { installPageAgent, pageAgentOf } from '../../../fk/agentSurface/pageAgent';
import { fixtureModel, fixtureReplies } from '../agentFixture';
import { LOCAL_EFFECTS, serverEffects, sidebarPolicy } from '../agentPolicy';
import { LoadLayout } from '../layoutCommand';
import { Message as SidebarMessage } from '../message';
import { Model as SidebarModel } from '../model';
import { update as updateSidebar } from '../update';
import { dialogsView as sidebarDialogsView, view as sidebarView } from '../view';

const params = new URLSearchParams(location.search);

const role = params.get('role') ?? 'editor';

const instanceAdmin = params.get('instanceAdmin') === '1';

const Entry = Schema.Struct({ kind: Schema.Literals(['user', 'agent', 'refused', 'effect', 'shell']), text: Schema.String });

/**
 * The agent host (`host.pure`, the same as the app root's) keeps what the screen's own model does not: the
 * message log, the undo stack, the tour and a notice. It holds sidebar models and messages, so its schema is
 * opaque here. `log` is this page's own list of what happened, for the person reading the proof.
 */
const Model = Schema.Struct({ sidebar: SidebarModel, log: Schema.mutable(Schema.Array(Entry)), host: Schema.Unknown, tour: Schema.Unknown });

type Host = AgentHost<SidebarState, SidebarMessage, SidebarUi>;

/** `tour`: the guided tour of this page, kept beside the host as the app root keeps it (ADR 0050). */
type Model = Omit<typeof Model.Type, 'host' | 'tour'> & { host: Host; tour: TourState<SidebarMessage> | null };

type SidebarState = typeof SidebarModel.Type;

type Entry = typeof Entry.Type;

const AgentCall = Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number, name: Schema.String, args: Schema.Unknown });

const Message = defineMessageUnion({
  Sidebar: { message: SidebarMessage },
  Agent: { call: AgentCall },
  /** Cmd-Z (`redo: false`) or Cmd-Shift-Z, outside text fields. */
  PressedUndo: { redo: Schema.Boolean },
  /** A tour plan the page agent checked (`checkPlan`). */
  StartedTour: { plan: Schema.Unknown },
  EndedTour: {},
  /** What the stand-in server answers to one effect: sidebar messages, applied as `system`. */
  Replied: { replies: Schema.Unknown },
});

type Message = typeof Message.Type;

const ports = { inbound: {
  agent: Port.inbound(AgentCall),
  undo: Port.inbound(Schema.Struct({ redo: Schema.Boolean })),
  tour: Port.inbound(Schema.Struct({ plan: Schema.Unknown })),
} };

const subscriptions = Subscription.make<Model, Message>()(() => ({
  agent: Port.subscriptionEntry(ports.inbound.agent, call => Message.Agent({ call })),
  undo: Port.subscriptionEntry(ports.inbound.undo, ({ redo }) => Message.PressedUndo({ redo })),
  tour: Port.subscriptionEntry(ports.inbound.tour, ({ plan }) => Message.StartedTour({ plan })),
}));

const config = sidebarHostConfig();

const tourPolicy = config.tour;

/** The stand-in server: its answers come back through the runtime, as the data layer's messages do in the app. */
const StandIn = Command.define('ProofStandInServer', {
  args: { replies: Schema.Unknown },
  messages: [Message.Replied],
  execute: ({ replies }) => Effect.sync(() => Message.Replied({ replies })),
});

/** Effects that stay in the browser run for real; the rest would reach the API and go to the stand-in server. */
const LOCAL = LOCAL_EFFECTS;

const QUIET = new Set(['LoadedLayout', 'LoadedStored', 'EffectFinished', 'ChangesCloseDue']);

const MAX_LOG = 16;

const logged = (model: Model, ...entries: ReadonlyArray<Entry>): Model => ({ ...model, log: [...entries, ...model.log].slice(0, MAX_LOG) });

/** JSON text, cut short for the log. */
const brief = (text: string): string => text.length > 90 ? `${text.slice(0, 87)}…` : text;

/**
 * One sidebar message through the host: the screen's update, then the host (log, undo, stage) and the tour.
 * `sender`: who sent it, for the host (`host` is the host's own restore). `shown`: how this page lists it.
 */
const applySidebar = (model: Model, message: SidebarMessage, sender: 'page' | 'agent' | 'host', shown: 'user' | 'agent' | null) => {
  const before = model.sidebar;
  const result = updateSidebar(before, message);
  const commands = result.commands ?? [];
  const remote = commands.filter(command => !LOCAL.has(command.name));

  const { _tag, ...args } = message;
  const shownMessages = shown ? [Entry.make({ kind: shown, text: `${_tag} ${brief(JSON.stringify(args))}` })] : [];

  const entries: Entry[] = [
    ...shownMessages,
    ...remote.map(command => Entry.make({ kind: 'effect', text: `${command.name} ${brief(JSON.stringify(command.args ?? {}))}` })),
    ...(result.outs ?? []).map(out => Entry.make({ kind: 'shell', text: brief(JSON.stringify(out)) })),
  ];

  const host = observe(config, model.host, {
    at: Date.now(), viaAgent: sender === 'agent', asSystem: sender === 'host', message, before, after: result.model, effects: serverEffects(commands),
  });

  const origin = sender === 'host' ? 'system' : originOf(config.record, message._tag, sender === 'agent');
  const tour = model.tour ? advance(tourPolicy, model.tour, { origin, message, before, after: result.model }) : null;
  const next = logged({ ...model, sidebar: result.model, host, tour }, ...entries.reverse());
  const replies = remote.flatMap(command => fixtureReplies(result.model, command));

  const replyCommands = replies.length ? [StandIn({ replies })] : [];

  return { model: next, commands: [
    ...commands.filter(command => LOCAL.has(command.name)).map(command => Command.mapMessage(command, (inner): Message => Message.Sidebar({ message: inner }))),
    ...replyCommands,
  ] };
};

/** Applies what a host action asks, as the root does: the restore and follow-ups as the host's own messages. */
const applyHost = (model: Model, outcome: HostResult<SidebarState, SidebarMessage, SidebarUi>) => {
  let next: Model = { ...model, host: outcome.host };
  const commands: Array<Command.Command<Message, never, never>> = [];

  const restoreMessages = outcome.restore ? [outcome.restore] : [];

  for (const message of [...restoreMessages, ...outcome.followUps]) {
    const applied = applySidebar(next, message, 'host', null);
    next = applied.model;
    // SAFETY: applySidebar maps local command messages into this proof program and replaces remote effects with StandIn.
    commands.push(...(applied.commands as Array<Command.Command<Message, never, never>>));
  }

  return { model: next, commands };
};

let current: Model | null = null;

/** Cmd-Z and Cmd-Shift-Z: UI state only (operator, 2026-11-14). A restore is the host's own message, so it makes no new step. */
const pressedUndo = (model: Model, again: boolean) => applyHost(model, pressUndo(config, model.host, model.sidebar, again));

const update = (model: Model, message: Message) => {
  // SAFETY: StandIn receives only fixtureReplies, which returns SidebarMessage values.
  const result = (() => {
    if (Predicate.isTagged(message, 'PressedUndo')) return pressedUndo(model, message.redo);

    if (Predicate.isTagged(message, 'StartedTour')) return { model: { ...model, tour: startTour(/* SAFETY: StartedTour is created only after checkPlan accepted a tour for SidebarMessage. */ message.plan as TourPlan<SidebarMessage>) } };

    // Ending a running tour cancels it; ending a finished one only takes the panel away.
    if (Predicate.isTagged(message, 'EndedTour')) return { model: { ...model, tour: model.tour ? cancelTour(model.tour) : null } };

    if (Predicate.isTagged(message, 'Replied')) {
      let next = model;
      const commands: Array<Command.Command<Message, never, never>> = [];

      for (const reply of message.replies as ReadonlyArray<SidebarMessage>) {
        const applied = applySidebar(next, reply, 'page', null);
        next = applied.model;
        // SAFETY: applySidebar maps local command messages into this proof program and replaces remote effects with StandIn.
        commands.push(...(applied.commands as Array<Command.Command<Message, never, never>>));
      }

      return { model: next, commands };
    }

    if (Predicate.isTagged(message, 'Sidebar')) return applySidebar(model, message.message, 'page', QUIET.has(message.message._tag) ? null : 'user');

    if (!Predicate.isTagged(message, 'Agent')) return { model };
    // The page bridge admitted this call; it is admitted again against the model it meets, as the root does.
    const admission = admit(sidebarPolicy, model.sidebar, { name: message.call.name, args: message.call.args });

    if (Predicate.isTagged(admission, 'Refused')) return { model: logged(model, { kind: 'refused', text: `${message.call.name} → ${admission.refusal.code}: ${admission.refusal.reason}` }) };

    return applySidebar(model, admission.message, 'agent', 'agent');
  })();

  current = result.model;

  return result;
};

const COLORS: Record<Entry['kind'], string> = { user: 'text-foreground', agent: 'text-accent', refused: 'text-danger', effect: 'text-warning', shell: 'text-muted' };

const statusPanels = (model: Model, h: HtmlBuilder<Message>): ReadonlyArray<Html> => {
  const tourPanel = model.tour ? [h.div([h.Class('mb-4 max-w-md')], tourView(h, {
      state: model.tour, selector: highlightSelector(tourPolicy, model.tour),
      away: model.tour.status === 'running' ? stepAvailable(tourPolicy, model.tour, model.sidebar)?.reason ?? null : null,
      t: translate('en'), onEnd: Message.EndedTour(),
    }))] : [];

  const noticePanel = model.host.notice ? [h.p([h.Id('proof-notice'), h.Role('status'), h.Class('mb-3 max-w-md rounded border border-border bg-surface px-2 py-1 text-sm')], [translate('en')(model.host.notice.key, model.host.notice.values)])] : [];

  return [...tourPanel, ...noticePanel];
};

const view = (model: Model, h: HtmlBuilder<Message>): Html => h.div([h.Class('flex h-screen bg-background text-foreground')], [
  h.aside([h.DataAttribute('sotai-sidebar', ''), h.Class('flex h-full w-72 shrink-0 flex-col border-r border-border bg-surface-muted')], [
    h.submodel({
      slotId: 'proof-sidebar', view: sidebarView, model: model.sidebar,
      viewInputs: { locale: 'en', assistant: () => h.div([h.Class('px-2 py-1 text-xs text-muted')], ['(assistant toggle: React, not in this proof)']) },
      toParentMessage: (message: SidebarMessage) => Message.Sidebar({ message }),
    }),
  ]),
  // The sidebar's dialogs, beside the sidebar as in the app shell.
  h.submodel({
    slotId: 'proof-sidebar-dialogs', view: sidebarDialogsView, model: model.sidebar, viewInputs: { locale: 'en' },
    toParentMessage: (message: SidebarMessage) => Message.Sidebar({ message }),
  }),
  h.main([h.Class('min-w-0 flex-1 overflow-y-auto p-6')], [
    ...statusPanels(model, h),
    h.h1([h.Class('text-lg font-semibold')], ['Malleable UI proof: the page tree']),
    h.p([h.Class('mt-1 max-w-2xl text-sm text-muted')], [
      `Signed in as ${model.sidebar.context.userName}, ${role} of "Acme Handbook"${instanceAdmin ? ', instance admin' : ''}. The sidebar on the left is the real Foldkit sidebar. `,
      'window.sotaiAgent drives it through the agent surface; clicks and agent calls go through the same update. Server effects are answered by a stand-in and listed below.',
    ]),
    h.h2([h.Class('mt-5 text-xs font-semibold uppercase tracking-wide text-muted')], ['Log (newest first)']),
    h.ol([h.Id('proof-log'), h.Class('mt-2 flex flex-col gap-1 font-mono text-xs')], model.log.map((entry, index) =>
      h.li([h.Key(`${model.log.length}-${index}-${entry.text}`), h.DataAttribute('kind', entry.kind), h.Class(COLORS[entry.kind])], [`${entry.kind.padEnd(7, ' ')} ${entry.text}`]))),
    h.h2([h.Class('mt-5 text-xs font-semibold uppercase tracking-wide text-muted')], [`Message log: person and agent (${model.host.log.next} recorded, undo ${model.host.undo.done.length}, redo ${model.host.undo.undone.length})`]),
    h.ol([h.Id('proof-messages'), h.Class('mt-2 flex flex-col gap-0.5 font-mono text-xs')], latest(model.host.log, ['person', 'agent'], 10).map(entry =>
      h.li([h.Key(`m-${entry.index}`), h.DataAttribute('origin', entry.origin), h.Class(entry.origin === 'agent' ? 'text-accent' : 'text-foreground')],
        [`#${entry.index} ${entry.origin.padEnd(6, ' ')} ${entry.tag}${entry.effects.length ? ` → ${entry.effects.join(', ')}` : ''}${entry.message === null ? ' (payload not kept)' : ''}`]))),
    h.h2([h.Class('mt-5 text-xs font-semibold uppercase tracking-wide text-muted')], ['Agent view: layout']),
    h.pre([h.Id('proof-layout'), h.Class('mt-2 rounded bg-surface p-2 font-mono text-xs')], [JSON.stringify(model.sidebar.layout)]),
  ]),
]);

await initI18n();

initTheme();

const memberships = Match.value(role).pipe(
  Match.when('admin', () => ({ one: 'admin', finance: 'viewer' })),
  Match.when('viewer', () => ({ one: 'viewer', finance: 'viewer' })),
  Match.orElse(() => ({ one: 'editor', finance: 'viewer' })),
);

// One invented person per role, so each keeps a layout of their own on this browser.
const person = Match.value(role).pipe(
  Match.when('editor', () => ({ subject: 'user-ada', userName: 'Ada Example' })),
  Match.when('admin', () => ({ subject: 'user-ben', userName: 'Ben Example' })),
  Match.orElse(() => ({ subject: 'user-cy', userName: 'Cy Example' })),
);

const sidebar = fixtureModel({ memberships, isAdmin: instanceAdmin, ...person });

const handle = Runtime.embed(Runtime.makeElement({
  Model: /* SAFETY: This proof initializes the opaque host with startHost and changes it only through host functions; the runtime schema intentionally leaves host opaque. */ Model as Schema.Codec<Model>,
  init: () => {
    const model: Model = { sidebar, log: [], host: startHost(config, sidebar), tour: null };
    current = model;

    return { model, commands: [Command.mapMessage(LoadLayout({ subject: sidebar.context.subject }), (inner): Message => Message.Sidebar({ message: inner }))] };
  },
  update, view, subscriptions, ports,
  container: document.getElementById('proof-mount')!,
}));

const agent = pageAgentOf(sidebarPolicy, () => current ? { model: current.sidebar, generation: 1, lifetime: 1 } : null, call => handle.ports.agent.send(call));

// The proof shows refusals too: a refused call is also sent on, and `update` refuses it again and logs it.
installPageAgent({ ...agent, call: async (name, args) => {
  const result = await agent.call(name, args);

  if (!result.ok) { handle.ports.agent.send({ generation: 1, lifetime: 1, name, args: args ?? {} }); await new Promise(resolve => setTimeout(resolve, 0)); }

  return result;
} });

// Cmd-Z and Cmd-Shift-Z go to the host, except in a text field, which keeps its own undo.
document.addEventListener('keydown', event => {
  if (!(event.metaKey || event.ctrlKey) || event.altKey || event.key.toLowerCase() !== 'z') return;
  // SAFETY: a keydown on the document targets an element or nothing; it is only read for its tag and editability.
  const target = event.target as HTMLElement | null;

  if (target && (target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'))) return;
  event.preventDefault();
  handle.ports.undo.send({ redo: event.shiftKey });
});

/**
 * The tour: the agent proposes a plan, the page checks it by a dry run and shows it. Nothing is dispatched.
 * An in-page agent calls these; the MCP server has the same check as `tour.propose`.
 */
const tourAnswer = (input: PlanInput, start: boolean) => {
  if (!current) return { ok: false as const, at: -1, refusal: { code: 'unavailable' as const, reason: 'the screen is not shown' } };
  const result = checkPlan(tourPolicy, current.sidebar, input);

  if (result.ok && start) handle.ports.tour.send({ plan: result.plan });

  return result.ok ? { ok: true as const, steps: result.plan.steps.map(step => ({ tool: step.tool, say: step.say, type: step.type, effects: step.effects })), view: result.view } : result;
};

/** `checkTour` only runs the plan and returns the view it leads to, so an agent can plan step by step; `proposeTour` also shows it. */
const checkTour = (input: PlanInput) => tourAnswer(input, false);

const proposeTour = (input: PlanInput) => tourAnswer(input, true);

(/* SAFETY: This proof and installPageAgent own these browser-global extensions; the DOM library does not declare them. */ globalThis as { sotaiAgent?: object }).sotaiAgent = { ...(/* SAFETY: This proof and installPageAgent own these browser-global extensions; the DOM library does not declare them. */ globalThis as { sotaiAgent?: object }).sotaiAgent, checkTour, proposeTour };

/** For the proof driver only: what the host holds. Not part of the agent surface. */
(/* SAFETY: This proof and installPageAgent own these browser-global extensions; the DOM library does not declare them. */ globalThis as { sotaiProof?: object }).sotaiProof = {
  tour: () => current?.tour ? { at: current.tour.at, status: current.tour.status, steps: current.tour.plan.steps.length } : null,
  undo: () => current ? { done: current.host.undo.done.map(entry => `${entry.kind}:${entry.tag}`), undone: current.host.undo.undone.map(entry => `${entry.kind}:${entry.tag}`) } : null,
  messages: () => current ? latest(current.host.log, ['person', 'agent', 'system'], 400).map(entry => ({ index: entry.index, origin: entry.origin, tag: entry.tag, kept: entry.message !== null, effects: entry.effects })) : [],
  ui: () => current ? sidebarUi(current.sidebar) : null,
};

(/* SAFETY: This proof and installPageAgent own these browser-global extensions; the DOM library does not declare them. */ globalThis as { proofReady?: boolean }).proofReady = true;
