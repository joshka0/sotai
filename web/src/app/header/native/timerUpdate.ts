import { ArmAudio, ActOnTimer, PlayTimeUp, SetMute, UnlockAudio, WaitBeat, WaitFlash } from './timerCommand';
import { FINISH_LATE_MS, isGone, msLeft, nextBeatDelay, parseCustomTime } from '../../timer/timerMath';
import { FocusControl } from './command';
import { type Message } from './message';
import { type Model } from './model';
import { timerKey, type Timer } from './timerModel';
import { type Commands, type Result } from './update';

export const TIMER_TRIGGER = 'header-timer-trigger';

/** The timer a person sees: gone once it finished long ago. */
export const liveTimer = (timer: Timer) => {
  const data = timer.data;

  return data?.timer && !isGone(data.timer, timer.now, data.offsetMs) ? data.timer : null;
};

/** The next beat: the instant the shown second changes while it counts down, or the moment a finished timer clears itself. */
const nextBeat = (timer: Timer): { timer: Timer; commands: Commands } => {
  const live = liveTimer(timer);
  const offset = timer.data?.offsetMs ?? 0;

  if (!live || live.endsAt === null) return { timer, commands: [] };
  const left = msLeft(live, timer.now, offset);
  const delay = left > 0 ? nextBeatDelay(left) : Math.max(1000, live.endsAt + 5 * 60_000 - (timer.now + offset));
  const sequence = timer.beat + 1;

  return { timer: { ...timer, beat: sequence }, commands: [WaitBeat({ sequence, delay })] };
};

const tokenOf = (model: Model, endsAt: number): string | null =>
  model.context.timer ? `${timerKey(model.context.timer)}:${endsAt}` : null;

/** The timer: its data from the shared cache, the clock, the chime and the panel. Returns null for a message that is not its own. */
export const timerUpdate = (model: Model, message: Message): Result | null => {
  const timer = model.timer;
  const target = model.context.timer;
  const set = (next: Timer, commands: Commands = []): Result => ({ model: { ...model, timer: next }, commands });
  const locale = model.context.locale;

  switch (message._tag) {
    case 'GotTimer': {
      const data = message.data;
      const endsAt = data?.timer?.endsAt ?? null;
      const token = endsAt === null ? null : tokenOf(model, endsAt);
      // A timer that ended long ago shows as finished and stays silent.
      const late = endsAt !== null && token !== null && message.now + (data?.offsetMs ?? 0) - endsAt > FINISH_LATE_MS;
      const changedEnd = endsAt !== (timer.data?.timer?.endsAt ?? null);
      const base: Timer = { ...timer, data, now: message.now, firedFor: late ? token : timer.firedFor, flashing: changedEnd ? false : timer.flashing };
      const beat = nextBeat(base);

      return set(beat.timer, [...(liveTimer(beat.timer) && !timer.data?.timer ? [ArmAudio()] : []), ...beat.commands]);
    }

    case 'TimerBeat': {
      if (message.sequence !== timer.beat) return { model };
      const advanced: Timer = { ...timer, now: message.now };
      const live = liveTimer(advanced);
      const offset = advanced.data?.offsetMs ?? 0;
      const token = live?.endsAt != null ? tokenOf(model, live.endsAt) : null;
      const finished = live !== null && live.endsAt !== null && token !== null && advanced.firedFor !== token && msLeft(live, message.now, offset) <= 0;
      const fired: Timer = finished ? { ...advanced, firedFor: token } : advanced;
      const beat = nextBeat(fired);

      return set(beat.timer, [...(finished ? [PlayTimeUp({ locale })] : []), ...beat.commands]);
    }

    case 'TimerChimed': {
      const sequence = timer.flashSequence + 1;

      return set({ ...timer, flashing: true, flashSequence: sequence }, [WaitFlash({ sequence })]);
    }

    case 'FlashEnded': return message.sequence === timer.flashSequence ? set({ ...timer, flashing: false }) : { model };
    case 'TimerToggled': return timer.open ? set({ ...timer, open: false }) : set({ ...timer, open: true }, [UnlockAudio({ play: false })]);
    case 'TimerClosed': return timer.open ? set({ ...timer, open: false }, message.restoreFocus ? [FocusControl({ id: TIMER_TRIGGER })] : []) : { model };
    case 'ChangedCustom': return set({ ...timer, invalid: false, ...(message.field === 'minutes' ? { customMinutes: message.value } : { customSeconds: message.value }) });
    case 'PickedPreset': return act(model, { action: 'start', durationMs: message.minutes * 60_000 }, true);
    case 'StartedCustom': {
      const parsed = parseCustomTime(timer.customMinutes, timer.customSeconds);

      return parsed.ok ? act(model, { action: 'start', durationMs: parsed.durationMs }, true) : set({ ...timer, invalid: true });
    }

    case 'TimerAction': return message.action === 'add' ? act(model, { action: 'add', ms: 60_000 }, false)
      : act(model, { action: message.action }, message.action === 'reset');
    case 'TimerActed': return set({ ...timer, acting: false });
    case 'ToggledMuted': return { model, commands: [SetMute({ muted: !timer.muted })] };
    case 'EnabledSound': return { model, commands: [UnlockAudio({ play: true })] };
    case 'AudioChanged': return set({ ...timer, muted: message.muted });
    case 'AudioLockChanged': return set({ ...timer, audioLocked: message.locked });
    default: return null;
  }

  void target;
};

type Body = Parameters<typeof ActOnTimer>[0]['body'];

const act = (model: Model, body: Body, close: boolean): Result => {
  const target = model.context.timer;
  const timer = model.timer;

  if (!target || timer.acting) return { model };

  return { model: { ...model, timer: { ...timer, acting: true, open: close ? false : timer.open } },
    commands: [UnlockAudio({ play: false }), ActOnTimer({ target, body, locale: model.context.locale })] };
};
