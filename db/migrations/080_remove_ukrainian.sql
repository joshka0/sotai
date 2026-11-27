-- The Ukrainian interface language is gone (owner's decision, 2026-11-15): the app no longer ships it.
-- Anyone who had picked it, and an instance whose administrator set it, move to English. The columns
-- accept only what the app ships (uiLanguageSchema in shared/uiLanguage.ts), as migration 048 did for Russian.
-- Page content in Ukrainian is not affected: this is the interface language only.
UPDATE users SET lang = 'en' WHERE lang = 'uk';
UPDATE instance_settings SET ui_lang = 'en' WHERE ui_lang = 'uk';
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_lang_check;
ALTER TABLE users ADD CONSTRAINT users_lang_check CHECK (lang IN ('en', 'es', 'fr', 'de', 'pt', 'it', 'zh', 'ja', 'ru', 'sv', 'et'));
ALTER TABLE instance_settings DROP CONSTRAINT IF EXISTS instance_settings_ui_lang_check;
ALTER TABLE instance_settings ADD CONSTRAINT instance_settings_ui_lang_check
  CHECK (ui_lang IS NULL OR ui_lang IN ('en', 'es', 'fr', 'de', 'pt', 'it', 'zh', 'ja', 'ru', 'sv', 'et'));
