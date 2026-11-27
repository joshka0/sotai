/**
 * A bound on how long a run's tool writes take to settle bounds the answer to
 * Stop or user removal, never the run's terminal event (Bedrock layer 3, fix
 * rounds 5 and 6; tla/assistant-runtime drain-cap counterexample). The storage
 * assumption is that the tool statement and lock timeouts end every statement;
 * this test removes them, so a COMMIT stays in flight past every bound. Stop
 * and removal must answer the bounded 503 ASSISTANT_SHUTDOWN_INCOMPLETE, as
 * Off does, and the run must emit no terminal event, settle or leave the
 * registry until the COMMIT settles.
 *
 * A deferred constraint trigger on page_content takes a shared advisory lock
 * at COMMIT; while the test holds that lock exclusively, the COMMIT of
 * sotai_update_page is in flight. The provider adapter ends as soon as its run
 * aborts, as the Cursor SDK does. PostgreSQL, storage, MCP and the run manager
 * are real.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PoolClient } from 'pg';
import type { AssistantRunEvent, User } from '../../shared/contracts.js';
import type { AssistantToolHandle } from './tools.js';

const HOLD_KEY = 4343;

const harness = vi.hoisted(() => ({ started: null as null | ((tools: unknown) => void) }));

vi.mock('../db/runWrites.js', async (original) => ({ ...(await original<typeof import('../db/runWrites.js')>()), toolStatementBounds: () => '' }));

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

const runtimePolicy = await import('./runtimePolicy.js');

const { getPool, query } = await import('../db/pool.js');

describe('a COMMIT held past every bound (real PG, in-process MCP)', () => {
  let teardownSchema: () => Promise<void>;
  const stamp = Date.now();
  let editor: User;
  let slug: string;
  let docId: string;
  let lock: PoolClient;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const admin = await fixture.createUser({ email: `cap-admin-${stamp}@test.local`, name: 'Cap Admin', isAdmin: true });
    await runtimePolicy.savePolicy({ runtime: 'cursor' }, admin.id);
    editor = await fixture.createUser({ email: `cap-editor-${stamp}@test.local`, name: 'Cap Editor', isAdmin: false });
    slug = (await fixture.createSpace(`Cap ${stamp}`, editor.id)).slug;
    await fixture.setMembership(slug, editor.id, 'admin');
    docId = (await fixture.createPage({ space: slug, parentPath: '', title: `Cap doc ${stamp}`, kind: 'doc' }, { docBody: '# Cap doc\n\nBefore.\n' })).id;
    lock = await getPool().connect();
    await query(`CREATE FUNCTION hold_cap_commit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      PERFORM pg_advisory_xact_lock_shared(${HOLD_KEY}); RETURN NULL; END $$`);
    await query('CREATE CONSTRAINT TRIGGER hold_cap_commit AFTER INSERT OR UPDATE ON page_content DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION hold_cap_commit()');
  }, 120_000);

  afterAll(async () => {
    lock?.release();
    await deleteTestSpace(slug).catch(() => {});
    await teardownSchema();
  });

  /** Starts a run whose sotai_update_page COMMIT is held, and runs `body` while it is held; then releases it and checks the run stops. */
  async function withHeldCommit(body: (runId: string, events: AssistantRunEvent[]) => Promise<void>): Promise<void> {
    const conversation = await assistantStore.insertConversation({ userId: editor.id, title: 'cap', cursorAgentId: `agent-cap-${Date.now()}-${Math.random()}`, model: 'auto' });
    const started = new Promise<AssistantToolHandle>((resolve) => { harness.started = (tools) => resolve(tools as AssistantToolHandle); });

    const { runId } = await runs.startRun({
      user: editor, conversation, message: 'Edit', runMode: 'agent', currentPath: null, space: slug, pageId: null,
      selection: { runtime: 'cursor', revision: runtimePolicy.cachedPolicy()!.revision, apiKey: 'test-key' },
    });

    const events: AssistantRunEvent[] = [];
    runs.subscribe(runId, 0, (event) => events.push(event));
    const tools = await started;
    await lock.query('SELECT pg_advisory_lock($1)', [HOLD_KEY]);
    let locked = true;

    try {
      void tools.call('sotai_update_page', { id: docId, markdown: `# Cap doc\n\nHeld ${Date.now()}.\n` }).catch(() => undefined);

      for (;;) {
        const waiting = await query<{ n: string }>(`SELECT count(*) AS n FROM pg_locks WHERE locktype = 'advisory' AND objid = ${HOLD_KEY} AND NOT granted`);

        if (waiting[0]!.n !== '0') break;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      await body(runId, events);
      expect(events.filter((event) => event.type === 'stopped' || event.type === 'error' || event.type === 'complete')).toEqual([]);
      await lock.query('SELECT pg_advisory_unlock($1)', [HOLD_KEY]);
      locked = false;
      const deadline = Date.now() + 20_000;

      while (events.at(-1)?.type !== 'stopped' && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
      expect(events.at(-1)?.type).toBe('stopped');
    } finally {
      if (locked) await lock.query('SELECT pg_advisory_unlock($1)', [HOLD_KEY]);
    }
  }

  const failure = (error: { status?: number; code?: string }) => `${error.status} ${error.code}`;

  it('Stop answers 503 within its bound, and no terminal event appears until the COMMIT settles', async () => {
    // Before fix round 5 the run drain gave up after this bound plus 2 s and ended the run anyway.
    vi.stubEnv('ASSISTANT_TOOL_WRITE_TIMEOUT_MS', '1000');

    try {
      await withHeldCommit(async (runId) => {
        const before = Date.now();
        expect(await runs.stop(runId, editor.id).then(() => 'stopped', failure)).toBe('503 ASSISTANT_SHUTDOWN_INCOMPLETE');
        expect(Date.now() - before).toBeLessThan(10_000);
        // Past the old drain cap (3 s here) and past Stop's bound: the COMMIT is still held.
        await new Promise((resolve) => setTimeout(resolve, 1_000));
      });
    } finally {
      vi.unstubAllEnvs();
    }
  }, 60_000);

  it('user removal answers the same 503 ASSISTANT_SHUTDOWN_INCOMPLETE as Stop and Off, and the run ends only after the COMMIT', async () => {
    await withHeldCommit(async () => {
      const before = Date.now();
      expect(await runs.cancelRemovedUserRuns(editor.id).then(() => 'ended', failure)).toBe('503 ASSISTANT_SHUTDOWN_INCOMPLETE');
      expect(Date.now() - before).toBeLessThan(15_000);
    });
  }, 60_000);
});
