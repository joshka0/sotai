/**
 * A write COMMIT of an assistant tool call that is in flight when its run is
 * aborted settles before the run's terminal event, and before user removal,
 * Off or Stop answer (Bedrock layer 3, fix round 1; tla/assistant-runtime
 * NoWriteCommitsAfterTerminal). Every Agent write tool is checked.
 *
 * A deferred constraint trigger on every product table takes a shared
 * advisory lock at COMMIT when the table is listed in `hold_tables`; while
 * the test holds that lock exclusively, the tool's COMMIT is in flight. An
 * autocommit statement commits the same way, so the post-commit index update
 * and the audit insert of a tool can be held alone. The provider adapter is replaced by one that
 * ends as soon as its run aborts, without waiting for its tool callbacks, as
 * the Cursor SDK does. PostgreSQL, storage, MCP and the run manager are real.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PoolClient } from 'pg';
import type { AssistantRunEvent, User } from '../../shared/contracts.js';
import type { AssistantToolHandle } from './tools.js';

const HOLD_KEY = 4242;

const harness = vi.hoisted(() => ({ started: null as null | ((tools: unknown) => void) }));

vi.mock('./runtime.js', () => ({
  executeAssistantRuntime: vi.fn(async (turn: Record<string, unknown> & { signal: AbortSignal }) => {
    const { openAssistantTools } = await import('./tools.js');
    const { AssistantRunCancelledError } = await import('./runtimeErrors.js');
    const conversation = turn.conversation as { id: string };

    const tools = await openAssistantTools(turn.user as User, 'agent', {
      runId: turn.runId as string, conversationId: conversation.id, space: turn.space as string, pageId: null, signal: turn.signal, writes: turn.writes as never,
    });

    harness.started?.(tools);

    try {
      await new Promise((_resolve, reject) => {
        if (turn.signal.aborted) reject(new AssistantRunCancelledError());
        turn.signal.addEventListener('abort', () => reject(new AssistantRunCancelledError()), { once: true });
      });
    } finally {
      void tools.close();
    }

    return '';
  }),
}));

const { setUpTestSchema, deleteTestSpace } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const assistantStore = await import('./store.js');

const runs = await import('./runs.js');

const { settleRunsOutside } = await import('./runDrain.js');

const runtimePolicy = await import('./runtimePolicy.js');

const { getPool, query } = await import('../db/pool.js');

type Ids = Record<string, string>;

describe('in-flight tool COMMITs settle before the run ends (real PG, in-process MCP)', () => {
  let teardownSchema: () => Promise<void>;
  const stamp = Date.now();
  let editor: User;
  let adminId: string;
  let slug: string;
  let lock: PoolClient;
  const ids: Ids = {};
  let allTables: string[] = [];

  async function startRun(): Promise<{ runId: string; tools: AssistantToolHandle; events: AssistantRunEvent[] }> {
    const conversation = await assistantStore.insertConversation({ userId: editor.id, title: 'drain', cursorAgentId: `agent-drain-${Date.now()}-${Math.random()}`, model: 'auto' });
    const started = new Promise<AssistantToolHandle>((resolve) => { harness.started = (tools) => resolve(tools as AssistantToolHandle); });

    const { runId } = await runs.startRun({
      user: editor, conversation, message: 'Edit', runMode: 'agent', currentPath: null, space: slug, pageId: null,
      selection: { runtime: 'cursor', revision: runtimePolicy.cachedPolicy()!.revision, apiKey: 'test-key' },
    });

    const events: AssistantRunEvent[] = [];
    runs.subscribe(runId, 0, (event) => events.push(event));

    return { runId, tools: await started, events };
  }

  async function callOk(tools: AssistantToolHandle, name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
    const result = await tools.call(name, args);

    if (result.isError) throw new Error(`${name} failed: ${result.text}`);

    try { return JSON.parse(result.text) as Record<string, unknown>; } catch { return {}; }
  }

  async function commitHeld(): Promise<boolean> {
    const rows = await query<{ n: string }>(`SELECT count(*) AS n FROM pg_locks WHERE locktype = 'advisory' AND objid = ${HOLD_KEY} AND NOT granted`);

    return Number(rows[0]!.n) > 0;
  }

  async function until(check: () => Promise<boolean>, what: string): Promise<void> {
    const deadline = Date.now() + 20_000;

    while (!(await check())) {
      if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }

  const settledState = (promise: Promise<unknown>) => {
    const state = { done: false };
    void promise.then(() => { state.done = true; }, () => { state.done = true; });

    return state;
  };

  /** Starts `name` with its COMMIT held, runs `end`, and checks that neither the terminal event nor `end` answers before the COMMIT settles. */
  async function heldWrite(name: string, args: (ids: Ids) => Record<string, unknown>, end: (runId: string) => Promise<unknown>, held: string[] = allTables): Promise<void> {
    await query('DELETE FROM hold_tables');
    await query('INSERT INTO hold_tables (name) SELECT unnest($1::text[])', [held]);
    const run = await startRun();
    await lock.query('SELECT pg_advisory_lock($1)', [HOLD_KEY]);
    let locked = true;

    try {
      void run.tools.call(name, args(ids)).catch(() => undefined);
      await until(commitHeld, `${name} to reach its COMMIT`);
      const ended = settledState(end(run.runId));
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(run.events.some((event) => event.type === 'stopped' || event.type === 'error' || event.type === 'complete'), `${name}: terminal event while its COMMIT is in flight`).toBe(false);
      expect(ended.done, `${name}: the end answered while its COMMIT is in flight`).toBe(false);
      await lock.query('SELECT pg_advisory_unlock($1)', [HOLD_KEY]);
      locked = false;
      await until(async () => ended.done, `${name}: the end to answer after the COMMIT`);
      expect(run.events.at(-1)?.type).toBe('stopped');
    } finally {
      if (locked) await lock.query('SELECT pg_advisory_unlock($1)', [HOLD_KEY]);
    }
  }

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const admin = await fixture.createUser({ email: `drain-admin-${stamp}@test.local`, name: 'Drain Admin', isAdmin: true });
    adminId = admin.id;
    await runtimePolicy.savePolicy({ runtime: 'cursor' }, adminId);
    editor = await fixture.createUser({ email: `drain-editor-${stamp}@test.local`, name: 'Drain Editor', isAdmin: false });
    slug = (await fixture.createSpace(`Drain ${stamp}`, editor.id)).slug;
    await fixture.setMembership(slug, editor.id, 'admin');
    ids.doc = (await fixture.createPage({ space: slug, parentPath: '', title: `Drain doc ${stamp}`, kind: 'doc' }, { docBody: '---\ntags: [drainold]\n---\n# Drain doc\n\nBefore.\n' })).id;

    // Fixtures made through the tools themselves, so each call below is a known-valid write.
    const setup = await startRun();
    const table = await callOk(setup.tools, 'sotai_table_create', { space: slug, parentPath: '', title: `Drain table ${stamp}`, columns: [{ name: 'Name', type: 'text' }, { name: 'Extra', type: 'text' }] });
    ids.table = String(table.id);
    const inserted = await callOk(setup.tools, 'sotai_table_insert', { id: ids.table, rows: [{ name: 'one' }, { name: 'two' }] });
    const rows = inserted.rows as Array<{ id: string }>;
    ids.row1 = rows[0]!.id;
    ids.row2 = rows[1]!.id;
    const view = await callOk(setup.tools, 'sotai_table_save_view', { id: ids.table, name: 'Drain view' });
    ids.view = String((view.view as { id: string }).id);
    const board = await callOk(setup.tools, 'sotai_create_board', { space: slug, parentPath: '', title: `Drain board ${stamp}`, sketch: { nodes: [{ id: 'a', type: 'rectangle', label: 'A', x: 0, y: 0 }] } });
    ids.board = String(board.id);
    const form = await callOk(setup.tools, 'sotai_create_form', { space: slug, parentPath: '', title: `Drain form ${stamp}`, fields: [{ label: 'Question' }] });
    ids.form = String(form.id);
    const base = await callOk(setup.tools, 'sotai_save_base', { space: slug, path: `drain-${stamp}.base`, yaml: 'views:\n  - type: table\n    name: All\n' });
    ids.base = String(base.id);
    ids.baseEtag = String(base.etag);
    await runs.stop(setup.runId, editor.id);

    lock = await getPool().connect();
    await query('CREATE TABLE hold_tables (name text PRIMARY KEY)');
    await query(`CREATE FUNCTION hold_commit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF EXISTS (SELECT 1 FROM hold_tables WHERE name = TG_TABLE_NAME) THEN PERFORM pg_advisory_xact_lock_shared(${HOLD_KEY}); END IF;
      RETURN NULL; END $$`);

    // The run's own rows and the runtime policy are never held: only what a tool writes.
    const tables = await query<{ relname: string }>(
      `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = current_schema() AND c.relkind = 'r' AND c.relname NOT LIKE 'ai\\_%'
          AND c.relname NOT IN ('instance_assistant_settings', 'hold_tables')`,
    );

    allTables = tables.map((t) => t.relname);

    for (const { relname } of tables) {
      await query(`CREATE CONSTRAINT TRIGGER hold_commit AFTER INSERT OR UPDATE OR DELETE ON "${relname}" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION hold_commit()`);
    }
  }, 120_000);

  afterAll(async () => {
    lock?.release();
    await deleteTestSpace(slug).catch(() => {});
    await teardownSchema();
  });

  const writes: Array<[string, (ids: Ids) => Record<string, unknown>]> = [
    ['sotai_create_board', () => ({ space: slug, parentPath: '', title: `Held board ${Date.now()}`, sketch: { nodes: [{ id: 'b', type: 'ellipse', x: 0, y: 0 }] } })],
    ['sotai_update_board', (i) => ({ id: i.board, sketch: { nodes: [{ id: 'c', type: 'diamond', x: 10, y: 10 }] } })],
    ['sotai_board_ops', (i) => ({ id: i.board, ops: [{ op: 'snap', grid: 40 }] })],
    ['sotai_create_page', () => ({ space: slug, parentPath: '', title: `Held page ${Date.now()}`, markdown: 'Held.' })],
    ['sotai_update_page', (i) => ({ id: i.doc, markdown: `# Drain doc\n\nHeld ${Date.now()}.\n` })],
    ['sotai_table_insert', (i) => ({ id: i.table, rows: [{ name: `held ${Date.now()}` }] })],
    ['sotai_table_update', (i) => ({ id: i.table, rowId: i.row1, values: { name: `updated ${Date.now()}` } })],
    ['sotai_table_delete', (i) => ({ id: i.table, rowIds: [i.row2] })],
    ['sotai_table_add_column', (i) => ({ id: i.table, name: `Added ${Date.now()}`, type: 'text' })],
    ['sotai_table_create', () => ({ space: slug, parentPath: '', title: `Held table ${Date.now()}` })],
    ['sotai_rename_tag', () => ({ space: slug, from: 'drainold', to: 'drainnew' })],
    ['sotai_set_page_properties', (i) => ({ id: i.doc, properties: { drainheld: `v${Date.now()}` }, merge: true })],
    ['sotai_save_base', (i) => ({ space: slug, id: i.base, etag: i.baseEtag, yaml: 'views:\n  - type: table\n    name: Held\n' })],
    ['sotai_create_form', () => ({ space: slug, parentPath: '', title: `Held form ${Date.now()}`, fields: [{ label: 'Held question' }] })],
    ['sotai_update_form', (i) => ({ id: i.form, title: `Held form title ${Date.now()}` })],
    ['sotai_table_update_column', (i) => ({ id: i.table, columnId: 'name', name: `Renamed ${Date.now()}` })],
    ['sotai_table_delete_column', (i) => ({ id: i.table, columnId: 'extra' })],
    ['sotai_table_save_view', (i) => ({ id: i.table, viewId: i.view, rowHeight: 'tall' })],
    ['sotai_table_delete_view', (i) => ({ id: i.table, viewId: i.view })],
  ];

  for (const [name, args] of writes) {
    it(`user removal: ${name}'s in-flight COMMIT settles before the stopped event and before removal answers`, async () => {
      await heldWrite(name, args, () => runs.cancelRemovedUserRuns(editor.id));
    }, 60_000);
  }

  it('user removal: the autocommit index update that follows sotai_update_page\'s COMMIT settles before the stopped event and before removal answers', async () => {
    await heldWrite('sotai_update_page', (i) => ({ id: i.doc, markdown: `# Drain doc\n\nIndex ${Date.now()}.\n` }), () => runs.cancelRemovedUserRuns(editor.id), ['pages_index']);
  }, 60_000);

  it('user removal: the audit insert of a write tool settles before the stopped event and before removal answers', async () => {
    await heldWrite('sotai_table_insert', (i) => ({ id: i.table, rows: [{ name: `audited ${Date.now()}` }] }), () => runs.cancelRemovedUserRuns(editor.id), ['audit_log']);
  }, 60_000);

  it('user removal during the read between sotai_update_page\'s COMMIT and its index update: the index update never starts', async () => {
    await query('CREATE TABLE IF NOT EXISTS index_updates (page_id text)');
    await query(`CREATE OR REPLACE FUNCTION log_index_update() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO index_updates (page_id) VALUES (NEW.id); RETURN NULL; END $$`);
    await query('DROP TRIGGER IF EXISTS log_index_update ON pages_index');
    await query('CREATE TRIGGER log_index_update AFTER UPDATE ON pages_index FOR EACH ROW EXECUTE FUNCTION log_index_update()');
    await query('DELETE FROM hold_tables');
    await query("INSERT INTO hold_tables (name) VALUES ('page_content')");
    const run = await startRun();
    const reader = await getPool().connect();
    await lock.query('SELECT pg_advisory_lock($1)', [HOLD_KEY]);
    let locked = true;

    try {
      void run.tools.call('sotai_update_page', { id: ids.doc, markdown: `# Drain doc\n\nBetween ${Date.now()}.\n` }).catch(() => undefined);
      await until(commitHeld, 'the content COMMIT');
      // Queued behind the held COMMIT, this lock then blocks the read that follows it.
      await reader.query('BEGIN');
      const tableLock = reader.query('LOCK TABLE page_content IN ACCESS EXCLUSIVE MODE');
      await lock.query('SELECT pg_advisory_unlock($1)', [HOLD_KEY]);
      locked = false;
      await tableLock;
      await until(async () => (await query<{ n: string }>("SELECT count(*) AS n FROM pg_locks WHERE relation = 'page_content'::regclass AND NOT granted"))[0]!.n !== '0', 'the read after the COMMIT to wait');
      const before = Number((await query<{ n: string }>('SELECT count(*) AS n FROM index_updates WHERE page_id = $1', [ids.doc]))[0]!.n);
      const removal = runs.cancelRemovedUserRuns(editor.id);
      await new Promise((resolve) => setTimeout(resolve, 300));
      await reader.query('COMMIT');
      await removal;
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(Number((await query<{ n: string }>('SELECT count(*) AS n FROM index_updates WHERE page_id = $1', [ids.doc]))[0]!.n)).toBe(before);
    } finally {
      if (locked) await lock.query('SELECT pg_advisory_unlock($1)', [HOLD_KEY]);
      await reader.query('ROLLBACK').catch(() => undefined);
      reader.release();
      await query('DROP TRIGGER IF EXISTS log_index_update ON pages_index');
    }
  }, 60_000);

  it('Stop: a tool read blocked by a lock does not hold the run; Stop answers while it waits', async () => {
    const run = await startRun();
    const blocker = await getPool().connect();

    try {
      await blocker.query('BEGIN');
      await blocker.query('LOCK TABLE page_content IN ACCESS EXCLUSIVE MODE');
      void run.tools.call('sotai_read_page', { id: ids.doc }).catch(() => undefined);
      await until(async () => (await query<{ n: string }>("SELECT count(*) AS n FROM pg_locks WHERE relation = 'page_content'::regclass AND NOT granted"))[0]!.n !== '0', 'sotai_read_page to wait for the lock');
      const stopped = settledState(runs.stop(run.runId, editor.id));
      await until(async () => stopped.done, 'Stop to answer while the read is blocked');
      expect(run.events.at(-1)?.type).toBe('stopped');
    } finally {
      await blocker.query('ROLLBACK').catch(() => undefined);
      blocker.release();
    }
  }, 60_000);

  /**
   * Holds the doc's content row for the whole callback, so sotai_update_page waits in its content write. (Its index
   * update used to be the held write; ADR 0025 bounds the index by its own 2-second deadline.)
   */
  async function withBlockedIndexUpdate(body: (run: Awaited<ReturnType<typeof startRun>>) => Promise<void>): Promise<void> {
    await query('DELETE FROM hold_tables');
    const run = await startRun();
    const blocker = await getPool().connect();

    try {
      await blocker.query('BEGIN');
      await blocker.query('SELECT 1 FROM page_content WHERE page_id = $1 FOR UPDATE', [ids.doc]);
      void run.tools.call('sotai_update_page', { id: ids.doc, markdown: `# Drain doc\n\nBlocked write ${Date.now()}.\n` }).catch(() => undefined);
      await until(async () => (await query<{ n: string }>(
        "SELECT count(*) AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query ILIKE '%FROM page_content WHERE page_id = $1 FOR UPDATE%' AND pid <> pg_backend_pid()",
      ))[0]!.n !== '0', 'the content write to wait for the row lock');
      await body(run);
    } finally {
      await blocker.query('ROLLBACK').catch(() => undefined);
      blocker.release();
    }
  }

  it('Stop with a write blocked for good: Stop answers within its bound, and the run never completes', async () => {
    await withBlockedIndexUpdate(async (run) => {
      const started = Date.now();
      const answer = await runs.stop(run.runId, editor.id).then(() => 'stopped', (error: { status?: number; code?: string }) => `${error.status} ${error.code}`);
      expect(Date.now() - started).toBeLessThan(10_000);
      expect(['stopped', '503 ASSISTANT_SHUTDOWN_INCOMPLETE']).toContain(answer);
      expect(run.events.some((event) => event.type === 'complete')).toBe(false);
    });
  }, 60_000);

  it('a write blocked for good ends at the tool write bound: the run then stops, with no completed answer', async () => {
    vi.stubEnv('ASSISTANT_TOOL_WRITE_TIMEOUT_MS', '1000');

    try {
      await withBlockedIndexUpdate(async (run) => {
        expect(await runs.stop(run.runId, editor.id)).toBe(true);
        expect(run.events.at(-1)?.type).toBe('stopped');
      });
    } finally {
      vi.unstubAllEnvs();
    }
  }, 60_000);

  it('Stop: an in-flight COMMIT settles before the stopped event and before Stop answers', async () => {
    await heldWrite('sotai_update_page', (i) => ({ id: i.doc, markdown: `# Drain doc\n\nStop ${Date.now()}.\n` }), (runId) => runs.stop(runId, editor.id));
  }, 60_000);

  it('Off: an in-flight COMMIT settles before the stopped event and before the shutdown settles', async () => {
    await heldWrite('sotai_update_page', (i) => ({ id: i.doc, markdown: `# Drain doc\n\nOff ${Date.now()}.\n` }), async () => {
      await runtimePolicy.savePolicy({ runtime: 'off' }, adminId);

      if (!(await settleRunsOutside('off', 20_000))) throw new Error('shutdown did not settle');
    });
    await runtimePolicy.savePolicy({ runtime: 'cursor' }, adminId);
  }, 60_000);

  it('Off then removal: a shutdown that captured the run does not answer while the removed run\'s COMMIT is in flight (ShutdownSuccessWaitsForWrites)', async () => {
    await heldWrite('sotai_update_page', (i) => ({ id: i.doc, markdown: `# Drain doc\n\nOff and removal ${Date.now()}.\n` }), async () => {
      await runtimePolicy.savePolicy({ runtime: 'off' }, adminId);
      const shutdown = settleRunsOutside('off', 20_000);
      await runs.cancelRemovedUserRuns(editor.id).catch(() => undefined);

      if (!(await shutdown)) throw new Error('shutdown did not settle');
    });
    await runtimePolicy.savePolicy({ runtime: 'cursor' }, adminId);
  }, 60_000);
});
