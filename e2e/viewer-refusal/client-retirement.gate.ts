// VF-09 of FAILURE-LIST.md: controlled retirement recovery must not acknowledge refused work.
// Foldkit (`main`) only: React has no controlled retirement recovery (ADR 0021).
// The client is the real recovery path: syncVolatilePages (retirementRecovery.ts) calls the
// exported syncRetiringDocument over a real WebSocket to the scripted server (scripted.ts).
// Only the `location` the product derives its collab URL from, and the one HTTP identity check
// recovery makes before it writes, are stubbed; no product hook is involved.
import assert from 'node:assert/strict';
import * as Y from 'yjs';
import { afterEach, beforeEach, vi } from 'vitest';
import { installSession } from '../../web/src/app/fk/session/unauthorized.ts';
import { memoryStore } from '../../web/src/app/offline/db.ts';
import { isDocDirty, listDirtyDocs, markDocDirty, resetDirtyDocsForTests, dirtyDocsReady, type DirtyDoc } from '../../web/src/app/offline/dirtyDocs.ts';
import { resetLocalPagesForTests, type LocalPage } from '../../web/src/app/offline/localPages.ts';
import { ownerKey } from '../../web/src/app/offline/ownership.ts';
import { persistYDoc, volatileDocumentSnapshots } from '../../web/src/app/offline/ydocPersistence.ts';
import { discardVolatilePages, forgetUncertainRecoveries, syncVolatilePages, volatilePageIds } from '../../web/src/app/offline/retirementRecovery.ts';
import { syncRetiringDocument } from '../../web/src/app/offline/syncEngine.ts';
import { BASE_TEXT, snapshot, type Script } from './scripted.ts';
import { fresh, item, setupClient, viewerServer } from './clientKit.ts';

// The recovery module graph reads `window.location` while it loads (auth/authClient.ts). Node has no window.
vi.hoisted(() => {
  (globalThis as { window?: unknown }).window = { location: { origin: 'http://127.0.0.1' } };
});

setupClient();

const OWNER = '00000000-0000-4000-8000-0000000000a1';

const PAGE = 'quarterly-budget-review';

// A pure deletion changes no state vector: the old client took the next ordinary sync reply as its confirmation.
const EDITED = (t: Y.Text) => {
  t.delete(0, 'Quarterly '.length);
};

const stateOf = (bytes: Uint8Array) => {
  const d = new Y.Doc();
  Y.applyUpdate(d, bytes);

  try {
    return d.getText('content').toString();
  } finally {
    d.destroy();
  }
};

beforeEach(() => {
  installSession({ instance: 'viewer-refusal-gate', generation: 1 }, () => undefined, OWNER);
  resetLocalPagesForTests(memoryStore<LocalPage>((p) => ownerKey(p.ownerId, p.id)));
  resetDirtyDocsForTests(memoryStore<DirtyDoc>((d) => ownerKey(d.ownerId, d.pageId)));
  forgetUncertainRecoveries();
});

afterEach(() => {
  discardVolatilePages(volatilePageIds());
  vi.unstubAllGlobals();
});

/** The tab's only copy of an edit made while offline: in memory, as when IndexedDB is unavailable. */
async function retainedEdit(script: Script) {
  const doc = new Y.Doc();
  const persistence = persistYDoc(PAGE, doc);
  await persistence.whenLoaded;
  Y.applyUpdate(doc, snapshot(script, EDITED));
  await markDocDirty(PAGE, 'doc', 'finance');
  await persistence.destroy();
  doc.destroy();
  await dirtyDocsReady();
  assert.equal(stateOf(volatileDocumentSnapshots().get(PAGE)!).startsWith('budget review'), true, 'fixture: the edit is retained in memory');
}

function connectTo(script: Script) {
  const url = new URL(script.url.replace('ws:', 'http:'));
  vi.stubGlobal('indexedDB', undefined);
  vi.stubGlobal('location', { protocol: 'http:', host: url.host, origin: url.origin, href: `${url.origin}/` });
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            user: { id: OWNER, name: 'Dana Whitfield', email: 'dana@example.com', isAdmin: false, createdAt: '2026-01-01T00:00:00.000Z' },
            memberships: {},
            signIn: { microsoft: false, bootstrap: false },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
    ),
  );
}

item('VF-09', 'retirement recovery keeps the retained snapshot and dirty record when the server refuses its updates', async () => {
  const script = await fresh(viewerServer);
  vi.stubGlobal('indexedDB', undefined);
  await retainedEdit(script);
  connectTo(script);

  const direct = await syncRetiringDocument(PAGE, volatileDocumentSnapshots().get(PAGE)!, new AbortController().signal, () => undefined, OWNER);
  assert.equal(direct, 'refused', 'the exported retiring sync did not report the refusal');

  await assert.rejects(() => syncVolatilePages(OWNER, new Set([PAGE])), 'recovery reported success for refused work');
  assert.equal(script.text, BASE_TEXT, 'a viewer connection changed the room');
  const kept = volatileDocumentSnapshots().get(PAGE);
  assert.ok(kept, 'recovery acknowledged (dropped) the retained snapshot');
  assert.equal(stateOf(kept).startsWith('budget review'), true, 'the retained snapshot lost the offline deletion');
  assert.equal(isDocDirty(PAGE, OWNER), true, 'recovery marked refused work clean');
  const record = listDirtyDocs().find((d) => d.ownerId === OWNER && d.pageId === PAGE);
  assert.equal(record?.refusal, 'READ_ONLY', 'the owned dirty record does not carry the READ_ONLY reason (ADR 0034, Retention and notice)');
  assert.deepEqual(volatilePageIds(), new Set([PAGE]));
});

item('VF-09', 'control: retirement recovery cleans the retained snapshot once the server accepts the checkpoint', async () => {
  const script = await fresh((s) => {
    s.autoAnswer = true;
  });

  vi.stubGlobal('indexedDB', undefined);
  await retainedEdit(script);
  connectTo(script);

  await syncVolatilePages(OWNER, new Set([PAGE]));
  assert.equal(script.text.startsWith('budget review'), true, 'the accepted deletion never reached the room');
  assert.equal(volatileDocumentSnapshots().has(PAGE), false, 'accepted work stayed retained');
  assert.equal(isDocDirty(PAGE, OWNER), false, 'accepted work stayed dirty');
  assert.equal(volatilePageIds().size, 0);
});
