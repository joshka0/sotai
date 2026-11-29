/**
 * Migration 065_assistant_message_steps.sql (ADR 0027) on a database that already holds assistant messages: the
 * column is added without touching them, old messages have no steps, and a new message stores and returns its steps.
 * The test puts the database back to the state before 065 (column and migration record removed), then runs the real
 * migration runner.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AssistantStep } from '../../shared/contracts.js';

const { setUpTestSchema } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const assistantStore = await import('./store.js');

const { getPool, query } = await import('../db/pool.js');

const { runMigrations } = await import('../../db/migrate.js');

describe('migration 065: ai_messages.steps', () => {
  let teardownSchema: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
  });
  afterAll(async () => {
    await teardownSchema?.();
  });

  it('AS22 applies over existing messages, leaves them without steps, stores new steps, and a second run changes nothing', async () => {
    const user = await fixture.createUser({ email: `steps-migration-${Date.now()}@test.local`, name: 'Migration Tester', isAdmin: false });
    const conversation = await assistantStore.insertConversation({ userId: user.id, title: 'old', cursorAgentId: `agent-${Date.now()}`, model: 'auto' });
    const old = await assistantStore.insertMessage(conversation.id, 'assistant', 'An answer from before the migration.');

    // The database as it was before 065.
    await query('ALTER TABLE ai_messages DROP COLUMN steps');
    await query("DELETE FROM schema_migrations WHERE name = '065_assistant_message_steps.sql'");
    expect(await query("SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'ai_messages' AND column_name = 'steps'")).toHaveLength(0);

    const result = await runMigrations(getPool());
    expect(result.applied).toEqual(['065_assistant_message_steps.sql']);
    const [column] = await query<{ data_type: string; is_nullable: string }>("SELECT data_type, is_nullable FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'ai_messages' AND column_name = 'steps'");
    expect(column).toEqual({ data_type: 'jsonb', is_nullable: 'YES' });

    const [row] = await query<{ content: string; steps: unknown }>('SELECT content, steps FROM ai_messages WHERE id = $1', [old.id]);
    expect(row).toEqual({ content: 'An answer from before the migration.', steps: null });
    const listed = (await assistantStore.listMessages(conversation.id)).find((m) => m.id === old.id)!;
    expect(listed.steps ?? []).toEqual([]);

    const steps: AssistantStep[] = [{ kind: 'tool', id: 'toolu-1', name: 'sotai_read_page', status: 'complete', input: '{"id":"page-7"}', output: 'text' }];
    const fresh = await assistantStore.insertMessage(conversation.id, 'assistant', 'A new answer.', {}, steps);
    expect((await assistantStore.listMessages(conversation.id)).find((m) => m.id === fresh.id)!.steps).toEqual(steps);

    expect((await runMigrations(getPool())).applied).toEqual([]);
  });
});
