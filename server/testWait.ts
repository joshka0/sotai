import type { WebsocketProvider } from 'y-websocket';


export async function waitForCommittedContent(check: () => Promise<boolean>, ms = 3000): Promise<void> {
  const end = Date.now() + ms;

  for (;;) {
    if (await check()) return;

    if (Date.now() > end) throw new Error('committed content did not converge');
    await new Promise((r) => setTimeout(r, 25));
  }
}

/** Waits for a y-websocket provider's first sync (the real client, not a Y.Doc). */
export function waitSynced(provider: WebsocketProvider, timeoutMs = 10_000): Promise<void> {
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

/** Polls a condition and THROWS at its deadline; never returns an unmet condition. */
export async function pollUntil(check: () => Promise<boolean> | boolean, timeoutMs = 15_000, intervalMs = 100): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, intervalMs));
  }

  throw new Error(`pollUntil: condition not met within ${timeoutMs}ms`);
}

/**
 * Indexes every dirty page now, the way the sweeper would (ADR 0025 R4): tests do not run its timer. A due page that
 * another run still holds (a foreground index past its deadline) is claimed once that run lets it go.
 */
export async function sweepIndex(timeoutMs = 60_000): Promise<void> {
  const { sweepOnce } = await import('./indexV2/sweeper.js');
  const { DUE_SQL } = await import('./indexV2/dirty.js');
  const { getPool } = await import('./db/pool.js');
  const end = Date.now() + timeoutMs;

  for (;;) {
    if (await sweepOnce()) continue;

    // On the pool, as the claim reads: inside a test's open transaction its own uncommitted pages are not due yet.
    if ((await getPool().query(`SELECT 1 FROM page_content c WHERE ${DUE_SQL} LIMIT 1`)).rows.length === 0) return;

    if (Date.now() > end) throw new Error(`sweepIndex: a due page stayed locked for ${timeoutMs} ms`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

/** Indexes one page again from its committed content, as after a lost index (it is made dirty first). */
export async function reindexPage(id: string): Promise<void> {
  const { query } = await import('./db/pool.js');
  const { indexAfterCommit } = await import('./indexV2/indexPage.js');
  const { indexBehind } = await import('./content/savedPage.js');
  await query('UPDATE page_content SET indexed_rev = 0, index_retry_at = now() WHERE page_id = $1', [id]);
  await indexAfterCommit(id, Date.now());

  if (await indexBehind(id)) throw new Error(`page ${id} was not indexed`);
}
