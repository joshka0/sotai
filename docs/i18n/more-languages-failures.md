# More interface languages: how this can fail

For an independent test author. The code and the generated files exist; write
the tests from this list, not from the code. Languages: `uk` (default), `en`,
`es`, `fr`, `de`, `pt`, `it`, `zh`, `ja`, `ru`, `sv`, `et`.

## Language list and detection

1. `UI_LANGUAGES` has all twelve codes, `uk` first, `en` second, the rest in
   code order. A missing `web/src/app/i18n/<code>.json` drops that language
   without an error.
2. `uiLanguageSchema`, the files in `web/src/app/i18n/` and
   `users_lang_check` drift apart. A code in one and not the others lets a
   user save a language the UI cannot show, or the database reject one the UI
   offers.
3. `toUiLanguage('ru')` and `toUiLanguage('ru-RU')` must return `ru`, not `uk`.
   A saved `ru` in `localStorage` or in the profile must stay `ru`.
4. A browser list such as `['ru-RU', 'en-US']` picks `ru`. A list with no
   supported language (`pl`, `nl`) picks `en`.
5. Region and case: `ZH-cn`, `pt-BR`, `pt-PT`, `sv-FI` map to `zh`, `pt`,
   `pt`, `sv`. A tag `zh-TW` also becomes `zh` (Simplified): confirm that this
   is acceptable.
6. Server: `resolveTextLanguage(undefined, 'ru-RU,ru;q=0.9')` returns `ru`.
   `resolveTextLanguage('xx', 'pl')` returns `en`. A language with a missing
   `server/i18n/<code>.json` must fall back to English, never to a key name.
7. `PATCH /api/me/preferences` accepts each of the twelve codes and rejects
   `pl`.

## Database

8. Migration `071_more_languages.sql` on a database that ran 048 to 070:
   every new code can be stored, `pl` is rejected, `NULL` stays allowed.
9. The migration changes no row: row count and every `lang` value are the same
   before and after.
10. Run the migration twice (a replay): `DROP CONSTRAINT IF EXISTS` keeps it
    safe. The existing test for migration 048 replays 048 alone and expects
    `ru` rejected; that stays true only because it replays 048 on its own.

## Bundles: content

For every `en.json` under `web/src` and `server`, and every new language:

11. The file exists, is valid JSON, and has the same keys as English apart from
    plural forms.
12. No value is empty or only spaces.
13. Each string has the same `{{placeholders}}` (as a multiset) and the same
    HTML tags and `<angle-bracket words>` as English. Check the awkward ones:
    `{{count}}` in plural forms, `<your token>`, `<name>`, `$t(...)`.
14. Plural families: each family has exactly the categories of
    `new Intl.PluralRules(code).resolvedOptions().pluralCategories`, no more
    and no less (`ja`, `zh`: `other`; `de`, `sv`, `et`: `one`, `other`;
    `es`, `fr`, `it`, `pt`: `one`, `many`, `other`; `ru`: `one`, `few`, `many`,
    `other`). No English-only family is left as `_one` and `_other` in `ru`.
15. In a language where `one` also covers 21 (`ru`), the `one` form keeps
    `{{count}}`. In a language where `one` means exactly 1, it may drop it.
16. The list at `ingest.markdown.limits` keeps the same length and order.
17. `_language` in `web/src/app/i18n/<code>.json` is the language's own name
    (`Español`, `Français`, `Deutsch`, `Português`, `Italiano`, `中文`,
    `日本語`, `Русский`, `Svenska`, `Eesti`). It is not in any other bundle.
18. A string identical to English is allowed (a warning): "OK", a URL, a
    product name. A whole screen identical to English is not: count them per
    language and look at the outliers.
19. Markdown, URLs, product names and keyboard key names in a string are
    unchanged. The script does not check URLs or Markdown: compare them.
20. The existing `uk.json` and `en.json` are byte-identical to `main`.

## Bundles: loading

