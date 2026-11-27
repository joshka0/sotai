import { QueryClient } from '@tanstack/react-query';
import { waitForReactHostReleases } from '../../../editor/react-host';
import { clearSessionCaches } from '../../../sessionCaches';
import { waitForOfflineSessionClosures } from '../../collabOffline';
import { retainOfflineStoreWrites } from '../../offline/db';
import { waitForDirtyDocWrites } from '../../offline/dirtyDocs';
import { forgetUncertainRecoveries, hasUncertainRecovery, syncVolatilePages, volatilePageIds, volatileStoredPageIds } from '../../offline/retirementRecovery';
import { volatileRetiringWorkPages } from '../../offline/retirementWork';
import { retireSessionWork } from '../../offline/sessionWork';
import { hasOpenMemoryDocuments, retainMemoryDocuments, waitForPersistenceClosures } from '../../offline/ydocPersistence';
import { releasePropertiesClient } from '../../properties/propertiesLive';
import { cancelPendingTreeRefreshes } from '../../sidebar/treeLive';
import { EventsLifetime } from '../events/lifetime';
import { OfflineLifetime } from '../offline/lifetime';
import { PrivateSubscriptions } from './privateSubscriptions';
import { UncertainRetentionFailed, VolatileRetentionFailed, WidgetReleaseFailed } from './releaseError';

const newClient = (): QueryClient => new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

interface Island {
  released: Promise<void>;
  finish: () => void;
  attached: boolean;
  closing: boolean;
}

interface Release {
  work: Promise<void>;
  state: 'running' | 'failed' | 'done';
  observed: Promise<void> | null;
}

const RELEASE_WAIT_MS = 15_000;

export function observeRetirement(work: Promise<void>): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Session release is still pending')), RELEASE_WAIT_MS);
    void work.then(() => { clearTimeout(timeout); resolve(); }, error => { clearTimeout(timeout); reject(error); });
  });
}

function observeRelease(release: Release): Promise<void> {
  if (release.state !== 'running') return release.work;
  if (release.observed) return release.observed;
  const observed = observeRetirement(release.work);
  release.observed = observed;
  void observed.then(() => { release.observed = null; }, () => { release.observed = null; });
  return observed;
}

export class SessionResources {
  readonly publicClient = newClient();
  readonly events = new EventsLifetime();
  readonly subscriptions = new PrivateSubscriptions();
  readonly offline = new OfflineLifetime();
  private clients = new Map<number, QueryClient>();
  private principals = new Map<number, string>();
  private islands = new Map<number, Island>();
  private releases = new Map<number, Release>();
  private logoutRequests = new Set<number>();
  private publicCancellation: Promise<void> = Promise.resolve();
  private retired = 0;

  constructor(private readonly withdraw: (generation: number) => void, readonly requestPreviousLogout: () => void = () => {}) {}

  isCurrent(generation: number): boolean { return generation > this.retired; }
  bindPrincipal(generation: number, principal: string): void { this.principals.set(generation, principal); }
  requestLogout(generation: number): void { this.logoutRequests.add(generation); }
  cancelLogout(generation: number): void { this.logoutRequests.delete(generation); }
  hasLogoutRequest(generation: number): boolean { return this.logoutRequests.has(generation); }

  async confirmRetention(): Promise<void> {
    const results = await Promise.allSettled([
      waitForOfflineSessionClosures(), waitForDirtyDocWrites(), waitForPersistenceClosures(),
    ]);
    const failed = results.find(result => result.status === 'rejected');
    if (failed?.status === 'rejected') throw failed.reason;
    await this.retainVolatile();
  }

  private async retainVolatile(): Promise<void> {
    const results = await Promise.allSettled([retainMemoryDocuments(), retainOfflineStoreWrites()]);
    const failed = results.find(result => result.status === 'rejected');
    if (failed?.status === 'rejected') throw new VolatileRetentionFailed(failed.reason);
  }

  clearPublicClient(): Promise<void> {
    const canceled = this.publicClient.cancelQueries();
    this.publicClient.clear();
    this.publicCancellation = Promise.all([this.publicCancellation, canceled]).then(() => undefined);
    return this.publicCancellation;
  }

  client(generation: number): QueryClient {
    if (generation <= this.retired) throw new Error('The session client has retired');
    let client = this.clients.get(generation);
    if (!client) {
      client = newClient();
      this.clients.set(generation, client);
    }
    return client;
  }

  reserveIsland(generation: number): void {
    if (generation <= this.retired) return;
    if (this.islands.has(generation)) throw new Error('The session already has a React island');
    let finish = () => {};
    const released = new Promise<void>(resolve => { finish = resolve; });
    const island = { released, finish, attached: false, closing: false };
    this.islands.set(generation, island);
  }

