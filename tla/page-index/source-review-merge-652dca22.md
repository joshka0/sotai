# Source review: Entra sync and starter base at `652dca22`

Reviewed source: `652dca22` (`main`, release `sotai:release-652dca22`).
Previous sync: `6b410ecf`.
Command: `git diff 6b410ecf 652dca22` over the covered files of the verify skill.
Changed covered files: `server/authorization/store.ts`, `server/shutdown.ts`,
`server/storage.ts`. The commits are `938e135d` (starter base view lists only
`.md` pages), `4c463eb6`, `11793738` and `5a990a8c` (Entra Graph sync).

## Verdict

The model still matches. No step, constant, lock or ordering changed.

## Changes

- `server/storage.ts`: `createPage` takes the starter `.base` text from
  `starterBaseText(parentPath)` (`server/bases/starterBase.ts`). The text gains
  the filter `file.ext == "md"`. The seed goes through the same `seeds.push`
  and the same create path as before. The index sees a different seed text,
  not a different write order.
- `server/shutdown.ts`: `BackgroundWork` gains `stopEntraSync`. Shutdown calls
  it after `stopSweeper()`, next to `stopTransferCleanup`. It stops a timer
  that writes no page content and no index column.
- `server/authorization/store.ts`: the id kind `group-retired`,
  `retireBinding`, and `allocate` counting retired group ids. These change
  group id bindings in `authorization_ids` only. No page, index column or
  index lock is involved.

The A4 concern (a page title written outside the index writer, `955a41ae`) was
reviewed at `6b410ecf` in `source-review-merge-6b410ecf.md` and does not
change here.