21. `await loadLanguage(code)` (`web/src/i18n/load.ts`) and `i18next.changeLanguage(code)`
    for each code, then `t()` on a key of every zone (`app`, `editor`, `diagrams`, `markdown`, `tables`, `bases`, `forms`,
    `emoji`) returns that language's text, not English and not the key.
22. The deep-merge zones (`removal`, `ingest`, `runtime`, `request`, `chat`,
    `spaceHome`, `pageKinds`, `taskBoard`, `switcher`, `inviteAccept`,
    `signIn`, `brand`, `comments`, `tasks`, `properties`) each add their keys
    in the new language, and do not erase the top-level bundle's keys.
23. A language with only some zones translated falls back to English per key,
    not per screen. Remove one `<code>.json` from one zone and check this.
24. First-load size: see items 43 to 45. The entry chunk holds `uk` and `en`
    only; ten more languages must not grow it.

## Formatting and other code that knew two languages

25. `dateLocale(code)` returns a locale for each of the twelve codes and throws
    for `pl`. `formatDate` and `formatDateTime` give a different, plausible
    string per language for one instant (no `Invalid Date`, no English month
    names under `ja` or `zh`).
26. `mapToExcalidrawLangCode`: `ru` gives `ru-RU`, `zh` gives `zh-CN`, `pt`
    gives `pt-BR`, `et` gives `en` (Excalidraw has no Estonian). The offline
    warm-up keeps exactly the locale files that this function can return, and
    drops the others.
27. The site settings language list offers `ru`, `sv`, `et` and still accepts
    any other code through **Other**.
28. Editor and emoji data: `web/src/emoji/keywords/` and
    `web/src/editor/emoji-aliases/` have only `uk`. Under a new language the
    emoji picker and `:shortcode` search work with English names and must not
    throw.
29. The language switcher in the settings dialog lists twelve options, each
    labelled with its own name, and switching to each one changes
    `<html lang>`.
30. CJK text: a long row of text with no spaces still renders without
    overflowing its container in `zh` and `ja`. Long German words do not break
    narrow buttons.

## Search

31. Search uses the `simple` text-search configuration with `unaccent` and does
    not depend on the interface language. Pages whose text is in the new
    languages are found by their words: check `ru`, `sv` (`å`, `ä`, `ö`
    fold to `a`, `a`, `o`), `de` (`ü`), `et` (`õ`).
32. Known limit, not a defect of this change: `zh` and `ja` text has no spaces,
    so the `simple` parser indexes a run of characters as one word. A search
    for one word inside a sentence finds nothing. Record the real behaviour.

## The script `scripts/translate-i18n.ts`

33. A rerun with no missing key makes no request and changes no file.
34. A new English key is the only thing sent on the next run; the other
    languages' values stay byte-identical.
35. A reply that is not JSON, lacks an id, or has a wrong plural shape makes
    that string fail, is retried once, is then reported and is not written.
36. A string that fails the checks twice is absent from the file; the file is
    still valid JSON and the script exits with the failure listed.
37. A stale key (removed from English) is dropped from the target on the next
    run.
38. Missing `OPENROUTER_API_KEY` stops the script before any request, with a
    message that says how to set the key. `--dry-run` needs no key and makes no
    request.
39. The spend limit stops the run with a message; files already written stay.
40. `--lang xx` and an unknown flag stop with a message that lists the valid
    values.
41. Check `scripts/i18nChecks.pure.ts` alone, with no I/O: `unitsOf`,
    `missingUnits`, `checkTranslation`, `checkBundleText`, `buildBundle`,
    `parseReply`, `batchUnits`. Edge cases: two keys that give the same id
    (`a.b` and nested `a` > `b`), a key such as `x_one` with no `x_other`, a
    reply wrapped in a code fence, an empty `translations`, a batch with a
    single unit larger than the limit.

## Git

42. The new language files over 20,000 bytes are marked `linguist-generated`
    in `.gitattributes`; the pre-commit size check passes without
    `--no-verify`. A hand edit of one of these files is overwritten only for
    keys that are missing, never for keys that exist.

## Lazy loading (`web/src/i18n/load.ts`)