  attachIsland(generation: number): () => void {
    const island = this.islands.get(generation);
    if (!island) return () => {};
    if (island.attached) throw new Error('The session already has a React island');
    island.attached = true;
    return () => {
      island.attached = false;
      island.closing = true;
      queueMicrotask(() => {
        if (island.attached) { island.closing = false; return; }
        if (this.islands.get(generation) === island) this.islands.delete(generation);
        island.finish();
      });
    };
  }

  retireNow(generation: number): void {
    if (generation <= this.retired) return;
    this.retired = generation;
    const client = this.clients.get(generation);
    if (client) void retireSessionWork(client);
    void this.clearPublicClient();
    clearSessionCaches();
    this.withdraw(generation);
    const island = this.islands.get(generation);
    if (island && !island.attached && !island.closing) {
      this.islands.delete(generation);
      island.finish();
    }
    void this.events.stop(generation).catch(() => undefined);
    void this.subscriptions.stop(generation).catch(() => undefined);
    void this.offline.retire(generation).catch(() => undefined);
  }

  release(generation: number): Promise<void> {
    const existing = this.releases.get(generation);
    if (existing && existing.state !== 'failed') return observeRelease(existing);
    const retry = !!existing;
    this.retireNow(generation);
    const client = this.clients.get(generation);
    const island = this.islands.get(generation)?.released ?? Promise.resolve();
    const events = this.events.stop(generation);
    const subscriptions = this.subscriptions.stop(generation);
    const offline = this.offline.retire(generation);
    const offlineWork = client ? retireSessionWork(client) : Promise.resolve();
    const canceled = client?.cancelQueries() ?? Promise.resolve();
    client?.clear();
    if (client) {
      cancelPendingTreeRefreshes(client);
      releasePropertiesClient(client);
    }
    const activity = Promise.allSettled([events, subscriptions, offline, offlineWork, canceled, this.publicCancellation]);
    const released = (async () => {
      await island;
      const widgets = await Promise.allSettled([waitForReactHostReleases()]);
      const work = await activity;
      let storage = await Promise.allSettled([waitForOfflineSessionClosures(retry), waitForDirtyDocWrites(retry)]);
      let persistence = await Promise.allSettled([waitForPersistenceClosures(retry)]);
      const volatilePages = volatilePageIds();
      const retiringWorkPages = volatileRetiringWorkPages();
      const otherPages = new Set([...volatilePages].filter(pageId => !retiringWorkPages.has(pageId)));
      if (hasOpenMemoryDocuments(otherPages)) throw new Error('Offline documents are still open');
      const storedPages = volatileStoredPageIds();
      if (storedPages.size) {
        const principal = this.principals.get(generation);
        if (principal) await syncVolatilePages(principal, storedPages).catch(() => undefined);
        storage = await Promise.allSettled([waitForOfflineSessionClosures(true), waitForDirtyDocWrites(true)]);
        persistence = await Promise.allSettled([waitForPersistenceClosures(true)]);
      }
      const volatile = await Promise.allSettled([this.retainVolatile()]);
      const failedWork = work.find(result => result.status === 'rejected');
      if (failedWork?.status === 'rejected') throw failedWork.reason;
      const failedStorage = [...storage, ...persistence, ...volatile].find(result => result.status === 'rejected');
      if (volatileRetiringWorkPages().size) {
        if (hasUncertainRecovery()) throw new UncertainRetentionFailed(failedStorage?.status === 'rejected' ? failedStorage.reason : undefined);
        throw new VolatileRetentionFailed(failedStorage?.status === 'rejected' ? failedStorage.reason : undefined);
      }
      if (failedStorage?.status === 'rejected') {
        if (volatilePageIds().size) {
          if (hasUncertainRecovery()) throw new UncertainRetentionFailed(failedStorage.reason);
          throw new VolatileRetentionFailed(failedStorage.reason);
        }
        throw failedStorage.reason instanceof VolatileRetentionFailed ? failedStorage.reason.failure : failedStorage.reason;
      }
      forgetUncertainRecoveries();
      const widget = widgets.find(result => result.status === 'rejected');
      if (widget?.status === 'rejected') throw new WidgetReleaseFailed(widget.reason);
      client?.clear();
      if (this.clients.get(generation) === client) this.clients.delete(generation);
      this.principals.delete(generation);
    })();
    const release: Release = { work: released, state: 'running', observed: null };
    this.releases.set(generation, release);
    void released.then(() => { release.state = 'done'; }, () => { release.state = 'failed'; });
    return observeRelease(release);
  }
}
