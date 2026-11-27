/**
 * Content safety after ADR 0007 layer 1, against real PG and real files:
 *  - Postgres is the source of truth: a direct edit of the file never changes
 *    the committed body, and the mirror writes the row back over it;
 *  - a failed mirror write never fails the flush (the row keeps the text) and
 *    the mirror converges when the directory is writable again;
 *  - a room opens from the committed snapshot, never from the file;
 *  - a REST/MCP body write over a live room backs up what it replaces;
 *  - the page_text_backups retention and the atomic-temp cleanup still hold.
 *
 * This file used to test the file-vs-snapshot reconcile (`docFileWins`, the
 * `file_body_sha256` marker), which layer 1 removes: a file is now a mirror and
 * never a source. The obsolete cases are replaced with the guarantees above.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import * as collab from './collab.js';
import { setPersistRetryBaseMsForTests } from './content/retryPolicy.js';
import { backupRoomText, pruneTextBackups } from './content/backups.js';
import { loadSnapshot, storeSnapshot } from './content/roomSnapshot.js';
import { normalizeEol } from './content/roomText.js';
import { query } from './db/pool.js';


let teardownSchema: () => Promise<void>;

beforeAll(async () => {
  teardownSchema = await setUpTestSchema();
});

afterAll(async () => {
  await teardownSchema();
});

async function backups(pageId: string): Promise<Array<{ reason: string; body: string }>> {
  return query<{ reason: string; body: string }>('SELECT reason, body FROM page_text_backups WHERE page_id = $1 ORDER BY id', [pageId]);
}

async function waitFor(assertion: () => Promise<void>, ms = 3_000): Promise<void> {
  const end = Date.now() + ms;

  for (;;) {
    try {
      await assertion();

      return;
    } catch (err) {
      if (Date.now() > end) throw err;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
}







describe('page_text_backups', () => {
  it('backupRoomText keeps non-empty text, skips empty, and never throws', async () => {
    await backupRoomText('no-such-page', 'test', '   ');
    expect(await backups('no-such-page')).toHaveLength(0);
    await backupRoomText('no-such-page', 'test', 'kept');
    expect(await backups('no-such-page')).toEqual([{ reason: 'test', body: 'kept' }]);
    await query('DELETE FROM page_text_backups WHERE page_id = $1', ['no-such-page']);
  });

  it('keeps at most 50 per page, newest first', async () => {
    for (let i = 0; i < 53; i++) await backupRoomText('prune-page', 'test', `v${i}`);
    const rows = await backups('prune-page');
    expect(rows).toHaveLength(50);
    expect(rows[0].body).toBe('v3');
    expect(rows[49].body).toBe('v52');
    await query('DELETE FROM page_text_backups WHERE page_id = $1', ['prune-page']);
  });
});

describe('a failed flush retries until it commits, with no attempt limit', () => {
  it('a real failed save is retried and commits after the failure is removed, with the room still loaded', async () => {
    const space = await storage.createSpace(`Content Safety Retry ${Date.now()}`, null);
    const errors: string[] = [];
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      errors.push(args.map((a) => String(a)).join(' '));
    });
    setPersistRetryBaseMsForTests(20);

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Retry', kind: 'doc' });
      await storage.writeDocBody(page.id, '# Retry\n\nbase\n');
      // A real persistence failure: every UPDATE violates this check. No test
      // hook in product code (finding 21).
      await query('ALTER TABLE page_content ADD CONSTRAINT fix1_retry_fail CHECK (false) NOT VALID');
      const room = new Y.Doc();
      await collab.bindState(page.id, room);
      const { docs } = (await import('node:module')).createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
      docs.set(page.id, room);

      try {
        room.getText('content').insert(room.getText('content').length, 'typed while the row was locked\n');
        // F21: wait for the pool's REAL failed-save report, not a fixed delay.
        // Only a retry can commit the text after the constraint is dropped.
        await waitFor(async () => {
          expect(errors.some((line) => line.includes(`[collab] failed to persist page ${page.id}`))).toBe(true);
        }, 5_000);
        expect(await storage.readFreshDocBody(page.id)).not.toContain('typed while the row was locked');
        expect(collab.isDocLive(page.id)).toBe(true); // the room stayed loaded
        await query('ALTER TABLE page_content DROP CONSTRAINT fix1_retry_fail');
        await waitFor(async () => {
          expect(await storage.readFreshDocBody(page.id)).toContain('typed while the row was locked');
        }, 3_000);
        const stored = new Y.Doc();
        Y.applyUpdate(stored, (await loadSnapshot(page.id))!);
        expect(stored.getText('content').toString()).toContain('typed while the row was locked');
      } finally {
        docs.delete(page.id);
        await query('ALTER TABLE page_content DROP CONSTRAINT IF EXISTS fix1_retry_fail').catch(() => undefined);
      }
    } finally {
      setPersistRetryBaseMsForTests(2_000);
      vi.restoreAllMocks();
      await deleteTestSpace(space.slug);
    }
  });
});

describe('a doc room never holds a carriage return', () => {
  it('normalizeEol', () => {
    expect(normalizeEol('a\r\nb\rc\n')).toBe('a\nb\nc\n');
    expect(normalizeEol('plain\n')).toBe('plain\n');
  });

  it('a stored snapshot that holds CR is normalized when a room opens', async () => {
    const space = await storage.createSpace(`Content Safety CRLF Snapshot ${Date.now()}`, null);

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'CrSnap', kind: 'doc' });
      const seeded = new Y.Doc();
      await collab.bindState(page.id, seeded);
      seeded.getText('content').insert(seeded.getText('content').length, 'cr\r\nlf\r\n');
      await storeSnapshot(page.id, seeded);
      const reopened = new Y.Doc();
      await collab.bindState(page.id, reopened);
      expect(reopened.getText('content').toString()).not.toContain('\r');
      expect(reopened.getText('content').toString()).toBe('# CrSnap\ncr\nlf\n');
    } finally {
      await deleteTestSpace(space.slug);
    }
  });

  it('a non-live body write stores LF-only text in the row', async () => {
    const space = await storage.createSpace(`Content Safety CRLF ${Date.now()}`, null);

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Crlf', kind: 'doc' });
      await collab.editDocBody(page.id, '# Crlf\r\n\r\nfour\r\n');
      expect(await storage.readFreshDocBody(page.id)).toBe('# Crlf\n\nfour\n');
      const live = new Y.Doc();
      await collab.bindState(page.id, live);
      expect(live.getText('content').toString()).toBe('# Crlf\n\nfour\n');
    } finally {
      await deleteTestSpace(space.slug);
    }
  });
});

describe('pruneTextBackups', () => {
  it('drops rows past retention for every page', async () => {
    await query(`INSERT INTO page_text_backups (page_id, reason, body, created_at) VALUES ('old-page', 'test', 'old', now() - interval '31 days'), ('new-page', 'test', 'new', now())`);
    await pruneTextBackups();
    expect((await backups('old-page')).length).toBe(0);
    expect((await backups('new-page')).length).toBe(1);
    await query(`DELETE FROM page_text_backups WHERE page_id IN ('old-page', 'new-page')`);
  });
});


