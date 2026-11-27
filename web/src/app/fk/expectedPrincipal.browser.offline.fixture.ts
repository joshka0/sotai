// Real browser storage and retained-work acceptance cases.
import * as Y from 'yjs';
import { principalFetch } from '../principalFetch';
import { fetchOnce } from '../api-transport';
import * as pages from '../offline/localPages';
import * as dirty from '../offline/dirtyDocs';
import * as metadata from '../offline/db';
import * as persistence from '../offline/ydocPersistence';
import * as recovery from '../offline/retirementRecovery';
import { ownerKey } from '../offline/ownership';
import { retainedOfflineWork } from '../offline/retainedWork';
import { check, equal, install, errorOf, database, rows, put, type Input } from './expectedPrincipal.browser.support';

export async function F10(input: Input): Promise<void> {
  install(input.a);
  // A real IDB read stays pending while a second generation becomes current.
  // createLocalPage captures before its first microtask, even with an already-open DB.
  const work = errorOf(pages.createLocalPage({ space: input.space, parentPath: '', title: 'Original owner only', kind: 'doc' }));
  install(input.b, 2);
  equal(await work, 'ExpectedPrincipalError', 'Identity switch during initial read must not rebind a new offline page');
  equal(pages.listLocalPages(), [], 'Replacement owner received a stale page');
  install(input.a, 3);
  const a = await pages.createLocalPage({ space: input.space, parentPath: '', title: 'Same title', kind: 'doc' });
  install(input.b, 4);
  const b = await pages.createLocalPage({ space: input.space, parentPath: '', title: 'Same title', kind: 'doc' });
  equal([a.ownerId, b.ownerId, a.path, b.path], [input.a, input.b, 'same-title.md', 'same-title.md'], 'Owner-qualified path allocation');
  const child = await pages.createLocalPage({ space: input.space, parentPath: 'same-title', title: 'Child', kind: 'doc' });
  equal(child.parentId, b.id, 'Parent lookup borrowed another owner');
}

export async function F11(input: Input): Promise<void> {
  install(input.a);
  await dirty.dirtyDocsReady();
  await dirty.markDocDirty(input.page, 'doc', input.space);
  const closingA = () => dirty.markDocClean(input.page, input.a);
  install(input.b, 2);
  await dirty.markDocDirty(input.page, 'doc', input.space);
  equal(await errorOf(Promise.resolve().then(closingA)), 'ExpectedPrincipalError', 'Foreign close cannot clean replacement work');
  check(dirty.isDocDirty(input.page, input.b), 'Late A close erased B dirty record');
  install(input.a, 3);
  check(dirty.isDocDirty(input.page, input.a), 'Late A close erased retained original');
  await dirty.markDocClean(input.page, input.a);
  install(input.b, 4);
  check(dirty.isDocDirty(input.page, input.b), 'Owner clean erased B');
}

export async function F12(input: Input): Promise<void> {
  install(input.a);
  const legacy = { id: 'legacy', title: 'Legacy title', ownerId: input.a };

  const db = await database('sotai-offline', 1, (db) => {
    db.createObjectStore('pages');
    db.createObjectStore('dirty');
  });

  await put(db, 'pages', legacy, 'legacy');
  db.close();
  const store = metadata.openStore<{ id: string; ownerId?: string; title: string }>('pages', (row) => ownerKey(row.ownerId, row.id));
  const loaded = await store.getAll();
  equal(loaded, [{ ...legacy, ownerId: undefined }], 'Legacy owner field must not be trusted');
  await store.put({ id: 'same', ownerId: input.a, title: 'Owned A' });
  await store.put({ id: 'same', ownerId: input.b, title: 'Owned B' });
  const upgraded = await database('sotai-offline');
  equal(upgraded.version, 2, 'Metadata schema version');
  equal(await rows(upgraded, 'pages'), [legacy], 'Upgrade rewrote legacy data');
  equal(
    await rows(upgraded, 'owned-pages'),
    [
      { key: JSON.stringify([input.a, 'same']), value: { id: 'same', ownerId: input.a, title: 'Owned A' } },
      { key: JSON.stringify([input.b, 'same']), value: { id: 'same', ownerId: input.b, title: 'Owned B' } },
    ].sort((a, b) => a.key.localeCompare(b.key)),
    'v2 owner tuple rows',
  );
  upgraded.close();
}

