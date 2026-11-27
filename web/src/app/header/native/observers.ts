import { retainedOfflineWork, subscribeRetainedOfflineWork } from '../../offline/retainedWork';
import type { QueryClient } from '@tanstack/react-query';
import { Effect, Queue, Schema, Stream } from 'effect';
import { notificationsApi } from '../../notifications/api';
import { NOTIFICATIONS_QUERY_KEY } from '../../notifications/useNotifications';
import { observe } from '../../sidebar/page/store';
import { audioReady, subscribeAudio } from '../../timer/chimeAudio';
import { pageTimerApi } from '../../timer/api';
import { cacheFromResponse, pageTimerQueryKey, timerKeyOf, type PageTimerCache } from '../../timer/pageTimerCache';
import { TimerData } from './timerModel';
import { getConnectivity, subscribeConnectivity } from '../../offline/connectivity';
import { listDirtyDocs, subscribeDirtyDocs } from '../../offline/dirtyDocs';
import { listLocalPages, localPagesReady, subscribeLocalPages } from '../../offline/localPages';
import { getSyncStatus, subscribeSyncStatus } from '../../offline/syncEngine';
import { LocalPage } from '../../sidebar/page/schemas';
import { Message } from './message';
import { NotificationList } from './schemas';
import { api } from '../../api';
import { Stars } from '../../sidebar/page/schemas';
import { authorization } from '../../authorization';
import { userAdminApi } from '../../api-userAdmin';
import { Grant, GrantPerson, Node, Person } from './accessModel';
import { request } from '../../api-request';
import { Health, INTEGRATION_HEALTH_KEY, INTEGRATION_HEALTH_URL } from '../../admin/integrationHealth/model';

/** The connection, the sync run, the pages made offline and the unsynced edits: four stores outside the query cache, one message. */
export const connectivityStream = (): Stream.Stream<Message> => Stream.callback<Message>(queue => Effect.acquireRelease(Effect.sync(() => {
  void localPagesReady();

  const send = () => {
    Queue.offerUnsafe(queue, Message.GotRetainedWork({ retained: retainedOfflineWork() }));
    Queue.offerUnsafe(queue, Message.GotConnectivity({
    state: getConnectivity(), running: getSyncStatus().running,
    locals: listLocalPages().filter(Schema.is(LocalPage)), dirty: listDirtyDocs().length,
    refused: listDirtyDocs().filter(doc => doc.refusal === 'READ_ONLY').length,
  }));
  };

  send();
  const stops = [subscribeConnectivity(send), subscribeSyncStatus(send), subscribeLocalPages(send), subscribeDirtyDocs(send), subscribeRetainedOfflineWork(send)];

  return () => { for (const stop of stops) stop(); };
}), stop => Effect.sync(stop)).pipe(Effect.flatMap(() => Effect.never)));

/** The notification list in the shared cache. The events socket adds rows to it; a React view or a focus refetch refreshes it. */
export const notificationsStream = (client: QueryClient): Stream.Stream<Message> =>
  observe(client, [...NOTIFICATIONS_QUERY_KEY], () => notificationsApi.list(), { refetchOnWindowFocus: true }).pipe(
    Stream.map(snapshot => Message.GotNotifications({ list: snapshot.data !== undefined && Schema.is(NotificationList)(snapshot.data) ? snapshot.data : null })));

/** The shared timer of the open page or space, as the cache holds it. The events socket writes the frames of every device into it. */
export const timerStream = (client: QueryClient, target: { space: string; pageId: string | null }): Stream.Stream<Message> => {
  const shared = { space: target.space, ...(target.pageId ? { pageId: target.pageId } : {}) };
  const key = pageTimerQueryKey(timerKeyOf(shared));

  return observe<PageTimerCache>(client, [...key], async () => {
    const sentAt = Date.now();
    const res = await pageTimerApi.getPageTimer(shared);
    const received = cacheFromResponse(res, (sentAt + Date.now()) / 2);
    const cached = client.getQueryData<PageTimerCache>(key);

    return cached && cached.rev > received.rev ? cached : received;
  }, { refetchOnWindowFocus: true, staleTime: 0, retry: false }).pipe(
    Stream.map(snapshot => Message.GotTimer({ data: snapshot.data !== undefined && Schema.is(TimerData)(snapshot.data) ? snapshot.data : null, now: Date.now() })));
};

/** Whether the browser still holds audio back: the pill shows a muted icon while it does. */
export const audioStream = (): Stream.Stream<Message> => Stream.callback<Message>(queue => Effect.acquireRelease(Effect.sync(() => {
  const send = () => Queue.offerUnsafe(queue, Message.AudioLockChanged({ locked: !audioReady() }));
  send();

  return subscribeAudio(send);
}), stop => Effect.sync(stop)).pipe(Effect.flatMap(() => Effect.never)));

/** The starred spaces and pages in the shared cache. A star set anywhere shows in the page star at once. */
export const starsStream = (client: QueryClient): Stream.Stream<Message> =>
  observe(client, ['stars'], () => api.getStars()).pipe(
    Stream.map(snapshot => Message.GotStars({ stars: snapshot.data !== undefined && Schema.is(Stars)(snapshot.data) ? snapshot.data : null })));

const valid = <S extends Schema.Top>(schema: S, items: ReadonlyArray<unknown>): Array<S['Type']> => items.filter(Schema.is(schema)) as Array<S['Type']>;

/** The node of the open page: the access button says from it whether the page is restricted. Only a manager or an admin gets that field. */
export const pageNodeStream = (client: QueryClient, pageId: string): Stream.Stream<Message> =>
  observe(client, ['node', pageId], () => authorization.node(pageId), { retry: false }).pipe(
    Stream.map(snapshot => Message.GotPageNode({ pageId, restricted: snapshot.data?.restricted ?? null })));

/**
 * What the access dialog reads: the node, the grants and, for an instance admin, the directory the search needs and the
 * integration checks (ADR 0042). A change invalidates them all and each reads again. Nobody else reads the admin routes.
 */
export const accessStream = (client: QueryClient, target: { id: string; isAdmin: boolean }): Stream.Stream<Message> => Stream.mergeAll<Message, never, never>([
  observe(client, ['node', target.id], () => authorization.node(target.id), { retry: false }).pipe(
    Stream.map(snapshot => Message.GotNode({ id: target.id, status: snapshot.status, node: snapshot.data !== undefined && Schema.is(Node)(snapshot.data) ? snapshot.data : null }))),
  observe(client, ['node-grants', target.id], () => authorization.grants(target.id), { retry: false }).pipe(
    Stream.flatMap(snapshot => Stream.fromIterable([
      Message.GotGrants({ id: target.id, status: snapshot.status, grants: snapshot.data ? valid(Grant, snapshot.data.grants) : null }),
      ...(snapshot.data ? [Message.GotGrantPeople({ id: target.id, people: valid(GrantPerson, snapshot.data.people ?? []) })] : []),
    ]))),
  ...(target.isAdmin ? [observe(client, ['users'], () => userAdminApi.listUsers()).pipe(
    Stream.map(snapshot => Message.GotUsers({ users: snapshot.data ? valid(Person, snapshot.data.users) : null }))),
  observe(client, [...INTEGRATION_HEALTH_KEY], () => request<unknown>(INTEGRATION_HEALTH_URL, undefined, { retry: false }), { retry: false }).pipe(
    Stream.map(snapshot => Message.GotIntegrationHealth({ emailSharing: Schema.is(Health)(snapshot.data) ? snapshot.data.emailSharing : null })))] : []),
], { concurrency: 'unbounded' });
