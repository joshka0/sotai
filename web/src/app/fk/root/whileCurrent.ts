import { Effect } from 'effect';
import { NavigationEffect } from '../uiEffects';
import { RootBridge } from './services';
import { Message } from './message';
import { type Model } from './model';

/** Runs a child's effect for one route lifetime: it ends with `Retired` when the route or session retires, and it gets navigation for that lifetime. */
export const whileCurrent = <E, R>(
  effect: Effect.Effect<Message, E, R>,
  lifetime: number,
  model: Model,
): Effect.Effect<Message, E, Exclude<R, NavigationEffect> | RootBridge> =>
  Effect.flatMap(RootBridge, (bridge) => {
    const signal = bridge.signal(lifetime, model.branch, model.session?.reporter ?? 0, model.location.pathname);
    const retired = Message.Retired({ lifetime });

    const stopped = Effect.callback<Message>((resume) => {
      if (signal.aborted) {
        resume(Effect.succeed(retired));

        return;
      }

      const stop = () => resume(Effect.succeed(retired));
      signal.addEventListener('abort', stop, { once: true });

      return Effect.sync(() => signal.removeEventListener('abort', stop));
    });

    const navigation = NavigationEffect.of({
      navigate: (url) =>
        Effect.sync(() => {
          if (signal.aborted) return;
          let target: URL;

          try {
            target = new URL(url, window.location.href);
          } catch {
            return;
          }

          if (target.origin === window.location.origin)
            bridge.send({
              _tag: 'NativeNavigation',
              lifetime,
              url: `${target.pathname}${target.search}${target.hash}`,
            });
        }),
    });

    const guarded = Effect.suspend(() =>
      signal.aborted
        ? Effect.succeed(retired)
        : Effect.provideService(effect, NavigationEffect, navigation).pipe(Effect.map((message) => (signal.aborted ? retired : message))),
    );

    return Effect.raceFirst(guarded, stopped);
  });
