# ADR 0033: Interface language: lazy loading and an instance default

- Date: 2026-11-05
- Status: accepted
- Topic: effect-folio-i18n-languages

## Context

This branch (`feat/more-languages`) adds ten interface languages to `uk` and `en`. A language is a set of JSON
bundles, one per zone (`app` with its sub-bundles, `editor`, `diagrams`, `markdown`, `tables`, `bases`, `forms`).
Each zone loaded every language with an eager `import.meta.glob`. With twelve languages the entry chunk grew from
3.19 MB to 3.51 MB (gzip 953 KB to 1,053 KB), and every person downloaded all twelve.

`feat/instance-language` (not merged, owner unknown, last commit 2026-11-03) solved a different problem. It made the
language a setting of the instance, replaced the per-person choice, dropped `users.lang` and removed browser
detection. Its parts that fit here: an `instance_settings` singleton row with `ui_lang`, a public read through
`GET /api/auth/state`, a cookie-only admin `PUT`, and a **General** admin page.

The owner decided on 2026-11-05:

1. Load languages lazily: a person downloads only the language in use.
2. Keep the per-person choice (`users.lang`) and browser detection, and add an instance default that an
   administrator sets.

## Options

1. Lazy loading per zone: each zone loads its own bundle when the zone first needs the language.
2. Lazy loading in one step: `loadLanguage(lang)` loads every zone's bundle before `changeLanguage`.
3. A server endpoint that returns the merged bundle for one language.

For the default: the instance language of `feat/instance-language` (replaces the person's choice), or a default
that only fills the gap before a person chooses.

## Choice

Lazy loading, option 2:

- `uk` and `en` stay in the entry chunk. Each zone globs `./{uk,en}.json` eagerly, so the first paint and the tests
  need no await.
- The other ten are non-eager globs. Each zone exports `loadLanguage(lang)`. `web/src/i18n/load.ts` imports every
  zone and runs them all, so a zone that opens later (the board, the editor) already has its strings.
  `initI18n`, `setUiLanguage` and `reconcileLanguage` await it before `changeLanguage`.
- `web/vite.config.ts` groups all files of one language into one `lang-<code>` chunk: one download per language.
- The picker needs no bundle: `LANGUAGE_NAMES` in `web/src/i18n/languages.ts` is hand-kept, typed by
  `uiLanguageSchema`, and `languages.files.test.ts` keeps it in step with the files.

Instance default, a fallback only:

- `instance_settings` (migration 072): one row, `ui_lang` nullable, `CHECK` on the twelve codes. `NULL` means none.
- `GET /api/auth/state` carries `instanceLanguage` when set (absent otherwise). `PUT /api/admin/instance-language`
  sets or clears it: cookie session, instance administrator, off in the public demo, audited.
- The admin sets it on a new page, **General** (`/admin/general`), reached from the user menu.
- Precedence, in `chooseUiLanguage` (`web/src/i18n/languages.ts`, pure): the person's saved choice, then the
  instance default, then the first supported browser language, then English. The saved choice is the profile
  language or, before sign-in, `localStorage`.

**Assumption (the owner can change it).** The owner wrote the last step as Ukrainian. The code falls back to
English, as `main` does today: a browser with no supported language gets English, and Ukrainian is the first
language in the list but not the fallback. `FALLBACK_UI_LANGUAGE` is the one constant to change; two existing
tests (`detect.test.ts`) pin English. The precedence order itself is also an assumption of the owner's brief.

## Consequences

- A person downloads about 100 to 175 KB (38 to 47 KB gzip) for a language other than `uk` or `en`, once per
  build, and the browser cache keeps it.
- Switching language waits for the download. On failure the language does not change, nothing is saved, and the
  settings dialog shows an error. At start-up a failed download of the saved language falls back to English and
  keeps the saved choice for the next start.
- The slash menu matches names in loaded languages only (`matchText`). Typing a Spanish name in `uk` no longer
  finds the entry. This was a feature of eager loading.
- Offline, a person keeps the language they loaded online (immutable, content-hashed files in the browser cache).
  The board editor warm-up keeps the Excalidraw locale of the language in use, and English, not all twelve.
- A person with no saved choice follows the instance default, and a change by the administrator reaches them. A
  person who chose a language keeps it, whatever the default is.
- Text the server writes into content (the default table view name, an imported page's note) still follows the
  person's language and the `Accept-Language` header only. It ignores the instance default. Reading the default
  there needs a database read in seven call sites; the owner can ask for it.
- A new language is now: a code in `uiLanguageSchema`, an entry in `LANGUAGE_NAMES`, bundle files, and the
  `CHECK` lists of `users_lang_check` and `instance_settings` (a new migration).
- `feat/instance-language` stays unmerged. Merging it later conflicts with migration 072 and `AuthState`. It would
  have to drop its removal of `users.lang` to match this decision.

## Addendum 2026-11-15: Ukrainian removed

The owner removed the Ukrainian interface language. English is the default and the only bundled language.
Migration 080 moves `users.lang` and `instance_settings.ui_lang` from `uk` to `en` and narrows both `CHECK`s.
A saved choice or an instance default of a removed language resolves to its replacement
(`RETIRED_UI_LANGUAGES` in `web/src/i18n/languages.ts`), not to the next step of the order above: it was a
choice, and the owner chose English for it. A browser language of a removed language is only unsupported.
Page content in Ukrainian is not affected.
