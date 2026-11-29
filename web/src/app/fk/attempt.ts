import { Effect } from 'effect';

/**
 * Runs a promise and keeps its rejection as it is. `Effect.tryPromise` with no `catch` wraps the rejection in
 * `UnknownError`, so `error instanceof ApiError` is false and every status-specific message is lost.
 */
export const attempt = <A>(run: () => Promise<A>) => Effect.tryPromise({ try: run, catch: (error): unknown => error });