export async function F13(input: Input): Promise<void> {
  install(input.a);
  const legacy = await database('sotai-offline', 1, (db) => db.createObjectStore('pages'));
  await put(legacy, 'pages', { id: 'legacy', title: 'Keep v1' }, 'legacy');
  const store = metadata.openStore<{ id: string }>('pages', (row) => row.id);
  equal(await store.getAll(), [], 'Blocked upgrade must return unavailable memory state');
  check(retainedOfflineWork().unavailable, 'Blocked upgrade is not reported unavailable');
  legacy.close();
  // A refused late upgrade must abort, rather than adopt or rewrite v1.
  const reopened = await database('sotai-offline');
  equal(reopened.version, 1, 'Refused late upgrade changed v1');
  equal(await rows(reopened, 'pages'), [{ id: 'legacy', title: 'Keep v1' }], 'Blocked upgrade lost v1');
  reopened.close();
}

export async function F13Aborted(input: Input): Promise<void> {
  install(input.a);
  const db = await database('sotai-offline', 1, (db) => db.createObjectStore('pages'));
  await put(db, 'pages', { id: 'legacy', title: 'Keep aborted upgrade' }, 'legacy');
  db.close();
  const native = indexedDB.open.bind(indexedDB);
  indexedDB.open = (name, version) => {
    const request = version === undefined ? native(name) : native(name, version);

    if (name === 'sotai-offline' && version === 2) request.addEventListener('upgradeneeded', () => queueMicrotask(() => request.transaction?.abort()));

    return request;
  };

  const store = metadata.openStore<{ id: string }>('pages', (row) => row.id);
  equal(await store.getAll(), [], 'Failed upgrade must not adopt v1');
  check(retainedOfflineWork().unavailable, 'Failed upgrade not reported unavailable');
  indexedDB.open = native;
  const old = await database('sotai-offline');
  equal(old.version, 1, 'Failed upgrade changed v1');
  equal(await rows(old, 'pages'), [{ id: 'legacy', title: 'Keep aborted upgrade' }], 'Failed upgrade lost v1 data');
  old.close();
}

export async function F14(input: Input): Promise<void> {
  install(input.a);
  const doc = new Y.Doc();
  const a = persistence.persistYDoc(input.page, doc);
  await a.whenLoaded;
  doc.getText('content').insert(0, 'private A text');
  await a.flush();
  install(input.b, 2);
  await a.destroy();
  const second = new Y.Doc();
  const b = persistence.persistYDoc(input.page, second);
  await b.whenLoaded;
  equal(second.getText('content').toString(), '', 'B loaded A persistence');
  second.getText('content').insert(0, 'private B text');
  await b.flush();
  await b.destroy();
  install(input.a, 3);
  const bytes = await persistence.readPersistedState(input.page);
  check(bytes, 'Original A copy missing');
  const restored = new Y.Doc();

  if (bytes) Y.applyUpdate(restored, bytes);
  equal(restored.getText('content').toString(), 'private A text', 'Async A destroy rebound to B');
  await persistence.copyPersistedState(input.page, `${input.page}-copy`);
  await persistence.clearPersistedState(input.page);
  install(input.b, 4);
  const bbytes = await persistence.readPersistedState(input.page);
  const rb = new Y.Doc();

  if (bbytes) Y.applyUpdate(rb, bbytes);
  equal(rb.getText('content').toString(), 'private B text', 'A clear erased B');
  check(
    (await indexedDB.databases()).every((db) => !db.name?.startsWith('sotai-y-')),
    'A legacy Yjs database opened',
  );
  const native = window.indexedDB;
  Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined });

  try {
    install(input.a, 5);
    const memoryA = new Y.Doc();
    const pa = persistence.persistYDoc('memory-page', memoryA);
    memoryA.getText('content').insert(0, 'memory A');
    install(input.b, 6);
    await pa.destroy();
    const memoryB = new Y.Doc();
    const pb = persistence.persistYDoc('memory-page', memoryB);
    await pb.whenLoaded;
    equal(memoryB.getText('content').toString(), '', 'Memory fallback leaked A');
    memoryB.getText('content').insert(0, 'memory B');
    await pb.destroy();
    install(input.a, 7);
    await persistence.clearPersistedState('memory-page');
    install(input.b, 8);
    const reopened = new Y.Doc();
    const retained = persistence.persistYDoc('memory-page', reopened);
    await retained.whenLoaded;
    equal(reopened.getText('content').toString(), 'memory B', 'Memory cleanup erased foreign B');
    await retained.destroy();
  } finally {
    Object.defineProperty(window, 'indexedDB', { configurable: true, value: native });
  }
}

