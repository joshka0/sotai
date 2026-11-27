import {  Schema, Match } from 'effect';
// Spike (malleable UI): the agent host of one screen. Pure: no DOM, no I/O.
//
// The host keeps what the screen's own model does not: the message log, the undo stack, the agent's staged form
// proposal and a notice for the person. The guided tour is the root's (`tours.pure.ts`, ADR 0050); the host config
// only carries the screen's tour policy. The proof page and the app root both hold
// one and feed it every message the screen takes. The host never sends a message itself: it returns the
// restore message for the caller to apply as `system`, and the DOM work (secret fields) as data.
import { startLog, record, originOf, type MessageLog, type Origin, type RecordPolicy } from './log.pure';
import { type Policy } from './surface.pure';
import { type TourPolicy } from './tour.pure';
import { emptyUndo, observeStep, undo, redo, undoOrigin, type Facts, type UiState, type UndoState } from './undo.pure';
import { observeStage, revertStage, stagedCount, type FormPolicy, type Stage } from './stage.pure';

/** A sentence for the person, as an i18n key and its values. The page shows it and announces it. */
export type Notice = Readonly<{ key: string; values?: Readonly<Record<string, string | number>> }>;

export type HostConfig<Model, Msg, Ui extends UiState> = Readonly<{
  surface: Policy<Model, Msg>;
  record: RecordPolicy<Model, Msg>;
  tour: TourPolicy<Model, Msg>;
  /** The UI state that Cmd-Z puts back. */
  ui: (model: Model) => Ui;
  /** UI fields that are unordered sets of ids (open rows): undoing the agent works per member (`undoOrigin`). */
  sets?: ReadonlySet<string>;
  /** The message that puts back some UI fields. The host's caller applies it as `system`. */
  restore: (model: Model, patch: Partial<Ui>) => Msg;
  /** Undo history belongs to one scope (the open space): when the scope changes, undo and stage start empty. */
  scope: (model: Model) => string;
  /** The forms the agent may fill by staging; none when the screen has no form on the surface. */
  form?: FormPolicy<Model, Msg>;
  /**
   * For a server step this screen can invert (star, page icon): the messages that undo and redo it, and the server
   * facts it changes, before and after. Null (or absent) keeps the step a barrier. Called with the model before the step.
   */
  inverseOf?: (before: Model, message: Msg) => Readonly<{ undo: Msg; redo: Msg; before: Facts; after: Facts }> | null;
  /** The current value of a server fact an inverse entry names (`star:page:<id>`, `icon:<pageId>`). */
  serverFact?: (model: Model, key: string) => Schema.Json;
}>;

// SAFETY: A screen Message is plain tagged JSON data (Schema tagged structs, as the log records it).
const asJson = <Msg>(message: Msg): Schema.Json => message as Schema.Json;

// SAFETY: An inverse entry stores the message its own screen's `inverseOf` gave; it goes back to that screen.
const asMessage = <Msg>(message: Schema.Json): Msg => message as Msg;

/** The UI state plus every server fact the stack's inverse entries name: what Cmd-Z checks before it acts. */
const withFacts = <Model, Msg, Ui extends UiState>(config: HostConfig<Model, Msg, Ui>, host: AgentHost<Model, Msg, Ui>, model: Model): Ui => {
  const keys = new Set([...host.undo.done, ...host.undo.undone].filter(entry => entry.kind === 'inverse').flatMap(entry => Object.keys(entry.after)));
  const serverFact = config.serverFact;

  // SAFETY: Fact keys never name a UI field, so the merge adds facts beside the UI fields without replacing one.
  return serverFact && keys.size ? { ...config.ui(model), ...Object.fromEntries([...keys].map(key => [key, serverFact(model, key)])) } as Ui : config.ui(model);
};

export type AgentHost<Model, Msg, Ui extends UiState> = Readonly<{
  log: MessageLog<Model, Msg>;
  undo: UndoState<Ui>;
  stage: Stage | null;
  notice: Notice | null;
  /**
   * Counts every notice the host sets, so the page announces a repeated notice again
   * (two Cmd-Z in a row both say "Undone").
   */
  noticeSeq: number;
}>;

/** One message the screen took: the model before and after it, and the server effects it started. */
export type Step<Model, Msg> = Readonly<{
  at: number;
  /** Host restores and cleared-secret messages are system steps, whatever their tag or viaAgent flag. */
  asSystem?: boolean;
  /** True when the message came through the agent surface, after admission (also a secret fill's `filled` message). */
  viaAgent: boolean;
  message: Msg & Schema.TaggedStruct<string, {}>['Type'];
  before: Model;
  after: Model;
  effects: ReadonlyArray<string>;
}>;