For the language files, `uk` and `en` are bundled. The other ten load on
demand, one `lang-<code>` chunk each (`web/vite.config.ts`).

43. Production build: the entry chunk has no static or dynamic import of a
    `lang-<code>` chunk for a language other than `uk` and `en`, and its size is
    within a few KB of `gitlab/main`. Measured 2026-11-05: `main` 3,189,603 B,
    twelve languages in the entry 3,506,767 B, lazy 3,199,418 B.
44. Before `loadLanguage('ru')`, `i18next.hasResourceBundle('ru', ns)` is false
    for `app`, `editor`, `diagrams`, `markdown`, `tables`, `bases`, `forms`.
    After it, it is true for all seven, the deep-merge sub-bundles of `app`
    (`brand`, `removal`, `ingest`, `runtime`, `request`, `chat`, `spaceHome`,
    `taskBoard`, `pageKinds`, `switcher`, `general`, `signIn`, `inviteAccept`,
    `comments`, `tasks`, `properties`) have their keys, the editor's
    `pasteProps` keys are there, and `t()` gives Russian text.
45. `loadLanguage('uk')` and `loadLanguage('en')` resolve with no dynamic import
    and no request. A zone that globs `./*.json` eagerly instead of
    `./{uk,en}.json` puts a language in the entry chunk without any error:
    count the language chunks in the build.
46. Two calls of `loadLanguage('ru')` at once make one download. A download that
    fails (a chunk answers 404, or the connection drops) rejects, is not
    remembered, and a later call downloads again and succeeds.
47. One zone chunk fails while the others load. The language does not switch:
    `i18next.language` stays, `setUiLanguage` rejects, `localStorage` is not
    written, `PATCH /api/me/preferences` is not sent, and the settings dialog
    shows **The language did not load** (`settings.language.loadFailed`).
48. Race: `setUiLanguage('ru')`, then `setUiLanguage('ja')`, where the `ru`
    download ends last. The app ends in `ja`.
49. `initI18n()` with `ru` in `localStorage`: when its promise resolves,
    `i18next.language` is `ru` and the first render has no English text. With
    the download failing: the app starts in English, `console.error` names the
    language, `localStorage` still holds `ru`, `<html lang>` is `en`, and
    the next start tries again.
50. `reconcileLanguageFromProfile('ja')` on a device that stored `uk`: it
    downloads, switches, then writes `localStorage`. When the download fails,
    `localStorage` is unchanged and `AuthProvider` logs the error.
51. A zone opened after the switch (the board editor, a table, a form, the
    editor itself) shows the chosen language on its first render, because
    `loadLanguage` imports every zone, not only the zones already on screen.
52. Known limit: the slash menu matches names in every language that is loaded
    (`matchText` in `web/src/editor/block-commands.ts`). A person on `uk` no
    longer finds `/expand` by typing its Spanish name. Check that loaded
    languages still match and that unloaded ones do not throw.
53. `LANGUAGE_NAMES` (`web/src/i18n/languages.ts`) has an entry for each code in
    `uiLanguageSchema` (a type error otherwise) and equals the `_language` key
    of each `web/src/app/i18n/<code>.json` (`languages.files.test.ts`). A new
    bundle file for a code outside the schema fails the same test.
54. Offline: with `ru` chosen and loaded while online, reload with the network
    off. The `lang-ru` chunk comes from the browser cache (the files are
    immutable) and the UI is Russian. With the cache cleared and the network
    off, the app starts in English without a crash. Switching to a language
    that was never loaded fails with the toast and keeps the current language.
55. `boardEditorFiles(manifest, 'ru')` keeps the `ru-RU` and `en` Excalidraw
    locale files and drops the others. With `'et'` it keeps `en` only. Its
    result has no `lang-<code>` chunk. `OfflineRuntime` warms the board editor
    again once per language change while online, and a failed warm-up is
    retried at the next `online`.
56. `web/vite.config.ts` groups a file into `lang-<code>` when its path has an
    `/i18n/` folder and a two-letter name other than `uk` and `en`. A zone
    whose folder is not named `i18n` is not grouped: it still loads lazily but
    as one chunk per zone. List `lang-*` chunks in the manifest after a build.