export async function F15(input: Input): Promise<void> {
  install(input.a);
  const native = indexedDB.open.bind(indexedDB);
  indexedDB.open = () => {
    throw new DOMException('Independent storage denial', 'SecurityError');
  };

  const a = await pages.createLocalPage({ space: input.space, parentPath: '', title: 'A volatile', kind: 'doc' });
  install(input.b, 2);
  const b = await pages.createLocalPage({ space: input.space, parentPath: '', title: 'B volatile', kind: 'doc' });
  install(input.a, 3);
  equal([...recovery.volatileStoredPageIds()], [a.id], 'Recovery must decode only A tuple keys');
  recovery.discardVolatilePages(new Set([a.id]));
  equal(metadata.volatileOfflineStoreKeys(), [JSON.stringify([input.b, b.id])], 'Acknowledgement must use owner-qualified keys');
  indexedDB.open = native;
}

export async function prepareRecovery(input: Input): Promise<string> {
  install(input.a);
  const page = await pages.createLocalPage({ space: input.space, parentPath: '', title: 'Retained original owner', kind: 'doc' });
  await persistence.seedLocalPage(page);
  const doc = new Y.Doc();
  const persisted = persistence.persistYDoc(input.page, doc);
  await persisted.whenLoaded;
  doc.getText('content').insert(0, '# Retained server document\n');
  await persisted.flush();
  await persisted.destroy();
  await dirty.markDocDirty(input.page, 'doc', input.space);

  return page.id;
}

export async function recover(input: Input, id: string): Promise<string> {
  return errorOf(recovery.syncVolatilePages(input.a, new Set([id, input.page])));
}

export async function prepareRetained(input: Input): Promise<void> {
  const v1 = await database('sotai-offline', 1, (db) => {
    db.createObjectStore('pages');
    db.createObjectStore('dirty');
  });

  await put(
    v1,
    'pages',
    {
      id: 'old',
      title: 'UNOWNED SECRET TITLE',
      space: input.space,
      kind: 'doc',
      path: 'old.md',
      parentPath: '',
      state: 'pending',
      createdAt: '2026-01-01',
      attempts: 0,
    },
    'old',
  );
  v1.close();
  install(input.a);
  await pages.createLocalPage({ space: input.space, parentPath: '', title: 'FOREIGN SECRET TITLE', kind: 'doc' });
  const old = await database('sotai-y-legacy-secret', 1, (db) => db.createObjectStore('updates'));
  await put(old, 'updates', 'LEGACY SECRET TEXT', 'x');
  old.close();
}

export async function F19(input: Input): Promise<void> {
  install(input.a);
  const local = await pages.createLocalPage({ space: input.space, parentPath: '', title: 'Keep refused work', kind: 'doc' });
  const native = fetch;
  let calls = 0;
  window.fetch = async () => {
    calls++;

    return new Response(JSON.stringify({ code: 'EXPECTED_PRINCIPAL_MISMATCH', reason: 'mismatch', error: 'refused' }), { status: 409 });
  };

  equal(await errorOf(fetchOnce('/api/pages', { method: 'POST' })), 'ExpectedPrincipalError', 'Known refusal classified as unknown');
  equal(calls, 1, 'Known refusal replayed');
  check(pages.getLocalPage(local.id), 'Refusal erased recovery copy');
  install(input.a, 2);
  calls = 0;
  window.fetch = async () => {
    calls++;
    throw new TypeError('Independent lost response');
  };

  equal(await errorOf(fetchOnce('/api/pages', { method: 'POST' })), 'WriteOutcomeUnknownError', 'Lost response classified as known refusal');
  equal(calls, 1, 'Unknown write replayed');
  check(pages.getLocalPage(local.id), 'Unknown outcome erased recovery copy');
  window.fetch = native;
}
