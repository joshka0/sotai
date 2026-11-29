import {  Schema } from 'effect';
// Spike (malleable UI): the message log of a Foldkit screen. Pure: no DOM, no storage, no clock.
//
// Every Message a screen's `update` takes is recorded once, with who sent it: the person (a control the view
// drew), the agent (through the agent surface) or the system (data replies, command results, the parent).
// The log is the base of the guided tour (it advances on the person's messages), of Cmd-Z (it finds the
// last person or agent step) and of a session recording (it is the recording).
//
// What it may hold is the screen's record policy: a scrubbed model at each keyframe and a scrubbed message
// per entry. A message the policy leaves out keeps only its tag. The log stays in the browser
// (operator, 2026-11-14: no server storage until an ADR covers it).
//
// Replay never runs a Command: it folds the screen's pure `update` and keeps only `.model`.

export type Origin = 'person' | 'agent' | 'system';

/** What a screen allows a log to keep. Default deny: a message tag the policy does not name is not kept. */
export type RecordPolicy<Model, Msg> = Readonly<{
  /** Prefix of the screen, the same as the surface's `screen`. */
  screen: string;
  /** The model as a recording may hold it: no dialog content, no secrets, nothing of another space. Idempotent. */
  scrubModel: (model: Model) => Model;
  /** The message as a recording may hold it, or null to keep only its tag. The optional live model supplies recording scope. */
  scrubMessage: (message: Msg, model?: Model) => Msg | null;
  /** Tags that only a control the view draws can send. Other tags not sent by the agent are `system`. */
  personTags: ReadonlySet<string>;
}>;

export type LogEntry<Msg> = Readonly<{
  /** Position in the whole session, from 0; stays the same when older entries are evicted. */
  index: number;
  /** Milliseconds, from the host's clock. */
  at: number;
  origin: Origin;
  tag: string;
  /** The scrubbed message; null when the policy left it out. */
  message: Msg | null;
  /** Names of the server effects the message started (the surface policy's `effects`). */
  effects: ReadonlyArray<string>;
}>;

/** The scrubbed model as it was just before entry `index` was applied. */
export type Keyframe<Model> = Readonly<{ index: number; model: Model }>;

export type MessageLog<Model, Msg> = Readonly<{
  /** The index the next entry gets. */
  next: number;
  /** Oldest first. Every entry's index is at least the first keyframe's index. */
  entries: ReadonlyArray<LogEntry<Msg>>;
  /** Oldest first; never empty. */
  keyframes: ReadonlyArray<Keyframe<Model>>;
}>;

export type LogLimits = Readonly<{
  /** Entries kept before the oldest keyframe segment is evicted. Default 1000. */
  maxEntries?: number;
  /** A keyframe is taken before every entry whose index is a multiple of this. Default 25. */
  keyframeInterval?: number;
}>;

/** One message the host is about to apply, with the model before it. */
export type Observed<Model, Msg> = Readonly<{
  at: number;
  /** True when the message came through the agent surface (after admission). */
  viaAgent: boolean;
  message: Msg & Schema.TaggedStruct<string, {}>['Type'];
  effects: ReadonlyArray<string>;
  /** The live model before the message is applied. Scrubbed here when a keyframe is due. */
  before: Model;
}>;

/** A fold step for replay: `(model, message) => update(model, message).model`, scrubbed. */
export type Step<Model, Msg> = (model: Model, message: Msg) => Model;

// Detach recorded values from the live model and keep a plain JSON recording.
// SAFETY: The recording and UI policies supply plain JSON data; this round trip detaches that data without changing its domain shape.
const copy = <A>(value: A): A => JSON.parse(JSON.stringify(value)) as A;

export const startLog = <Model, Msg>(policy: RecordPolicy<Model, Msg>, model: Model): MessageLog<Model, Msg> => ({
  next: 0, entries: [], keyframes: [{ index: 0, model: copy(policy.scrubModel(model)) }],
});

export const originOf = <Model, Msg>(policy: RecordPolicy<Model, Msg>, tag: string, viaAgent: boolean): Origin =>
  viaAgent ? 'agent' : policy.personTags.has(tag) ? 'person' : 'system';

/** Records one message and evicts only complete keyframe segments. The newest segment is always kept. */
export const record = <Model, Msg>(
  log: MessageLog<Model, Msg>, policy: RecordPolicy<Model, Msg>, observed: Observed<Model, Msg>, limits: LogLimits = {},
): MessageLog<Model, Msg> => {
  const interval = Math.max(1, Math.floor(limits.keyframeInterval ?? 25));
  const max = Math.max(1, Math.floor(limits.maxEntries ?? 1000));
  let keyframes = [...log.keyframes];

  if (log.next % interval === 0) {
    keyframes = keyframes.filter(frame => frame.index !== log.next);
    keyframes.push({ index: log.next, model: copy(policy.scrubModel(observed.before)) });
  }

  let entries = [...log.entries, {
    index: log.next, at: observed.at, origin: originOf(policy, observed.message._tag, observed.viaAgent),
    tag: observed.message._tag, message: copy(policy.scrubMessage(observed.message, observed.before)), effects: [...observed.effects],
  }];

  while (entries.length > max && keyframes.length > 1) {
    keyframes = keyframes.slice(1);
    entries = entries.filter(entry => entry.index >= keyframes[0]!.index);
  }

  return { next: log.next + 1, entries, keyframes };
};

export const modelAt = <Model, Msg>(log: MessageLog<Model, Msg>, step: Step<Model, Msg>, index: number): Model | null => {
  if (!Number.isInteger(index) || index < log.keyframes[0]!.index || index > log.next) return null;
  const frame = [...log.keyframes].reverse().find(frame => frame.index <= index)!;
  let model = copy(frame.model);

  for (const entry of log.entries) {
    if (entry.index >= frame.index && entry.index < index && entry.message !== null) model = step(model, copy(entry.message));
  }

  return model;
};

export const latest = <Model, Msg>(log: MessageLog<Model, Msg>, origins: ReadonlyArray<Origin>, limit: number): ReadonlyArray<LogEntry<Msg>> =>
  [...log.entries].reverse().filter(entry => origins.includes(entry.origin)).slice(0, Math.max(0, limit));

// Entries and keyframes were scrubbed when recorded. Re-scrubbing an entry against an older
// keyframe would lose legitimate data that arrived between keyframes.
export const toRecording = <Model, Msg>(policy: RecordPolicy<Model, Msg>, log: MessageLog<Model, Msg>): Readonly<{ version: 1; screen: string; log: MessageLog<Model, Msg> }> =>
  copy({ version: 1, screen: policy.screen, log });
