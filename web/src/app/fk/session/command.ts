import { Context, Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { PreviousReleaseFailed, SessionApi } from '../api/session';
import { Message } from './message';
import { recoveryFor } from './releaseError';

export class SessionRetirement extends Context.Service<SessionRetirement, {
  release: (generation: number) => Effect.Effect<void, unknown>;
  retryPrevious: () => Effect.Effect<void, unknown>;
}>()('sotai/fk/SessionRetirement') {}

export class SessionObservers extends Context.Service<SessionObservers, {
  observe: (generation: number, sequence: number) => void;
}>()('sotai/fk/SessionObservers') {}

export const ObserveSession = Command.define('ObserveSession', {
  args: { generation: Schema.Number, sequence: Schema.Number },
  messages: [Message.Observed],
  execute: ({ generation, sequence }) => Effect.flatMap(SessionObservers, service =>
    Effect.sync(() => service.observe(generation, sequence))).pipe(Effect.as(Message.Observed())),
});

export const ReadSession = Command.define('ReadSession', {
  args: { sequence: Schema.Number },
  messages: [Message.Read, Message.ReadFailed, Message.PreviousReleaseFailed],
  execute: ({ sequence }) => Effect.gen(function* () {
    const api = yield* SessionApi;
    const state = yield* api.read();

    return Message.Read({ sequence, state });
  }).pipe(Effect.catch(error => Effect.succeed(error instanceof PreviousReleaseFailed
    ? Message.PreviousReleaseFailed({ sequence, recovery: recoveryFor(error.cause) }) : Message.ReadFailed({ sequence })))),
});

export const RetryPrevious = Command.define('RetryPreviousSessionRelease', {
  args: { sequence: Schema.Number },
  messages: [Message.PreviousReleased, Message.PreviousReleaseFailed],
  execute: ({ sequence }) => Effect.flatMap(SessionRetirement, resource => resource.retryPrevious()).pipe(
    Effect.as(Message.PreviousReleased({ sequence })),
    Effect.catch(error => Effect.succeed(Message.PreviousReleaseFailed({ sequence, recovery: recoveryFor(error) }))),
  ),
});

export const ReleaseSession = Command.define('ReleaseSession', {
  args: { generation: Schema.Number },
  messages: [Message.Released, Message.ReleaseFailed],
  execute: ({ generation }) => Effect.flatMap(SessionRetirement, resource => resource.release(generation)).pipe(
    Effect.as(Message.Released({ generation })),
    Effect.catch(error => Effect.succeed(Message.ReleaseFailed({ generation, recovery: recoveryFor(error) }))),
  ),
});

export const SignOut = Command.define('SignOut', {
  args: { generation: Schema.Number },
  messages: [Message.SignOutSettled],
  execute: ({ generation }) => Effect.flatMap(SessionApi, api => api.signOut(generation)).pipe(
    Effect.catch(() => Effect.void),
    Effect.as(Message.SignOutSettled({ generation })),
  ),
});
