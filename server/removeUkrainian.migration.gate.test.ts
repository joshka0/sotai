import { readFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import type { PoolClient } from 'pg';
import { uiLanguageSchema } from '../shared/uiLanguage.js';
import { setUpTestSchema } from './db/testSchema.js';
import * as store from './fixture.js';
import { serverText, serverTextLanguages } from './serverText.js';

const migration = new URL('../db/migrations/080_remove_ukrainian.sql', import.meta.url);
let teardown: (() => Promise<void>) | undefined;
let pool: ReturnType<typeof import('./db/pool.js').getPool>;
let client: PoolClient | undefined;
const seeded: Array<{ id: string; lang: string | null }> = [];

beforeAll(async () => {
  teardown = await setUpTestSchema();
  pool = (await import('./db/pool.js')).getPool();
  for (const [i, lang] of ['uk', ...uiLanguageSchema.options, null].entries()) {
    const user = await store.createUser({ email: `migration-${i}@example.com`, name: `Person ${i}`, isAdmin: false });
    seeded.push({ id: user.id, lang });
  }
});

beforeEach(async () => {
  client = await pool.connect();
  await client.query('BEGIN');
  await client.query(await readFile(new URL('../db/migrations/071_more_languages.sql', import.meta.url), 'utf8'));
  await client.query('DROP TABLE instance_settings');
  await client.query(await readFile(new URL('../db/migrations/072_instance_language.sql', import.meta.url), 'utf8'));
  for (const { id, lang } of seeded) await client.query('UPDATE users SET lang = $1 WHERE id = $2', [lang, id]);
});

afterEach(async () => {
  if (client) {
    await client.query('ROLLBACK');
    client.release();
    client = undefined;
  }
});
afterAll(async () => { await teardown?.(); });

function database(): PoolClient {
  if (!client) throw new Error('The migration test transaction has not started.');
  return client;
}

it('L6 migration 080 replaces retired profile choices and preserves all other rows', async () => {
  const db = database();
  const before = (await db.query('SELECT * FROM users ORDER BY id')).rows;
  await db.query(await readFile(migration, 'utf8'));
  expect((await db.query('SELECT * FROM users ORDER BY id')).rows).toEqual(
    before.map(row => ({ ...row, lang: row.lang === 'uk' ? 'en' : row.lang })),
  );
});

it('L7 migration 080 replaces the retired instance choice and preserves other defaults', async () => {
  const db = database();
  for (const lang of ['uk', ...uiLanguageSchema.options, null]) {
    await db.query('SAVEPOINT instance_case');
    await db.query('UPDATE instance_settings SET ui_lang = $1 WHERE id = 1', [lang]);
    await db.query(await readFile(migration, 'utf8'));
    expect((await db.query('SELECT id, ui_lang FROM instance_settings')).rows, String(lang)).toEqual([{ id: 1, ui_lang: lang === 'uk' ? 'en' : lang }]);
    await db.query('ROLLBACK TO SAVEPOINT instance_case');
    await db.query('RELEASE SAVEPOINT instance_case');
  }
});

it('L8 both database checks refuse retired choices and accept every remaining language and NULL', async () => {
  const db = database();
  await db.query(await readFile(migration, 'utf8'));
  for (const [table, column] of [['users', 'lang'], ['instance_settings', 'ui_lang']]) {
    for (const lang of [...uiLanguageSchema.options, null]) await db.query(`UPDATE ${table} SET ${column} = $1`, [lang]);
    await db.query('SAVEPOINT refused_language');
    await expect(db.query(`UPDATE ${table} SET ${column} = $1`, ['uk'])).rejects.toMatchObject({ code: '23514' });
    await db.query('ROLLBACK TO SAVEPOINT refused_language');
    await db.query('RELEASE SAVEPOINT refused_language');
  }
});

it('L10 a migrated profile receives English server text with no retired server bundle', async () => {
  const db = database();
  const old = seeded.find(row => row.lang === 'uk');
  if (!old) throw new Error('The retired profile fixture is missing.');
  await db.query(await readFile(migration, 'utf8'));
  const { rows } = await db.query<{ lang: string }>('SELECT lang FROM users WHERE id = $1', [old.id]);
  expect(rows[0]?.lang).toBe('en');
  expect(serverTextLanguages()).not.toContain('uk');
  expect(serverText('table.defaultView', rows[0]?.lang)).toBe('All records');
  for (const key of ['oauth.title', 'import.emptyPage', 'audit.deletedUser'] as const) {
    expect(serverText(key, rows[0]?.lang)).toBe(serverText(key, 'en'));
    expect(serverText(key, rows[0]?.lang)).not.toBe(key);
  }
});
