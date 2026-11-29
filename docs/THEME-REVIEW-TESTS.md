# Theme review test call changes

The coordinator directed removal of unused actor arguments from the
Postgres write paths. These test calls remove only the unused argument.
Every assertion method and expected result remains unchanged. The full
edit receipt is `artifacts/theme-review/dead-actor-edits.json`.

| File | Line before edit | Call | Removed argument |
|---|---:|---|---|
| `server/appLinks.test.ts` | 203 | `renamePageSlug` | `AUTHOR` |
| `server/content/blobVersions.test.ts` | 48 | `renamePageSlug` | `{name:'Editor',email:'editor@example.com'}` |
| `server/contentReviewFollowups.test.ts` | 38 | `renamePageSlug` | `author` |
| `server/contentWriter.test.ts` | 270 | `renamePageSlug` | `{ name: 'Sotai', email: 'sotai@localhost' }` |
| `server/freeNameRename.test.ts` | 61 | `renamePageSlug` | `AUTHOR` |
| `server/freeNameRename.test.ts` | 74 | `renamePageSlug` | `AUTHOR` |
| `server/freeNameRename.test.ts` | 77 | `renamePageSlug` | `AUTHOR` |
| `server/freeNameRename.test.ts` | 83 | `renamePageSlug` | `AUTHOR` |
| `server/freeNameRename.test.ts` | 92 | `renamePageSlug` | `AUTHOR` |
| `server/indexV2.test.ts` | 152 | `renamePageSlug` | `AUTHOR` |
| `server/movePageLinks.test.ts` | 148 | `renamePageSlug` | `AUTHOR` |
| `server/nativeContent.test.ts` | 179 | `renamePageSlug` | `{ name: 'Sotai', email: 'sotai@localhost' }` |
| `server/slugRename.test.ts` | 39 | `renamePageSlug` | `AUTHOR` |
| `server/slugRename.test.ts` | 61 | `renamePageSlug` | `AUTHOR` |
| `server/slugRename.test.ts` | 85 | `renamePageSlug` | `AUTHOR` |
| `server/slugRename.test.ts` | 105 | `renamePageSlug` | `AUTHOR` |
| `server/slugRename.test.ts` | 129 | `renamePageSlug` | `AUTHOR` |
| `server/slugRename.test.ts` | 169 | `renamePageSlug` | `AUTHOR` |
| `server/slugRename.test.ts` | 198 | `renamePageSlug` | `AUTHOR` |
| `server/slugRename.test.ts` | 210 | `renamePageSlug` | `AUTHOR` |
| `server/slugRename.test.ts` | 220 | `renamePageSlug` | `AUTHOR` |
| `server/slugRename.test.ts` | 232 | `renamePageSlug` | `AUTHOR` |
| `server/slugRename.test.ts` | 245 | `renamePageSlug` | `AUTHOR` |
| `server/slugRename.test.ts` | 258 | `renamePageSlug` | `AUTHOR` |
