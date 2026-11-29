/**
 * Contract: docs/design/sotai-rename-FAILURE-LIST.md, "Notify channels" (N1 to N3).
 *
 * Migration 077 renames the two notify functions and their channels to the product name. The server listens on
 * `sotai_tree_changed` and `sotai_page_properties` (server/treeSignal.ts, server/propertiesSignal.ts): a database
 * change must reach a listener on exactly those names, and no function of the old name may stay behind.
 * These tests run the real migrations in an isolated schema and listen with a plain pg client, as the server does.
 */
import type { Client, Notification } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { newListenClient, query } from './db/pool.js';
import { deleteTestSpace, setUpTestSchema } from './db/testSchema.js';
import * as fixture from './fixture.js';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 120_000 });

let teardown: () => Promise<void>;

let listener: Client;

let space: string;

let pageId: string;

let schema: string;

const heard: Notification[] = [];

const CHANNELS = ['sotai_tree_changed', 'sotai_page_properties', 'folio_tree_changed', 'folio_page_properties'];

beforeAll(async () => {
  teardown = await setUpTestSchema();
  schema = process.env.DB_SCHEMA as string;
  const user = await fixture.createUser({ email: `notify-${Date.now()}@test.local`, name: 'Ines Duarte', isAdmin: false });
  space = (await fixture.createSpace(`Notify ${Date.now()}`, user.id)).slug;
  pageId = (await fixture.createPage({ space, parentPath: '', kind: 'doc', title: 'Release plan' })).id;

  listener = newListenClient();
  await listener.connect();
  listener.on('notification', (n) => { if (JSON.parse(n.payload ?? '{}').schema === schema) heard.push(n); });

  for (const channel of CHANNELS) await listener.query(`LISTEN ${channel}`);
});

afterAll(async () => {
  await listener?.end().catch(() => {});
  await deleteTestSpace(space).catch(() => {});
  await teardown?.();
});

async function hear(channel: string, matches: (payload: Record<string, unknown>) => boolean): Promise<Notification | undefined> {
  const deadline = Date.now() + 5_000;

  while (Date.now() < deadline) {
    const found = heard.find((n) => n.channel === channel && matches(JSON.parse(n.payload ?? '{}')));

    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  return undefined;
}

describe('migration 077: notify channels', () => {
  it('N1: a page tree change reaches the listener on sotai_tree_changed, and not on the old channel', async () => {
    heard.length = 0;
    await query('UPDATE pages_index SET title = $2 WHERE id = $1', [pageId, 'Release plan, final']);
    const note = await hear('sotai_tree_changed', (p) => p.space === space);
    expect(note, 'no notification on sotai_tree_changed').toBeDefined();
    expect(JSON.parse(note?.payload ?? '{}')).toEqual({ schema, space });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(heard.filter((n) => n.channel === 'folio_tree_changed'), 'the old channel still carries a notification').toEqual([]);
  });

  it('N2: a property change reaches the listener on sotai_page_properties, and not on the old channel', async () => {
    const [{ frontmatter }] = await query<{ frontmatter: unknown }>('SELECT frontmatter FROM pages_index WHERE id = $1', [pageId]);
    expect(frontmatter, 'setup: the page must have been indexed once').not.toBeNull();
    heard.length = 0;
    await query(`UPDATE pages_index SET frontmatter = '{"owner":"Grace Hopper"}'::jsonb WHERE id = $1`, [pageId]);
    const note = await hear('sotai_page_properties', (p) => p.id === pageId);
    expect(note, 'no notification on sotai_page_properties').toBeDefined();
    expect(JSON.parse(note?.payload ?? '{}')).toEqual({ schema, space, id: pageId });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(heard.filter((n) => n.channel === 'folio_page_properties'), 'the old channel still carries a notification').toEqual([]);
  });

  it('N3: no function folio_notify_* exists after the migration, and the triggers still call a function', async () => {
    const functions = await query<{ proname: string }>(
      `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = current_schema() AND p.proname LIKE 'folio\\_notify\\_%'`,
    );

    expect(functions.map((f) => f.proname)).toEqual([]);

    const triggers = await query<{ tgname: string; fn: string }>(
      `SELECT t.tgname, p.proname AS fn FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = current_schema() AND NOT t.tgisinternal AND t.tgname IN ('pages_index_tree_notify_rows', 'pages_index_tree_notify_update', 'page_access_tree_notify', 'page_access_grants_tree_notify', 'pages_index_properties_notify')`,
    );

    expect(triggers.map((t) => t.tgname).sort()).toEqual(['page_access_grants_tree_notify', 'page_access_tree_notify', 'pages_index_properties_notify', 'pages_index_tree_notify_rows', 'pages_index_tree_notify_update']);
    expect(triggers.every((t) => t.fn.startsWith('sotai_notify_'))).toBe(true);
  });
});