/** What one host action asks of its caller. `restore` is applied through the screen's update as `system`. */
export type HostResult<Model, Msg, Ui extends UiState> = Readonly<{
  host: AgentHost<Model, Msg, Ui>;
  restore: Msg | null;
  /** Secret fields (DOM element ids) the caller empties; their `cleared` messages are in `followUps`. */
  clearSecrets: ReadonlyArray<string>;
  /** Further messages to apply as `system` after `restore`, in order. */
  followUps: ReadonlyArray<Msg>;
}>;

export const startHost = <Model, Msg, Ui extends UiState>(config: HostConfig<Model, Msg, Ui>, model: Model): AgentHost<Model, Msg, Ui> => ({
  log: startLog(config.record, model), undo: emptyUndo(), stage: null, notice: null, noticeSeq: 0,
});

const notify = <Model, Msg, Ui extends UiState>(host: AgentHost<Model, Msg, Ui>, notice: Notice): AgentHost<Model, Msg, Ui> =>
  ({ ...host, notice, noticeSeq: host.noticeSeq + 1 });

const result = <Model, Msg, Ui extends UiState>(host: AgentHost<Model, Msg, Ui>, restore: Msg | null = null): HostResult<Model, Msg, Ui> =>
  ({ host, restore, clearSecrets: [], followUps: [] });

/**
 * Feeds one step to the log, the undo stack and the stage, in that order.
 * - origin: `originOf(config.record, tag, viaAgent)`; the log entry's index is the one the undo entry and the stage use.
 * - scope change (`config.scope(before) !== config.scope(after)`): undo empty, stage null, no undo step for this message.
 * - a person or agent step clears the notice; a `system` step keeps it.
 * - the stage sees the step through `observeStage` (stage.pure).
 */
export const observe = <Model, Msg, Ui extends UiState>(
  config: HostConfig<Model, Msg, Ui>, host: AgentHost<Model, Msg, Ui>, step: Step<Model, Msg>,
): AgentHost<Model, Msg, Ui> => {
  const origin = step.asSystem ? 'system' : originOf(config.record, step.message._tag, step.viaAgent);
  const changedScope = config.scope(step.before) !== config.scope(step.after);

  return {
    ...host,
    log: record(host.log, step.asSystem ? { ...config.record, personTags: new Set() } : config.record, { ...step, viaAgent: !step.asSystem && step.viaAgent }),
    undo: changedScope ? emptyUndo() : observeStep(host.undo, {
      index: host.log.next, origin, tag: step.message._tag, effects: step.effects,
      before: config.ui(step.before), after: config.ui(step.after),
      inverse: inverseStep(config, step),
    }),
    stage: changedScope || !config.form ? null : observeStage(config.form, host.stage, { ...step, origin, tag: step.message._tag }),
    notice: origin === 'system' ? host.notice : null,
  };
};

/** The step's inverse for the undo stack, when it started a server effect and its screen names one. */
const inverseStep = <Model, Msg, Ui extends UiState>(config: HostConfig<Model, Msg, Ui>, step: Step<Model, Msg>) => {
  const inverse = step.effects.length > 0 && config.inverseOf ? config.inverseOf(step.before, step.message) : null;

  return inverse ? { undo: asJson(inverse.undo), redo: asJson(inverse.redo), before: inverse.before, after: inverse.after } : null;
};

/**
 * Cmd-Z (`redo: false`) or Cmd-Shift-Z. Notices: `agentSurface.undo.undone` / `.redone` with a restore,
 * `.sent` when an inverse message goes to the server (in `followUps`), `.barrier` (values `{ tag }`), `.conflict`,
 * `.nothing` / `.nothingRedo`.
 */
export const pressUndo = <Model, Msg, Ui extends UiState>(
  config: HostConfig<Model, Msg, Ui>, host: AgentHost<Model, Msg, Ui>, model: Model, isRedo: boolean,
): HostResult<Model, Msg, Ui> => {
  const { state, outcome } = (isRedo ? redo : undo)(host.undo, withFacts(config, host, model));
  const next = { ...host, undo: state };

  return Match.value(outcome).pipe(
    Match.tag('Restore', (outcome) => result(notify(next, { key: `agentSurface.undo.${isRedo ? 'redone' : 'undone'}` }), config.restore(model, outcome.patch))),
    Match.tag('Invert', (outcome) => ({ ...result(notify(next, { key: 'agentSurface.undo.sent' })), followUps: [asMessage<Msg>(outcome.message)] })),
    Match.tag('Barrier', (outcome) => result(notify(next, { key: 'agentSurface.undo.barrier', values: { tag: outcome.entry.tag } }))),
    Match.tag('Conflict', (_outcome) => result(notify(next, { key: 'agentSurface.undo.conflict' }))),
    Match.tag('Nothing', (_outcome) => result(notify(next, { key: `agentSurface.undo.${isRedo ? 'nothingRedo' : 'nothing'}` }))),
    Match.exhaustive,
  );
};

