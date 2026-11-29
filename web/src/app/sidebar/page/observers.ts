import type { QueryClient } from '@tanstack/react-query';
import { Effect, Queue, Schema, Stream } from 'effect';
import { api } from '../../api';
import { PAGE_CHANGES_EVENT } from '../../api-pageChanges';
import { listLocalPages, localPagesReady, subscribeLocalPages } from '../../offline/localPages';
import { pendingTreeReveal, subscribeTreeReveal } from '../treeRevealStore';
import { Message } from './message';
import { LocalPage, PageChange, Space, SpaceTag, Template, TreeResult } from './schemas';
import { observe } from './store';
import { guestEntriesOf, myAccessKey } from '../../guestAccess';

export const ObserverDeps = Schema.Struct({ space: Schema.String, canEdit: Schema.Boolean, isAdmin: Schema.Boolean, guest: Schema.Boolean });

export type ObserverDeps = typeof ObserverDeps.Type;

const FOCUS_AND_THIRTY_SECONDS = { refetchOnWindowFocus: true, refetchInterval: 30_000 } as const;

/** The server's answer is outside input: an answer that is not a list holds no valid items. */
const valid = <A>(schema: Schema.Schema<A>, items: unknown): A[] => Array.isArray(items) ? items.filter(Schema.is(schema)) : [];

/** Tells the sidebar when a store outside the query cache changes: pages made offline, a reveal request, a page change. */
const external = (client: QueryClient): Stream.Stream<Message> => Stream.merge(
  Stream.callback<Message>(queue => Effect.acquireRelease(Effect.sync(() => {
    void localPagesReady();
    const send = () => Queue.offerUnsafe(queue, Message.GotLocalPages({ pages: valid(LocalPage, listLocalPages()) }));
    send();

    return subscribeLocalPages(send);
  }), stop => Effect.sync(stop)).pipe(Effect.flatMap(() => Effect.never))),
  Stream.merge(
    Stream.callback<Message>(queue => Effect.acquireRelease(Effect.sync(() => {
      const send = () => Queue.offerUnsafe(queue, Message.GotReveal({ reveal: pendingTreeReveal() }));
      send();

      return subscribeTreeReveal(send);
    }), stop => Effect.sync(stop)).pipe(Effect.flatMap(() => Effect.never))),
    Stream.callback<Message>(queue => Effect.acquireRelease(Effect.sync(() => {
      // A change made anywhere (a rename in the header, a move by the assistant) refreshes the undo list.
      const refresh = () => { void client.invalidateQueries({ queryKey: ['pageChanges'] }); };

      window.addEventListener(PAGE_CHANGES_EVENT, refresh);

      return () => window.removeEventListener(PAGE_CHANGES_EVENT, refresh);
    }), stop => Effect.sync(stop)).pipe(Effect.flatMap(() => Effect.never))),
  ),
);

/**
 * Everything the sidebar shows that the server owns, as messages. Each query keeps the key and the refresh rules the
 * React views use, so a React page view that invalidates `tree` or `spaces` updates the sidebar and the reverse.
 */
export const observers = (client: QueryClient, deps: ObserverDeps): Stream.Stream<Message> => Stream.mergeAll([
  observe(client, ['tree', deps.space], () => api.getTree(deps.space), FOCUS_AND_THIRTY_SECONDS).pipe(
    Stream.map(snapshot => Message.GotTree({ space: deps.space, status: snapshot.status,
      tree: snapshot.data !== undefined && Schema.is(TreeResult)(snapshot.data) ? snapshot.data : null }))),
  observe(client, ['spaces'], () => api.listSpaces(), FOCUS_AND_THIRTY_SECONDS).pipe(
    Stream.map(snapshot => Message.GotSpaces({ spaces: snapshot.data ? valid(Space, snapshot.data.spaces) : null }))),
  observe(client, ['stars'], () => api.getStars()).pipe(
    Stream.map(snapshot => Message.GotStars({ stars: snapshot.data ?? null }))),
  observe(client, ['space-tags', deps.space], () => api.getSpaceTags(deps.space), { staleTime: 30_000, retry: false }).pipe(
    Stream.map(snapshot => Message.GotTags({ tags: snapshot.status === 'ready' && Array.isArray(snapshot.data?.tags) ? valid(SpaceTag, snapshot.data.tags) : null }))),
  // The analytics item of the user menu: asked once per session, never retried on a refusal.
  ...(deps.isAdmin ? [] : [observe(client, ['assistant-admin', 'access'], () => api.getAdminAssistantAccess(), { staleTime: 5 * 60_000, retry: false }).pipe(
    Stream.map(snapshot => Message.GotAssistantAccess({ allowed: snapshot.status === 'ready' })))]),
  ...(deps.canEdit ? [
    observe(client, ['pageChanges', deps.space], () => api.listPageChanges(deps.space), { refetchOnWindowFocus: true }).pipe(
      Stream.map(snapshot => Message.GotChanges({ changes: snapshot.data ? valid(PageChange, snapshot.data.changes) : null }))),
    observe(client, ['templates', deps.space], () => api.getTemplates(deps.space), { retry: false }).pipe(
      Stream.map(snapshot => Message.GotTemplates({ templates: snapshot.status === 'ready' && snapshot.data
        ? valid(Template, snapshot.data.templates.map(page => ({ id: page.id, title: page.title }))) : null }))),
  ] : []),
  // A guest's role on each top-level entry, and where they may create (ADR 0038 "Guest view"). Members ask nothing.
  ...(deps.guest ? [observe(client, myAccessKey(deps.space), () => api.getMyAccess(deps.space), { ...FOCUS_AND_THIRTY_SECONDS, retry: false }).pipe(
    Stream.map(snapshot => Message.GotMyAccess({ space: deps.space, entries: snapshot.data !== undefined ? guestEntriesOf(snapshot.data) : null })))] : []),
  external(client),
], { concurrency: 'unbounded' });
