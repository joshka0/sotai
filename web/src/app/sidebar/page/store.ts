import { QueryObserver, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { Context, Effect, Queue, Stream } from 'effect';

/**
 * STOPGAP, by design: the native sidebar shares the session's TanStack `QueryClient` with the React page views.
 * They still read and invalidate the same keys (`tree`, `spaces`, `stars`, `pageChanges`, `page`), so the sidebar
 * reads through the client with `fetchQuery` and watches it with one `QueryObserver` per key. It builds no second
 * cache and does not poll on its own: the observers' focus refetch and 30 s interval are the same ones React used.
 * Removal condition: delete this file when the last React page view leaves. The Foldkit model then holds the data
 * and the commands call the API directly.
 */
export class QueryStore extends Context.Service<QueryStore, {
  /** The client of the current session. Throws when no session is current. */
  client: () => QueryClient;
}>()('sotai/sidebar/QueryStore') {}

/** `error` is the query's own error. TanStack keeps `data` after a failed refetch, so a reader that must not show stale data on a 403 reads `error`, not `status`. */
export type Snapshot<A> = Readonly<{ status: 'loading' | 'error' | 'ready'; data: A | undefined; error: unknown }>;

export type ObserveOptions = Readonly<{
  refetchOnWindowFocus?: boolean;
  /** Milliseconds between refetches while the tab is visible. */
  refetchInterval?: number;
  staleTime?: number;
  retry?: boolean;
}>;

/**
 * Every state of one query as a stream, starting with the cached one. A refetch that returns the same data
 * keeps the same object (TanStack's structural sharing), so the stream skips it and the tree does not redraw.
 */
/** A screen that opens beside the sidebar reads what the sidebar just loaded, and does not ask again. */
export const FRESH_MS = 30_000;

export const observe = <A>(client: QueryClient, queryKey: QueryKey, queryFn: () => Promise<A>, options: ObserveOptions = {}): Stream.Stream<Snapshot<A>> =>
  Stream.callback<Snapshot<A>>(queue => Effect.acquireRelease(Effect.sync(() => {
    const observer = new QueryObserver<A>(client, {
      queryKey, queryFn,
      refetchOnWindowFocus: options.refetchOnWindowFocus ?? false,
      refetchInterval: options.refetchInterval ?? false,
      refetchIntervalInBackground: false,
      ...(options.staleTime === undefined ? {} : { staleTime: options.staleTime }),
      ...(options.retry === false ? { retry: false } : {}),
    });

    let last: Snapshot<A> | null = null;

    const emit = () => {
      const result = observer.getCurrentResult();
      const status = result.data !== undefined ? 'ready' : result.status === 'error' ? 'error' : 'loading';

      if (last && last.status === status && last.data === result.data && last.error === result.error) return;
      last = { status, data: result.data, error: result.error };
      Queue.offerUnsafe(queue, last);
    };

    const unsubscribe = observer.subscribe(emit);
    emit();

    return unsubscribe;
  }), unsubscribe => Effect.sync(unsubscribe)).pipe(Effect.flatMap(() => Effect.never)));
