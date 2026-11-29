-- Ten more interface languages (es, fr, de, pt, it, zh, ja, ru, sv, et). Russian returns:
-- migration 048 removed it, and a person who saved ru before that was moved to uk, so no ru rows exist.
-- This only widens the constraint; no row changes.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_lang_check;
ALTER TABLE users ADD CONSTRAINT users_lang_check CHECK (lang IN ('uk', 'en', 'es', 'fr', 'de', 'pt', 'it', 'zh', 'ja', 'ru', 'sv', 'et'));
