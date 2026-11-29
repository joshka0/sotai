import { z } from 'zod';

/**
 * Every interface language, in the order the language list shows them: English (the default), then the rest.
 * A language ships when its `web/src/app/i18n/<code>.json` exists and `LANGUAGE_NAMES` (web/src/i18n/languages.ts) names
 * it, and `users_lang_check` and `instance_settings`' CHECK accept the same codes (db/migrations/071_more_languages.sql,
 * 072_instance_language.sql, 080_remove_ukrainian.sql): a new code goes in all four places, and a removed one
 * leaves all four, with a migration that moves stored choices (as 048 and 080 did).
 */
export const uiLanguageSchema = z.enum(['en', 'es', 'fr', 'de', 'pt', 'it', 'zh', 'ja', 'ru', 'sv', 'et']);

export type UiLanguage = z.infer<typeof uiLanguageSchema>;

export const DEFAULT_UI_LANGUAGE: UiLanguage = 'en';

/** PUT /api/admin/instance-language: the language for people who have not chosen one. `null` removes it, so the browser language decides. */
export const instanceLanguageBodySchema = z.object({ lang: uiLanguageSchema.nullable() }).strict();

export type InstanceLanguageBody = z.infer<typeof instanceLanguageBodySchema>;
