// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { installSession } from '../fk/session/unauthorized';
import * as Y from 'yjs';
import { SessionResources } from '../fk/session/resources';
import { persistYDoc, volatileDocumentSnapshots, acknowledgeVolatileDocuments } from './ydocPersistence';
import { createLocalPage, listLocalPages, resetLocalPagesForTests } from './localPages';
import { resetDirtyDocsForTests } from './dirtyDocs';
import { discardVolatilePages, syncVolatilePages, volatilePageIds, forgetUncertainRecoveries, readRecoveryState } from './retirementRecovery';
import { openStore } from './db';
import { jsonResponse } from '../fk/network.steps';

beforeEach(() => { installSession({ instance: 'browser-fixture', generation: 1 }, () => {}, 'original'); });

beforeEach(() => { vi.stubGlobal('indexedDB', undefined); resetLocalPagesForTests(); resetDirtyDocsForTests(); forgetUncertainRecoveries(); });
afterEach(() => { discardVolatilePages(volatilePageIds()); vi.unstubAllGlobals(); });

async function memoryDoc(id: string, text: string) {
  const doc = new Y.Doc(); const persistence = persistYDoc(id, doc); doc.getText('content').insert(0, text);
  await persistence.destroy(); doc.destroy(); return persistence;
}

test('S3A2-130/131/132/133 storage loss checks principal before server writes and keeps memory-only records', async () => {
  const page = await createLocalPage({ space: 'docs', parentPath: '', title: 'Offline', kind: 'doc' });
  await memoryDoc(page.id, 'unconfirmed text');
  const writes: string[] = [];
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input), location.origin).pathname;
    if (init?.method === 'POST') writes.push(path);
    return Promise.resolve(jsonResponse({ user: { id: 'replacement', name: 'Other', email: 'other@example.com', isAdmin: false, createdAt: '2026-01-01T00:00:00.000Z' }, memberships: {}, signIn: { microsoft: false, bootstrap: false } }));
  }));
  const resources = new SessionResources(() => {}); resources.client(1); resources.bindPrincipal(1, 'original');
  await expect(resources.release(1)).rejects.toMatchObject({ name: 'VolatileRetentionFailed' });
  expect(writes).toEqual([]); expect(listLocalPages().map(p => p.id)).toEqual([page.id]); expect(volatilePageIds()).toEqual(new Set([page.id]));
  discardVolatilePages(new Set([page.id])); await resources.release(1);
  expect(listLocalPages()).toEqual([]); expect(volatilePageIds().size).toBe(0);
});

test('S3A2-132/134 safe server refusal retains local work for Retry or explicit discard', async () => {
  const page = await createLocalPage({ space: 'docs', parentPath: '', title: 'Refused', kind: 'doc' });
  const principal = { user: { id: 'original', name: 'Original', email: 'original@example.com', isAdmin: false, createdAt: '2026-01-01T00:00:00.000Z' }, memberships: {}, signIn: { microsoft: false, bootstrap: false } };
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => Promise.resolve(new URL(String(input), location.origin).pathname === '/api/auth/state'
    ? jsonResponse(principal) : new Response(JSON.stringify({ error: 'forbidden' }), { status: 403 }))));
  await expect(syncVolatilePages('original', new Set([page.id]))).rejects.toMatchObject({ status: 403 });
  expect(volatilePageIds()).toEqual(new Set([page.id])); expect(listLocalPages()).toHaveLength(1);
});

test('S3A2-138 an unknown server write outcome keeps retirement uncertain and Retry-only', async () => {
  const page = await createLocalPage({ space: 'docs', parentPath: '', title: 'Unknown outcome', kind: 'doc' });
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
    if (new URL(String(input), location.origin).pathname === '/api/auth/state') return Promise.resolve(jsonResponse({
      user: { id: 'original', name: 'Original', email: 'original@example.com', isAdmin: false, createdAt: '2026-01-01T00:00:00.000Z' }, memberships: {}, signIn: { microsoft: false, bootstrap: false },
    }));
    return Promise.reject(new TypeError('response lost after write'));
  }));
  const resources = new SessionResources(() => {}); resources.client(1); resources.bindPrincipal(1, 'original');
  await expect(resources.release(1)).rejects.toMatchObject({ name: 'UncertainRetentionFailed' });
  expect(volatilePageIds()).toEqual(new Set([page.id])); expect(listLocalPages()).toHaveLength(1);
  // Test cleanup is explicit and follows the evidence assertion. The UI must
  // never call discard for this uncertainty; its screen is checked separately.
  forgetUncertainRecoveries(); discardVolatilePages(new Set([page.id])); await resources.release(1);
});

