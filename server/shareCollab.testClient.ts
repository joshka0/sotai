import { browserSocketPolyfill } from './auth/testSocket.js';
/**
 * Real y-websocket clients for shareCollab.test.ts: share-token and session
 * connections, sync and close waits, and the settle step that makes a
 * negative disk check able to fail.
 */
import WS from 'ws';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import * as storage from './fixture.js';

export function wsPolyfill() {
  return browserSocketPolyfill();
}

/**
 * P0 postmortem note: `initialText`, if passed, is inserted into the CLIENT's
 * doc BEFORE it ever connects — realistic for a test that only cares about
 * auth enforcement (view/edit/wrong-page/revoked below), but NEVER pass it in
 * a test that's actually checking content fidelity. A client that already
 * locally holds the "expected" text can make assertions pass whether or not
 * the server's own seeding worked correctly — which is exactly how the
 * original version of this file's main test missed the round-8 P0 (guest
 * synced an empty doc, its write-back wiped a real page's body): the guest
 * client here was pre-seeded with the same real body it was supposed to
 * receive FROM the server, so a `.toContain(...)` check on the eventual file
 * content passed regardless of which source — the client's own pre-loaded
 * text, or a correctly-seeded server doc — actually won the race. The
 * content-fidelity regression tests further down deliberately connect with
 * NO `initialText` (a genuinely empty local doc, like a real first-time
 * guest) and assert exact equality against the real body after sync.
 */
export async function connectShareClient(port: number, pageId: string, shareToken: string, initialText?: string): Promise<{ doc: Y.Doc; provider: WebsocketProvider }> {
  const doc = new Y.Doc();

  if (initialText !== undefined) doc.getText('content').insert(0, initialText);

  const provider = new WebsocketProvider(`ws://127.0.0.1:${port}/collab`, pageId, doc, {
    params: { share: shareToken },
    WebSocketPolyfill: wsPolyfill(),
    connect: true,
    disableBc: true,
  });

  return { doc, provider };
}

/**
 * Fix/share-identity: same as connectShareClient, but ALSO attaches a real
 * session cookie to the WS upgrade request — same trick collabBoards.test.ts's
 * cookieWs uses (a WS subclass that injects the Cookie header y-websocket's
 * own WebSocketPolyfill construction has no other hook for). Lets a test
 * open one connection carrying BOTH a session AND a `?share=` token, exactly
 * the shape server/collab.ts's attachToServer must resolve in favour of the
 * session.
 */
export function connectAuthedShareClient(port: number, pageId: string, shareToken: string, cookie: Record<string, string>): { doc: Y.Doc; provider: WebsocketProvider } {
  const doc = new Y.Doc();
  const cookieWs = browserSocketPolyfill(cookie);

  const provider = new WebsocketProvider(`ws://127.0.0.1:${port}/collab`, pageId, doc, {
    params: { share: shareToken },
    WebSocketPolyfill: cookieWs,
    connect: true,
    disableBc: true,
  });

  return { doc, provider };
}

export function waitSynced(provider: WebsocketProvider, timeoutMs = 8000): Promise<void> {
  if (provider.synced) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('sync timeout')), timeoutMs);

    const onSync = (isSynced: boolean) => {
      if (isSynced) {
        clearTimeout(t);
        provider.off('sync', onSync);
        resolve();
      }
    };

    provider.on('sync', onSync);
  });
}

/** Polls `check` until it returns true or `timeoutMs` elapses — used instead of a fixed
 * sleep for the write-back debounce (800ms nominal, but a fixed margin over that is
 * exactly the kind of timing assumption that gets flaky under real system load). */
export async function pollUntil(check: () => Promise<boolean>, timeoutMs = 5000, intervalMs = 100): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, intervalMs));
  }

  throw new Error(`pollUntil: condition not met within ${timeoutMs}ms`);
}

/** server/collab.ts WRITE_DEBOUNCE_MS: a live doc reaches disk this long after its last change. */
export const WRITE_DEBOUNCE_MS = 800;

/**
 * Makes a negative disk check able to fail. A session with write access appends
 * a control line and waits until the control line is on disk; the control is
 * sent after the refused write, so a persisted refused write would be on disk
 * by then too. Then waits until two debounce periods passed since the refused
 * write. Fails when the control never reaches disk (the setup cannot persist).
 */
export async function settleAfterRefusedWrite(port: number, pageId: string, writerCookie: Record<string, string>, refusedAt: number): Promise<void> {
  const writer = connectAuthedShareClient(port, pageId, '', writerCookie);

  try {
    await waitSynced(writer.provider);
    const control = `control-${refusedAt}-${Math.random().toString(36).slice(2)}`;
    writer.doc.transact(() => {
      const t = writer.doc.getText('content');
      t.insert(t.length, `\n\n${control}\n`);
    });
    await pollUntil(async () => (await storage.readFreshDocBody(pageId)).includes(control), 15_000);
  } finally {
    writer.provider.destroy();
  }

  const left = refusedAt + 2 * WRITE_DEBOUNCE_MS - Date.now();

  if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
}

export function waitClosed(provider: WebsocketProvider, timeoutMs = 8000): Promise<{ code: number }> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('close timeout')), timeoutMs);
    provider.on('connection-close', (event: CloseEvent | null) => {
      clearTimeout(t);
      resolve({ code: event?.code ?? 0 });
    });
  });
}
