import { Schema } from 'effect';

export const TimerState = Schema.Struct({
  durationMs: Schema.Number, endsAt: Schema.NullOr(Schema.Number), pausedRemainingMs: Schema.NullOr(Schema.Number),
  startedByName: Schema.String, updatedAt: Schema.Number,
});

export const TimerData = Schema.Struct({
  timer: Schema.NullOr(TimerState), rev: Schema.Number, canControl: Schema.Boolean, offsetMs: Schema.Number,
});

export type TimerData = typeof TimerData.Type;

/** Where the timer belongs: a page, or the space when no page is open. A change of target starts the timer over. */
export const TimerTarget = Schema.Struct({ space: Schema.String, pageId: Schema.NullOr(Schema.String), routeLifetime: Schema.Number });

export type TimerTarget = typeof TimerTarget.Type;

export const Timer = Schema.Struct({
  data: Schema.NullOr(TimerData),
  /** The local clock at the last beat. Time enters the model only through messages. */
  now: Schema.Number,
  /** The beat that is waiting: an older one that wakes up is ignored. */
  beat: Schema.Number,
  open: Schema.Boolean,
  customMinutes: Schema.String,
  customSeconds: Schema.String,
  invalid: Schema.Boolean,
  muted: Schema.Boolean,
  audioLocked: Schema.Boolean,
  flashing: Schema.Boolean,
  flashSequence: Schema.Number,
  /** The end that already rang, or was too old to ring. */
  firedFor: Schema.NullOr(Schema.String),
  acting: Schema.Boolean,
});

export type Timer = typeof Timer.Type;

export const initTimer: Timer = {
  data: null, now: 0, beat: 0, open: false, customMinutes: '', customSeconds: '', invalid: false, muted: false, audioLocked: true,
  flashing: false, flashSequence: 0, firedFor: null, acting: false,
};

export const timerKey = (target: TimerTarget): string => `${target.pageId ?? `space:${target.space}`}`;