test('S3A2-135/137 discard touches only the selected volatile page', async () => {
  const one = await createLocalPage({ space: 'docs', parentPath: '', title: 'One', kind: 'doc' });
  const two = await createLocalPage({ space: 'docs', parentPath: '', title: 'Two', kind: 'doc' });
  await memoryDoc(one.id, 'one'); await memoryDoc(two.id, 'two');
  expect(volatilePageIds().size).toBe(2); discardVolatilePages(new Set([one.id]));
  expect(volatilePageIds()).toEqual(new Set([two.id])); expect(listLocalPages().map(p => p.id)).toEqual([two.id]);
  const remaining = new Y.Doc(); Y.applyUpdate(remaining, volatileDocumentSnapshots().get(two.id)!);
  expect(remaining.getText('content').toString()).toBe('two'); remaining.destroy();
});

test('S3A2-136/139 two memory-only views merge edits and clearing one cannot erase the other', async () => {
  const first = new Y.Doc(); const p1 = persistYDoc('two-views', first);
  first.getText('content').insert(0, 'first');
  const second = new Y.Doc(); const p2 = persistYDoc('two-views', second); second.getText('content').insert(5, ' second');
  await p1.clear(); expect(volatilePageIds()).toContain('two-views');
  await p2.destroy(); const combined = new Y.Doc(); Y.applyUpdate(combined, volatileDocumentSnapshots().get('two-views')!);
  expect(combined.getText('content').toString()).toBe('first second');
  acknowledgeVolatileDocuments(new Set(['two-views'])); await p2.destroy(); expect(volatilePageIds()).not.toContain('two-views');
  first.destroy(); second.destroy(); combined.destroy();
});

test('S3A2-140 blocked recovery read rejects and closes a late-opened database without starting a transaction', async () => {
  const opening: { onblocked: (() => void) | null; onsuccess: (() => void) | null; result: { close: ReturnType<typeof vi.fn>; transaction: ReturnType<typeof vi.fn> } } = { onblocked: null, onsuccess: null,
    result: { close: vi.fn(), transaction: vi.fn() } };
  vi.stubGlobal('indexedDB', { open: () => opening });
  const read = readRecoveryState('blocked-page', new AbortController().signal);
  const rejection = expect(read).rejects.toThrow(/blocked/); opening.onblocked?.(); await rejection;
  opening.onsuccess?.(); expect(opening.result.close).toHaveBeenCalledTimes(1); expect(opening.result.transaction).not.toHaveBeenCalled();
});


test('S3A2-134/137 discarding volatile writes preserves durable records and restores an older durable version', async () => {
  type Record = { id: string; text: string };
  const disk = new Map<string, Record>(); let fail = false;
  const database = { objectStoreNames: { contains: () => true }, close: () => {}, transaction: () => {
    if (fail) throw new DOMException('quota', 'QuotaExceededError');
    const callbacks: { oncomplete: (() => void) | null } = { oncomplete: null };
    const tx = Object.assign(callbacks, { objectStore: () => ({
      getAll: () => ({ result: [...disk].map(([key, value]) => ({ key, value })) }),
      put: (row: { key: string; value: Record }) => { disk.set(row.key, row.value); return { result: undefined }; },
      delete: (id: string) => { disk.delete(id); return { result: undefined }; },
    }) });
    queueMicrotask(() => tx.oncomplete?.()); return tx;
  } };
  vi.stubGlobal('indexedDB', { open: () => {
    const callbacks: { onsuccess: (() => void) | null } = { onsuccess: null };
    const request = Object.assign(callbacks, { result: database });
    queueMicrotask(() => request.onsuccess?.()); return request;
  } });
  const store = openStore<Record>('pages', value => value.id);
  await store.put({ id: 'durable', text: 'safe on disk' }); await store.put({ id: 'edited', text: 'older durable edit' }); await store.getAll();
  fail = true; vi.spyOn(console, 'warn').mockImplementation(() => {});
  await store.put({ id: 'edited', text: 'new volatile edit' }); await store.put({ id: 'new', text: 'only in memory' });
  const previous = store.discardVolatile?.(new Set(['durable', 'edited', 'new']));
  expect(previous?.has('durable')).toBe(false); expect(previous?.get('edited')).toEqual({ id: 'edited', text: 'older durable edit' });
  expect(await store.getAll()).toEqual([{ id: 'durable', text: 'safe on disk' }, { id: 'edited', text: 'older durable edit' }]);
  expect([...disk.values()]).toEqual([{ id: 'durable', text: 'safe on disk' }, { id: 'edited', text: 'older durable edit' }]);
  vi.restoreAllMocks();
});
