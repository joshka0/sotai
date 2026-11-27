/**
 * Migrations 071 (users.lang accepts twelve codes) and 072 (instance_settings), on a real PostgreSQL schema that ran
 * every migration, so the CHECKs are as 080 (Ukrainian removed) left them. The language list lives in four places
 * that must agree: uiLanguageSchema, the bundle files, users_lang_check and instance_settings' CHECK.
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { uiLanguageSchema } from '../shared/uiLanguage.js';
import { setUpTestSchema } from './db/testSchema.js';
import * as authStore from './fixture.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The interface languages today: what every migration up to 080 leaves the CHECKs accepting. */
const CODES = ['en', 'es', 'fr', 'de', 'pt', 'it', 'zh', 'ja', 'ru', 'sv', 'et'];

/** The twelve codes migration 071 itself accepts, Ukrainian among them (080 removed it later). */
const CODES_071 = ['uk', ...CODES];

describe('migrations 071 and 072', () => {
  let teardownSchema: () => Promise<void>;
  let pool: Awaited<ReturnType<typeof import('./db/pool.js').getPool>>;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    pool = (await import('./db/pool.js')).getPool();
  });
  afterAll(async () => {
    await teardownSchema();
  });

  it('instance_settings starts with exactly one row and no language set', async () => {
    const { rows } = await pool.query('SELECT id, ui_lang FROM instance_settings');
    expect(rows).toEqual([{ id: 1, ui_lang: null }]);
  });

  it('instance_settings accepts each of the eleven codes and NULL, refuses pl, and never holds a second row', async () => {
    for (const code of CODES) {
      await pool.query('UPDATE instance_settings SET ui_lang = $1 WHERE id = 1', [code]);
      expect((await pool.query('SELECT ui_lang FROM instance_settings')).rows[0].ui_lang).toBe(code);
    }

    await pool.query('UPDATE instance_settings SET ui_lang = NULL WHERE id = 1');
    await expect(pool.query(`UPDATE instance_settings SET ui_lang = 'pl' WHERE id = 1`)).rejects.toThrow();
    await expect(pool.query(`UPDATE instance_settings SET ui_lang = 'RU' WHERE id = 1`)).rejects.toThrow();
    await expect(pool.query(`UPDATE instance_settings SET ui_lang = '' WHERE id = 1`)).rejects.toThrow();
    await expect(pool.query('INSERT INTO instance_settings (id) VALUES (2)')).rejects.toThrow();
    await expect(pool.query('INSERT INTO instance_settings (id, ui_lang) VALUES (1, $1)', ['de'])).rejects.toThrow();
    expect((await pool.query('SELECT id, ui_lang FROM instance_settings')).rows).toEqual([{ id: 1, ui_lang: null }]);
  });

  it('users.lang accepts each of the eleven codes and NULL, and refuses pl', async () => {
    const user = await authStore.createUser({ email: 'lang-codes@instance-language.test', name: 'Codes', isAdmin: false });

    for (const code of CODES) {
      await pool.query('UPDATE users SET lang = $1 WHERE id = $2', [code, user.id]);
      expect((await authStore.findUserById(user.id))?.lang).toBe(code);
    }

    await expect(pool.query(`UPDATE users SET lang = 'pl' WHERE id = $1`, [user.id])).rejects.toThrow();
    await pool.query('UPDATE users SET lang = NULL WHERE id = $1', [user.id]);
    expect((await authStore.findUserById(user.id))?.lang).toBeUndefined();
  });

  it('both CHECK lists, uiLanguageSchema and the bundle files hold the same eleven codes', async () => {
    const checks = await pool.query<{ def: string }>(
      `SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid
       WHERE t.relnamespace = current_schema()::regnamespace AND c.contype = 'c'
         AND ((t.relname = 'users' AND c.conname = 'users_lang_check') OR (t.relname = 'instance_settings' AND pg_get_constraintdef(c.oid) LIKE '%ui_lang%'))`,
    );

    expect(checks.rows).toHaveLength(2);
    const codesIn = (def: string) => [...def.matchAll(/'([a-z]{2})'/g)].map((m) => m[1]).sort();
    const files = (await readdir(path.join(ROOT, 'web/src/app/i18n'))).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
    const schema = [...uiLanguageSchema.options].sort();
    expect(schema).toEqual([...CODES].sort());
    expect(files).toEqual(schema);

    for (const { def } of checks.rows) expect(codesIn(def), def).toEqual(schema);
  });

  it('071 on the database as 048 to 070 left it: no row changes, every new code stored, pl refused, a replay is safe', async () => {
    // The constraint as migration 048 left it, and people who had saved uk, en or nothing.
    await pool.query('ALTER TABLE users DROP CONSTRAINT users_lang_check');
    await pool.query(`ALTER TABLE users ADD CONSTRAINT users_lang_check CHECK (lang IN ('uk', 'en'))`);
    const stored = ['uk', 'en', null, 'uk'];

    for (const [i, lang] of stored.entries()) {
      const user = await authStore.createUser({ email: `before-071-${i}@instance-language.test`, name: `Before ${i}`, isAdmin: false });
      await pool.query('UPDATE users SET lang = $1 WHERE id = $2', [lang, user.id]);
    }

    await expect(pool.query(`UPDATE users SET lang = 'ru' WHERE email = 'before-071-0@instance-language.test'`)).rejects.toThrow();
    const snapshot = async () => (await pool.query('SELECT id, lang FROM users ORDER BY id')).rows;
    const before = await snapshot();

    const sql = await readFile(path.join(ROOT, 'db/migrations/071_more_languages.sql'), 'utf8');
    await pool.query(sql);
    expect(await snapshot()).toEqual(before);

    for (const code of CODES_071) {
      await pool.query(`UPDATE users SET lang = $1 WHERE email = 'before-071-0@instance-language.test'`, [code]);
    }

    await expect(pool.query(`UPDATE users SET lang = 'pl' WHERE email = 'before-071-0@instance-language.test'`)).rejects.toThrow();

    await pool.query(sql); // replay
    await pool.query(`UPDATE users SET lang = 'et' WHERE email = 'before-071-0@instance-language.test'`);
    await expect(pool.query(`UPDATE users SET lang = 'pl' WHERE email = 'before-071-0@instance-language.test'`)).rejects.toThrow();
  });
});