57. `<html lang>` follows the language only after its bundle loaded, and
    `languageChanged` fires once per switch.

## Instance default language (ADR 0033)

An administrator sets a default for people who have not chosen a language.
Precedence: saved choice, instance default, browser language, English.

58. Migration `072_instance_language.sql` after 071: `instance_settings` has one
    row (`id` 1) with `ui_lang` NULL. A second row (`id` 2) is rejected. Each of
    the twelve codes and NULL are accepted. `pl` is rejected. The `CHECK` list,
    `users_lang_check` and `uiLanguageSchema` hold the same twelve codes.
59. `GET /api/auth/state` with no session: no `instanceLanguage` key while the
    value is NULL, `"instanceLanguage":"ru"` after it is set. The invitation
    routes' state (`authStateFor`) carries it the same way.
60. `PUT /api/admin/instance-language`, body `{ "lang": ... }`:
    - Instance administrator on a cookie session: 200 `{ lang }`; the state
      shows it; `{ "lang": null }` clears it and the key leaves the state.
    - `pl`, `{}`, a missing body and an extra key: 400.
    - Space administrator and ordinary user: 403. A read or write PAT: 403 and
      no change. No session: 401.
    - Public demo mode: refused for everyone, no change.
    - An audit row `instance.language` with the language in `meta`.
    - A database without the row answers 500 with "run the database
      migrations", never a default.
61. `server/adminPatGuard.test.ts` lists admin routes by hand and has no case for
    this route: add one.
62. Known limit: text the server writes into content (`resolveTextLanguage`)
    ignores the instance default. A person with no language and no matching
    `Accept-Language` gets English table names under a German default.
63. `chooseUiLanguage` (`web/src/i18n/languages.ts`), as a table: saved beats
    instance beats browser beats English; an unsupported saved value (`xx`) is
    skipped, not an error; `ru-RU` and `ZH-cn` normalise in every slot; an empty
    browser list gives English.
64. `initI18n` with nothing saved and the server answering `de`, browser `ru`:
    starts in `de`. With `ru` in `localStorage`: no request to
    `/api/auth/state` at start. With the server down, 500, or slower than three
    seconds: a `console.warn`, then the browser language; the first paint waits
    three seconds at most.
65. `reconcileLanguage` matrix (profile, stored, instance default):
    - Profile equals stored: nothing. Profile differs: switch, then write
      `localStorage`.
    - No profile, something stored: nothing, even when the default differs.
    - No profile, nothing stored, default `de`: switch to `de` and do not write
      `localStorage`. Default equal to the current language: no switch.
    - A download failure rejects, and `AuthProvider` logs it.
66. A person who chose `uk` keeps it after the administrator sets `de`. The same
    person on a new device, with no saved choice, gets `de` only if their
    profile has no language.
67. An administrator changes the default while a person with no choice has the
    app open: the next state read switches that person's language and writes
    nothing to `localStorage`.
68. **General** page (`/admin/general`): a non-administrator sees the no-access
    message. An administrator sees a select with **Browser language** and the
    twelve languages by their own names, set from the state. Picking a language
    sends the `PUT` and updates the state. **Browser language** sends `null`.
    A failure shows `admin.general.saveFailed` and keeps the old value. The
    select is disabled while it saves. The user menu entry shows for
    administrators only.
69. The sign-in screen under a default `de` with nothing saved renders in `de`
    (boot read), before any session exists.
70. The `general` sub-bundle has all five keys in all twelve languages:
    `auth.userMenu.general`, `admin.general.title`, `admin.general.language`,
    `admin.general.languageNone`, `admin.general.saveFailed`, plus
    `settings.language.loadFailed`.
71. `AuthState` moved to `shared/authState.ts`: it is still importable from
    `shared/contracts`, and `shared/contracts.ts` is smaller than before.
72. The English fallback is an assumption (ADR 0033). When the owner picks
    Ukrainian, `FALLBACK_UI_LANGUAGE` changes and `detect.test.ts` follows.

