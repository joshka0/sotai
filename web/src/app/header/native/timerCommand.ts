import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { armAudioUnlock, isMuted, playChime, setMuted, unlockAudio } from '../../timer/chimeAudio';
import { pageTimerApi } from '../../timer/api';
import { cacheFromResponse, pageTimerQueryKey, timerKeyOf, type PageTimerCache } from '../../timer/pageTimerCache';
import { toast } from '../../sidebar/page/command';
import { translator } from '../../sidebar/page/createCommands';
import { QueryStore } from '../../sidebar/page/store';
import { Message } from './message';
import { TimerTarget } from './timerModel';
import { attempt } from '../../fk/attempt';

export const WaitBeat = Command.define('HeaderWaitBeat', {
  args: { sequence: Schema.Number, delay: Schema.Number },
  messages: [Message.TimerBeat],
  execute: ({ sequence, delay }) =>
    Effect.sleep(`${Math.max(0, Math.round(delay))} millis`).pipe(Effect.map(() => Message.TimerBeat({ sequence, now: Date.now() }))),
});

/** Plays the chime once on this device and says time is up. A blocked sound is said in the toast. */
export const PlayTimeUp = Command.define('HeaderPlayTimeUp', {
  args: { locale: Schema.String },
  messages: [Message.TimerChimed],
  execute: ({ locale }) =>
    Effect.gen(function* () {
      const t = translator(locale);
      const heard = playChime();
      yield* toast(heard ? t('timer.timeUp') : `${t('timer.timeUp')} · ${t('timer.soundLockedToast')}`, 'info');

      return Message.TimerChimed();
    }),
});

export const WaitFlash = Command.define('HeaderWaitFlash', {
  args: { sequence: Schema.Number },
  messages: [Message.FlashEnded],
  execute: ({ sequence }) => Effect.sleep('8 seconds').pipe(Effect.as(Message.FlashEnded({ sequence }))),
});

/** Browsers hold audio until a gesture: the first click anywhere unlocks it. */
export const ArmAudio = Command.define('HeaderArmAudio', {
  messages: [Message.AudioChanged],
  execute: Effect.sync(() => {
    armAudioUnlock();

    return Message.AudioChanged({ muted: isMuted() });
  }),
});

export const UnlockAudio = Command.define('HeaderUnlockAudio', {
  args: { play: Schema.Boolean },
  messages: [Message.AudioChanged],
  execute: ({ play }) =>
    Effect.promise(async () => {
      const ready = await unlockAudio();

      if (ready && play) playChime({ force: true });

      return Message.AudioChanged({ muted: isMuted() });
    }),
});

export const SetMute = Command.define('HeaderSetMute', {
  args: { muted: Schema.Boolean },
  messages: [Message.AudioChanged],
  execute: ({ muted }) =>
    Effect.sync(() => {
      setMuted(muted);

      return Message.AudioChanged({ muted: isMuted() });
    }),
});

const Body = Schema.Union([
  Schema.Struct({ action: Schema.Literal('start'), durationMs: Schema.Number }),
  Schema.Struct({ action: Schema.Literal('pause') }),
  Schema.Struct({ action: Schema.Literal('resume') }),
  Schema.Struct({ action: Schema.Literal('add'), ms: Schema.Number }),
  Schema.Struct({ action: Schema.Literal('reset') }),
]);

/** One action on the timer. The reply goes into the shared cache, which every part of the page reads. */
export const ActOnTimer = Command.define('HeaderActOnTimer', {
  args: { target: TimerTarget, body: Body, locale: Schema.String },
  messages: [Message.TimerActed],
  execute: ({ target, body, locale }) =>
    Effect.gen(function* () {
      const store = yield* QueryStore;
      const shared = { space: target.space, ...(target.pageId ? { pageId: target.pageId } : {}) };
      const sentAt = Date.now();
      const res = yield* attempt(() => pageTimerApi.postPageTimer(shared, body));
      const next = cacheFromResponse(res, (sentAt + Date.now()) / 2);
      const key = pageTimerQueryKey(timerKeyOf(shared));
      store.client().setQueryData<PageTimerCache>(key, (current) => (current && current.rev > next.rev ? current : next));

      return Message.TimerActed();
    }).pipe(Effect.catch(() => toast(translator(locale)('timer.failed'), 'error').pipe(Effect.as(Message.TimerActed())))),
});
