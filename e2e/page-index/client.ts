// Black-box client of the page-index gate. It speaks the public HTTP API, the MCP endpoint and the
// y-websocket protocol of `/collab/:id`, and reads the stack's own Postgres for the things FAILURES.md
// names: the committed body, `updated_at`, the retry columns, locks and backends. It imports no server module.
// `base.ts` holds SQL, HTTP and page operations; this file adds the index oracle, locks and cleanup.

import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { WorldBase } from './base.ts';
import { token, type Auth } from './base.ts';
import { compareMeta, type Expect } from './oracle.ts';
import { Hold } from './locks.ts';
import { docBody } from './fixtures.ts';

export * from './base.ts';

export class World extends WorldBase {
  holds: Hold[] = [];
  async close() { await this.releaseAll(); await this.pool.end(); }

  // ---- the index oracle ---------------------------------------------------
  /** Differences between the index (public API) and the committed body (psql). Empty means "matches its content". */
  async mismatches(id: string, ex: Expect = {}): Promise<string[]> {
    const row = await this.content(id);
    const auth = ex.viewer ?? this.auth(ex.base);
    const metaWire = await this.meta(id, auth);

    if (metaWire.status !== 200) return [`GET meta answered ${metaWire.status}`];
    const space = metaWire.body.space as string;
    const node = (await this.tree(space, auth)).find((n) => n.id === id);
    const searchWord = ex.word ?? /\bzq[a-z0-9]+/.exec(row.body)?.[0];
    const hits = searchWord ? await this.search(searchWord, space, auth) : undefined;
    const stale = ex.absentWords ? await Promise.all(ex.absentWords.map(async (w) => [w, await this.search(w, space, auth)] as const)) : [];
    const doc = ex.clean ? await this.doc(id, auth) : undefined;

    return compareMeta({
      id, stored: row.body, updatedAt: row.updated_at, meta: metaWire.body, treeNode: node, hits, staleHits: stale as any,
      docUpdatedAt: doc?.body?.updatedAt, clean: ex.clean ? await this.isClean(id) : undefined, expect: ex,
    });
  }
  /** Poll until the index matches the content (and is clean, when `ex.clean`). */
  async converges(id: string, ex: Expect = {}, ms = 90_000, label = `page ${id}`) {
    let last: string[] = ['not read'];
    const deadline = Date.now() + ms;

    while (Date.now() < deadline) {
      last = await this.mismatches(id, ex);

      if (last.length === 0) return;
      await delay(250);
    }

    assert.fail(`${label}: the index does not match its content ${ms} ms after the last write: ${last.join('; ')}`);
  }
  /** The index matches now (no polling). */
  async matchesNow(id: string, ex: Expect = {}, label = `page ${id}`) {
    const diff = await this.mismatches(id, ex);
    assert.deepEqual(diff, [], `${label}: the index does not match its content`);
  }

  /**
   * After saves that answered 200: a save without `indexPending` waited for its index, so the index
   * matches now; with `indexPending` it converges. A mismatch that heals later is reported as lag.
   */
  async afterSave(id: string, saves: Array<{ pending: boolean }>, ex: Expect = {}, label = `page ${id}`) {
    if (saves.some((s) => s.pending)) return this.converges(id, ex, 90_000, label);
    const first = await this.mismatches(id, ex);

    if (first.length === 0) return;
    const begin = Date.now();
    let later = first;

    while (Date.now() - begin < 15_000 && later.length) { await delay(250); later = await this.mismatches(id, ex); }

    assert.fail(later.length
      ? `${label}: the saves answered without indexPending, and the index still does not match 15 s later: ${later.join('; ')}`
      : `${label}: the saves answered without indexPending but the index matched only ${Date.now() - begin} ms later (was: ${first.join('; ')})`);
  }

  /** A point from which `assertNoDeadlock` looks: the server logs' sizes and the time. */
  mark() { return { logs: this.stack.logMark(), iso: new Date(Date.now() - 1000).toISOString() }; }
  /** Neither the server logs nor the Postgres log hold `deadlock detected` since the mark. */
  assertNoDeadlock(since: { logs: number[]; iso: string }, label = 'run') {
    const server = this.stack.logsSince(since.logs);
    const database = this.stack.pgLogSince(since.iso);
    assert.ok(!/deadlock detected/i.test(server), `${label}: the server log reports a deadlock`);
    assert.ok(!/deadlock detected/i.test(database), `${label}: the Postgres log reports a deadlock`);
  }

  /** A page P that links to a page T, both indexed. Locking T's `pages_index` row "blocks indexing for P". */
  async linkedPair(label: string) {
    const space = await this.space(label);
    const t = await this.create(space, `${label} target`, docBody(token()));
    const p = await this.create(space, `${label} source`);
    this.ok((await this.save(p.id, docBody(token(), { links: [`[[${t.stem}]]`] }))).wire, 'save P');
    await this.converges(p.id);
    await this.converges(t.id);

    return { space, t, p, bodyOf: (tk: string) => docBody(tk, { links: [`[[${t.stem}]]`] }) };
  }

  // ---- locks and cleanup --------------------------------------------------
  /** Lock rows in a psql-like session and keep the transaction open. `select` must return a `ctid` text column. */
  async hold(label: string, select: string, params: unknown[] = []): Promise<Hold> {
    const h = await Hold.open(this.stack.databaseUrl(this.opts.database), label, select, params);
    this.holds.push(h);
    this.note(`hold ${label}`, { pid: h.pid, ctids: h.ctids });

    return h;
  }
  lockIndexRow(pageId: string) { return this.hold(`pages_index ${pageId}`, 'SELECT ctid::text AS ctid FROM pages_index WHERE id = $1 FOR UPDATE', [pageId]); }
  lockLinkRows(pageId: string) { return this.hold(`page_links of ${pageId}`, 'SELECT ctid::text AS ctid FROM page_links WHERE source_page_id = $1 FOR UPDATE', [pageId]); }
  lockHeadingRow(pageId: string) { return this.hold(`page_headings of ${pageId}`, 'SELECT ctid::text AS ctid FROM page_headings WHERE page_id = $1 ORDER BY position LIMIT 1 FOR UPDATE', [pageId]); }
  async releaseAll() {
    for (const h of this.holds.splice(0)) await h.release();
  }
  private async healthy() {
    try { return (await this.http('/api/spaces', 'GET', undefined, this.auth(), 15_000)).status === 200; } catch { return false; }
  }
  /** After each case: no lock held, Postgres running, replica 0 up, replica 1 down. */
  async reset() {
    await this.releaseAll();
    this.stack.unpause();

    if (!this.stack.replicas[0].running) await this.stack.start(0);
    else if (!(await this.healthy())) {
      // A case left the server stalled (F5: a pool that never recovers): the next case needs a working one.
      this.note('reset', 'replica 0 did not answer a query-backed request within 15 s; it was killed and restarted');
      await this.stack.kill(0);
      await this.stack.start(0);
    }

    if (this.stack.replicas[1].running) await this.stack.stop(1, 20_000);
  }
}
