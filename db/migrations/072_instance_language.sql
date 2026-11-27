-- The interface language of the instance: what a person sees when they have not chosen their own
-- (users.lang) and an administrator set one. NULL = not set, so the browser language decides.
-- One row, id = 1, as in every singleton table: the INSERT below makes it exist from here on.
-- The CHECK lists the same codes as users_lang_check (071) and uiLanguageSchema (shared/uiLanguage.ts).
CREATE TABLE instance_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  ui_lang text CHECK (ui_lang IS NULL OR ui_lang IN ('uk', 'en', 'es', 'fr', 'de', 'pt', 'it', 'zh', 'ja', 'ru', 'sv', 'et'))
);
INSERT INTO instance_settings (id) VALUES (1);