/** The notice after undoing the agent, from what was undone (`count`) and the agent's saved steps that stay (`kept`). */
export const agentUndoneNotice = (count: number, kept: number): Notice =>
  !count && !kept ? { key: 'agentSurface.undo.agentNothing' }
    : !count ? { key: 'agentSurface.undo.agentKeptOnly', values: { count, kept } }
      : { key: kept ? 'agentSurface.undo.agentUndoneKept' : 'agentSurface.undo.agentUndone', values: { count, kept } };

/**
 * "Undo what the agent did" (ui-sdk's `undoSource('agent')`): the agent's UI steps, `undoOrigin(host.undo, 'agent', ui)`,
 * and the agent's staged form values, `revertStage` as the person's Revert does it (a field the person changed after
 * the agent keeps the person's value). The undo patch is `restore`; the stage's restore and cleared secrets follow in `followUps`.
 * Notices, with `{ count, kept }` (count = UI steps undone plus staged values reverted; kept = agent server steps
 * that stay): `agentSurface.undo.agentUndoneKept` when both are > 0, so the person hears that saved steps stay saved;
 * `agentSurface.undo.agentKeptOnly` when only saved steps remain (no plural family: English keeps one and other only);
 * `agentSurface.undo.agentUndone` when kept is 0; `agentSurface.undo.agentNothing` when both are 0.
 */
export const undoAgent = <Model, Msg, Ui extends UiState>(
  config: HostConfig<Model, Msg, Ui>, host: AgentHost<Model, Msg, Ui>, model: Model,
): HostResult<Model, Msg, Ui> => {
  const undone = undoOrigin(host.undo, 'agent', withFacts(config, host, model), config.sets);
  const staged = host.stage && config.form ? revertStage(config.form, host.stage, model) : null;
  const notice = agentUndoneNotice(undone.undone + (staged?.count ?? 0), undone.kept);

  const stagedRestore = staged?.restore ? [staged.restore] : [];
  const stagedFollowUps = staged ? [...stagedRestore, ...staged.cleared] : [];

  return {
    host: notify({ ...host, undo: undone.state, stage: staged ? null : host.stage }, notice),
    restore: undone.patch ? config.restore(model, undone.patch) : null,
    clearSecrets: staged?.clearSecrets ?? [],
    followUps: [...undone.inverses.map(message => asMessage<Msg>(message)), ...stagedFollowUps],
  };
};

/** The person keeps the agent's staged values. Notice `agentSurface.stage.accepted`. No stage: unchanged. */
export const acceptStage = <Model, Msg, Ui extends UiState>(host: AgentHost<Model, Msg, Ui>): AgentHost<Model, Msg, Ui> =>
  host.stage ? notify({ ...host, stage: null }, { key: 'agentSurface.stage.accepted' }) : host;

/**
 * The person reverts the agent's staged values: `revertStage` (stage.pure) against the model now.
 * Notice `agentSurface.stage.reverted` with `{ count }`. No stage: unchanged, nothing to apply.
 */
export const rejectStage = <Model, Msg, Ui extends UiState>(
  config: HostConfig<Model, Msg, Ui>, host: AgentHost<Model, Msg, Ui>, model: Model,
): HostResult<Model, Msg, Ui> => {
  if (!host.stage || !config.form) return result(host);
  const reverted = revertStage(config.form, host.stage, model);

  return {
    host: notify({ ...host, stage: null }, { key: 'agentSurface.stage.reverted', values: { count: reverted.count } }),
    restore: reverted.restore, clearSecrets: reverted.clearSecrets, followUps: reverted.cleared,
  };
};

/**
 * What the page announces after a host change (`before` → `after`), or null:
 * - a new notice (`noticeSeq` moved): that notice;
 * - else a stage appeared or grew: `agentSurface.stage.proposed` `{ count }`.
 */
export const announcement = <Model, Msg, Ui extends UiState>(
  before: AgentHost<Model, Msg, Ui> | null, after: AgentHost<Model, Msg, Ui>,
): Notice | null => {
  if (after.notice && after.noticeSeq !== (before?.noticeSeq ?? 0)) return after.notice;
  if (after.stage && (!before?.stage || after.stage.form !== before.stage.form || stagedCount(after.stage) > stagedCount(before.stage)))
    return { key: 'agentSurface.stage.proposed', values: { count: stagedCount(after.stage) } };

  return null;
};

export type { Origin };
