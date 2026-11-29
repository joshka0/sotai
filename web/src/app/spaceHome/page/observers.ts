import type { QueryClient } from '@tanstack/react-query';
import { Stream } from 'effect';
import { api } from '../../api';
import { authorization } from '../../authorization';
import { isAssistantEnabled } from '../../onboarding/useAssistantEnabled';
import { FRESH_MS, observe, type Snapshot } from '../../sidebar/page/store';
import { Message } from './message';
import { infoOf, resolveOf, treeOf } from './observed';
import { guestEntriesOf, myAccessKey } from '../../guestAccess';

/** The root page lookup and the space list, through the session's query client under the keys the React views read. */
export const lookupStream = (client: QueryClient, space: string): Stream.Stream<Message> =>
  Stream.merge(
    observe(client, ['resolve', space, 'index.md'], () => api.resolve(space, 'index.md'), { retry: false, staleTime: FRESH_MS }).pipe(
      Stream.map((snapshot) => Message.GotResolve({ resolve: resolveOf(snapshot) })),
    ),
    observe(client, ['spaces'], () => api.listSpaces(), { staleTime: FRESH_MS }).pipe(
      Stream.map((snapshot) => Message.GotSpaces({ info: infoOf(snapshot, space) })),
    ),
  );

/** The space's tree: the root listing, the root page, and everything the panel shows. A write anywhere refetches it. */
export const treeStream = (client: QueryClient, space: string): Stream.Stream<Message> =>
  observe(client, ['tree', space], () => api.getTree(space), { retry: false, staleTime: FRESH_MS }).pipe(
    Stream.map((snapshot) => Message.GotTree({ tree: treeOf(snapshot, space) })),
  );

type Loaded<B> = { _tag: 'Loading' } | { _tag: 'Failed' } | { _tag: 'Ready'; value: B };

/** Data wins over a later failed refetch. `read` gives undefined for an answer that is not shaped as the API documents. */
const loaded = <A, B>(snapshot: Snapshot<A>, read: (data: A) => B | undefined): Loaded<B> => {
  if (snapshot.data !== undefined) {
    const value = read(snapshot.data);

    return value === undefined ? { _tag: 'Failed' } : { _tag: 'Ready', value };
  }

  return snapshot.error !== null && snapshot.error !== undefined ? { _tag: 'Failed' } : { _tag: 'Loading' };
};

const record = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null ? Object.fromEntries(Object.entries(value)) : undefined;

/** The date of the oldest version: the page was edited when its last change comes later than this. */
const firstVersion = (history: unknown): string | null | undefined => {
  if (!Array.isArray(history)) return undefined;

  const dates = history.flatMap((entry) => {
    const createdAt = record(entry)?.['createdAt'];

    return typeof createdAt === 'string' ? [createdAt] : [];
  });

  return dates.length === 0 ? null : dates.reduce((a, b) => (a < b ? a : b));
};

const hasBoardView = (source: unknown): boolean | undefined => {
  const config = record(record(source)?.['config']);

  return config === undefined ? false : Array.isArray(config['views']) ? config['views'].some((view) => record(view)?.['type'] === 'board') : undefined;
};

const peopleOf = (node: unknown): number | null => {
  const people = record(record(node)?.['space'])?.['people'];

  return typeof people === 'number' ? people : null;
};

const conversationCount = (answer: unknown): number | undefined => {
  const items = record(answer)?.['items'];

  return Array.isArray(items) ? items.length : undefined;
};

const historyStream = (client: QueryClient, id: string): Stream.Stream<Message> =>
  observe(client, ['history', id], () => api.getPageHistory(id), { retry: false, staleTime: FRESH_MS }).pipe(
    Stream.map((snapshot) => Message.GotHistory({ id, first: loaded(snapshot, firstVersion) })),
  );

export type FactsDeps = Readonly<{ space: string; canEdit: boolean; historyId: string | null; baseIds: ReadonlyArray<string>; conversations: boolean }>;

/**
 * What the first steps read. An editor's data is asked only of an editor, and a failed read is never retried: it leaves its
 * own step out. The assistant settings are asked of everyone, as the React steps did.
 */
export const factsStream = (client: QueryClient, deps: FactsDeps): Stream.Stream<Message> =>
  Stream.mergeAll(
    [
      observe(client, ['assistant', 'settings', deps.space], () => api.getAssistantSettings(deps.space), { retry: false, staleTime: FRESH_MS }).pipe(
        Stream.map((snapshot) => Message.GotAssistant({ enabled: loaded(snapshot, (data) => isAssistantEnabled(data)) })),
      ),
      ...(deps.canEdit
        ? [
            observe(client, ['node', deps.space], () => authorization.node(deps.space), { retry: false, staleTime: FRESH_MS }).pipe(
              Stream.map((snapshot) => Message.GotPeople({ people: loaded(snapshot, peopleOf) })),
            ),
            ...(deps.historyId === null ? [] : [historyStream(client, deps.historyId)]),
            ...deps.baseIds.map((id) =>
              observe(client, ['base-source', id], () => api.getBaseSource(id), { retry: false, staleTime: FRESH_MS }).pipe(
                Stream.map((snapshot) => Message.GotBase({ id, board: loaded(snapshot, hasBoardView) })),
              ),
            ),
            ...(deps.conversations
              ? [
                  observe(client, ['assistant', 'conversations'], () => api.listAssistantConversations(), { retry: false, staleTime: FRESH_MS }).pipe(
                    Stream.map((snapshot) => Message.GotConversations({ count: loaded(snapshot, conversationCount) })),
                  ),
                ]
              : []),
          ]
        : []),
    ],
    { concurrency: 'unbounded' },
  );

/** A guest's entries for the notice, under the tree's key so that a tree refresh refreshes them (ADR 0038 "Guest view"). */
export const myAccessStream = (client: QueryClient, space: string): Stream.Stream<Message> =>
  observe(client, myAccessKey(space), () => api.getMyAccess(space), { retry: false, staleTime: FRESH_MS }).pipe(
    Stream.map((snapshot) => {
      const entries = snapshot.data !== undefined ? guestEntriesOf(snapshot.data) : null;

      return Message.GotMyAccess({
        entries:
          entries !== null
            ? { _tag: 'Ready', value: entries }
            : snapshot.data !== undefined || (snapshot.error !== null && snapshot.error !== undefined)
              ? { _tag: 'Failed' }
              : { _tag: 'Loading' },
      });
    }),
  );
