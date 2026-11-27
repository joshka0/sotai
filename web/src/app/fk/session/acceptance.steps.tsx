import type { AuthState } from '@shared/contracts';
import { installSession } from './unauthorized';
import { useLayoutEffect, useEffect, useRef, useState, type ReactNode } from 'react';
import { Effect, Layer, Stream } from 'effect';
import { useQueryClient } from '@tanstack/react-query';
import { SessionApi } from '../api/session';
import { SessionRetirement } from './command';
import { Message } from './message';
import { SessionProjectionProvider } from './projection';
import { init, update } from './update';
import { eventsStream } from '../events/subscriptions';
import { EventsLifetime } from '../events/lifetime';
import { applyEvent, eventsReopened } from '../../notifications/events';

// Runs shipped session Commands for retained feature fixtures. Root composition
// and resource retirement are checked separately through startApplication.
export function SessionTestOwner({ children }: { children: ReactNode }) {
  const [model, setModel] = useState(() => init(false).model);
  const current = useRef(model);
  const sender = useRef<(message: Message) => void>(() => {});
  useEffect(() => {
    let live = true;
    let generation: number | null = null;
    let uninstall = () => {};

    const resources = Layer.mergeAll(
      SessionApi.make(),
      Layer.succeed(SessionRetirement, {
        release: () => Effect.void,
        retryPrevious: () => Effect.void,
      }),
    );

    const run = (result: ReturnType<typeof update>) => {
      const next = result.model;

      if (next.phase._tag === 'Authenticated' && generation !== next.generation) {
        uninstall();
        generation = next.generation;
        uninstall = installSession({ instance: 'session-test', generation }, () => {}, next.phase.state.user.id);
      } else if (next.phase._tag !== 'Authenticated') {
        uninstall();
        generation = null;
      }

      current.current = next;

      if (live) setModel(result.model);

      for (const command of result.commands ?? []) {
        void Effect.runPromise(Effect.provide(command.effect, resources)).then((message) => {
          if (live) send(message);
        });
      }
    };

    const send = (message: Message) => run(update(current.current, message));
    sender.current = send;
    run(init(false));

    return () => {
      live = false;
      uninstall();
    };
  }, []);

  return (
    <SessionProjectionProvider
      value={{
        model,
        refresh: () => sender.current(Message.Refresh({ generation: current.current.generation })),
        logout: () => sender.current(Message.Logout({ generation: current.current.generation })),
        confirmUser: (user) => sender.current(Message.UserConfirmed({ generation: current.current.generation, user })),
        acceptInvite: () => {
          sender.current(Message.Refresh({ generation: current.current.generation }));

          return true;
        },
        isCurrent: () => true,
      }}
    >
      {children}
    </SessionProjectionProvider>
  );
}

export function EventsTestOwner() {
  const client = useQueryClient();
  useEffect(() => {
    const lifetime = new EventsLifetime();
    const controller = new AbortController();
    void Effect.runPromise(
      eventsStream(lifetime, { instance: 'events-test', generation: 1 }, client).pipe(
        // The shipped stream owns decoding, the feed observer and socket release.
        Stream.runForEach((message) =>
          Effect.sync(() => {
            if (message._tag === 'Reopened') eventsReopened(client);

            if (message._tag === 'Frame' && message.frame.type !== 'ping') applyEvent(client, message.frame);
          }),
        ),
      ),
      { signal: controller.signal },
    ).catch(() => undefined);

    return () => controller.abort();
  }, [client]);

  return null;
}

import type { SessionProjection } from './projection';

const signedInFixture = {
  user: { id: 'owner', name: 'Casey', email: 'casey@example.com', isAdmin: false, createdAt: '2026-08-20T10:00:00.000Z' },
  memberships: {},
  signIn: { microsoft: false, bootstrap: false },
};

export function FixedSession({ children, refresh = () => {}, state = signedInFixture }: { children: ReactNode; refresh?: () => void; state?: AuthState }) {
  useLayoutEffect(() => installSession({ instance: 'fixed-session', generation: 1 }, () => {}, state.user?.id), [state.user?.id]);

  return (
    <SessionProjectionProvider
      value={
        {
          model: {
            generation: 1,
            sequence: 1,
            pending: false,
            phase: state.user ? { _tag: 'Authenticated', state: { ...state, user: state.user } } : { _tag: 'Guest', state: { ...state, user: null } },
          },
          refresh,
          logout: () => {},
          confirmUser: () => {},
          acceptInvite: () => true,
          isCurrent: () => true,
        } satisfies SessionProjection
      }
    >
      {children}
    </SessionProjectionProvider>
  );
}
