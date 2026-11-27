/**
 * No write of an assistant tool call lands after its run has ended
 * (Bedrock layer 3, Agent writes). A row lock holds `sotai_update_page` inside its
 * transaction; the run then aborts (Stop, Off, user removal and a deadline all
 * abort the same signal). When the lock is released after the run ended, the
 * write must roll back. PostgreSQL, storage and MCP are real.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { User } from '../../shared/contracts.js';
import { RunEndedWriteError, RunWrites } from '../db/runWrites.js';

const { setUpTestSchema, deleteTestSpace } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const { getPool, query } = await import('../db/pool.js');

const { readCommittedBody } = await import('../storage.js');

const { openAssistantTools } = await import('./tools.js');

describe('assistant tool writes after the run ends (real PG, in-process MCP)', () => {
  let teardownSchema: () => Promise<void>;
  const stamp = Date.now();
  let editor: User;
  let slug: string;
  let pageId: string;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    editor = await fixture.createUser({ email: `run-end-${stamp}@test.local`, name: 'editor', isAdmin: false });
    slug = (await fixture.createSpace(`Run End ${stamp}`, editor.id)).slug;
    await fixture.setMembership(slug, editor.id, 'admin');
    pageId = (await fixture.createPage({ space: slug, parentPath: '', title: `Held ${stamp}`, kind: 'doc' }, { docBody: '# Held\n\nBefore.\n' })).id;
  });

  afterAll(async () => {
    await deleteTestSpace(slug).catch(() => {});
    await teardownSchema();
  });

  it('a write that is held inside its transaction when the run aborts rolls back instead of committing later', async () => {
    const run = new AbortController();
    const tools = await openAssistantTools(editor, 'agent', { writes: new RunWrites(), runId: 'r', conversationId: 'c', space: slug, pageId, signal: run.signal });
    const lock = await getPool().connect();

    try {
      await lock.query('BEGIN');
      await lock.query('SELECT 1 FROM page_content WHERE page_id = $1 FOR UPDATE', [pageId]);
      const write = tools.call('sotai_update_page', { id: pageId, markdown: '# Held\n\nWritten after the end.\n' });
      // Let the call reach the row lock.
      await new Promise((resolve) => setTimeout(resolve, 300));
      run.abort();
      await expect(write).rejects.toMatchObject({ name: 'AssistantRunCancelledError' });
      await lock.query('COMMIT');
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(await readCommittedBody(pageId)).not.toContain('Written after the end');
    } finally {
      await lock.query('ROLLBACK').catch(() => {});
      lock.release();
      await tools.close();
    }
  });

  it('an autocommit statement held on a lock when the run aborts rolls back instead of committing later', async () => {
    const run = new AbortController();
    const writes = new RunWrites();
    const lock = await getPool().connect();

    try {
      await lock.query('BEGIN');
      await lock.query('SELECT 1 FROM pages_index WHERE id = $1 FOR UPDATE', [pageId]);
      const write = writes.run(run.signal, () => query('UPDATE pages_index SET title = $2 WHERE id = $1', [pageId, 'Written after the end']));
      write.catch(() => undefined);

      // Abort only once PostgreSQL reports the statement waiting on the lock.
      for (;;) {
        const waiting = await getPool().query("SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE 'UPDATE pages_index SET title%'");

        if (waiting.rowCount) break;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }

      run.abort();
      await lock.query('COMMIT');
      await expect(write).rejects.toBeInstanceOf(RunEndedWriteError);
      await writes.settled();
      const row = await getPool().query<{ title: string }>('SELECT title FROM pages_index WHERE id = $1', [pageId]);
      expect(row.rows[0]!.title).not.toBe('Written after the end');
    } finally {
      await lock.query('ROLLBACK').catch(() => {});
      lock.release();
    }
  });

  it('a SELECT that writes, run untracked inside a tool call, is refused by PostgreSQL instead of writing', async () => {
    const { query } = await import('../db/pool.js');
    const writes = new RunWrites();
    await expect(writes.run(new AbortController().signal, () => query('SELECT 1 AS n INTO run_writes_probe'))).rejects.toThrow(/read-only/);
    expect(await query("SELECT to_regclass('run_writes_probe') AS t")).toEqual([{ t: null }]);
  });
});
