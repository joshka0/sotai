/**
 * The interface language an administrator chose for people who have not chosen their own
 * (`instance_settings.ui_lang`, migration 072). NULL means none was set: the browser language decides.
 * The one row exists from the migration on. Precedence: docs/adr/0033-interface-language-precedence.md.
 */
import { uiLanguageSchema, type UiLanguage } from '../shared/uiLanguage.js';
import { query, queryOne } from './db/pool.js';

const MISSING_ROW = 'instance_settings has no row: run the database migrations.';

export async function getInstanceLanguage(): Promise<UiLanguage | null> {
  const row = await queryOne<{ ui_lang: string | null }>('SELECT ui_lang FROM instance_settings WHERE id = 1');

  if (!row) throw new Error(MISSING_ROW);

  return row.ui_lang === null ? null : uiLanguageSchema.parse(row.ui_lang);
}

export async function setInstanceLanguage(lang: UiLanguage | null): Promise<UiLanguage | null> {
  const rows = await query<{ ui_lang: string | null }>('UPDATE instance_settings SET ui_lang = $1 WHERE id = 1 RETURNING ui_lang', [lang]);

  if (rows.length !== 1) throw new Error(MISSING_ROW);

  return rows[0].ui_lang === null ? null : uiLanguageSchema.parse(rows[0].ui_lang);
}
