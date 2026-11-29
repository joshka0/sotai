# Content layers 2 and 3: review fix 1

Base: `9b9627d`. Fixes: `5254123`; final comment sweep: `15b243b`.
Final binding: `b87f7a6`, synced to `15b243b`.
The cross-family review is committed unchanged as `6f7ab19`.
Its SHA-256 is `9fefb2032cc9c544af729cbf1299c3601d75eb825f5a7ed5a76bd9b79eee1431`.
The review found no blocking product bug. It failed R3 on two test deletions.

## Five requested fixes

1. The eight retained content cases are restored as `server/nativeContent.test.ts`.
   The body from the first import to the end matches `1539fd4:server/gitNativeRetained.test.ts`
   byte-for-byte. All 37 assertions remain. The name now describes the behavior;
   the obsolete Git header is removed.
2. The unreadable-space admin-list case in `server/routes.test.ts` is restored
   byte-for-byte, including its privacy assertion.
3. The assistant system prompt no longer names canvas pages or the removed
   `convert_canvas_to_board` tool.
4. Dead scan types, old path constants, the unused canvas-image builder branch,
   and the unused disk header reader are removed. Comments that describe Git,
   mirror, disk-scan or canvas behavior are removed from the reviewed modules.
   The polling helper is named `waitForCommittedContent`; its delay and deadline
   are unchanged. `readDeclaredTypes` remains: unlike the review's description,
   it still reads Folio settings and is covered by retained tests. Only its
   obsolete Obsidian imports, declarations and comments are removed.
5. The contradictory "Pending for the implementer" section is removed from
   `PROTOCOL.md`. The retained protocol rules and model properties are unchanged.

## Test integrity and moved code

The original report classified retained tests as Git tests and listed four
invented content-safety titles. That was wrong. `LAYER23-TEST-CHANGES.md` now
comes from the actual Git diff and parsed source. It lists complete assertion
calls, literal title changes, deleted helpers and moved files. It does not
substitute for an independent assertion-strength verdict.

The disk-header helper's retained security checks now call `serveHeaders` and
exercise the current `sendBytes` response path. The 15 cases pass before and
after the unused helper is removed. The old `sendFile` header-overwrite
example and missing-path/directory null results test the removed helper only;
the inventory lists their exact removed assertions.

The commit hook refused the growing table test file after the helper rename.
The split groups tests by concurrency, persistence, API, parity and
sockets, with shared fixture functions in one sibling module. Each of the 37
test bodies is byte-identical to the pre-split source. Every new file is below
3,500 tokens. No timeout, skip, matcher or test body is weakened.

The syntax-tree comparison confirms that comment-only changes leave executable
code unchanged. Functional changes remove unused code or change the stale
binary-kind error text. No modeled transaction, lock, retry, commit or room
publication order changes.

## Verification

- Restored content and privacy cases: 14 PASS, exit 0.
- Safe serving checks before helper removal: 15 PASS, exit 0.
- Focused content, table, board, property and safe-serving checks: 97 PASS, exit 0.
- Type check: PASS with `tsrs`, exit 0.
- Full suite before the required test split: 5,220 PASS, two existing skips, exit 0.
- Split table suite: all 37 cases PASS across six files; `tsrs` PASS.
- Full suite on the split layout: 444 files and 5,220 tests PASS, two existing skips, exit 0.
- Subsequent changes remove only comments in eight production files; parsed executable trees match exactly.
- Final-source `tsrs`: PASS, exit 0.
- Bound model check: seven instances PASS; 19 mutants caught; in sync with `15b243b`, exit 0.
- N3: PASS, exit 0; receipt `e2e/content-layer23/artifacts/results-1792869660360-34115.json`.
- R2 and R4: PASS, exit 0, on `b87f7a6` with no uncommitted product diff.
  Receipt: `e2e/content-layer23/artifacts/results-1792869698255-40237.json`.
  R2 reports 5,220 PASS, zero failures, two existing skips and no runtime errors.
  R4 repeats the successful model and source-binding check.

Commands:

```sh
npm run typecheck
npm test -- --maxWorkers 2
bash tla/page-write-order/check.sh
npm run gate:content-layer23 -- --only N3
npm run gate:content-layer23 -- --regressions --only R2,R4
```

The direct full-suite commands use the owned PostgreSQL and Redis test stack.
The gate supplies and removes its own stack. Final runtime receipts:
`e2e/content-layer23/artifacts/suite-40237.json` and
`e2e/content-store/artifacts/layer23-suite-runtime-40237.json`.
The runtime receipt contains `reason: passed` and an empty `errors` array.

Logs, original test source, generation scripts and comparison hashes are in
`/tmp/folio-content-layer23-fix1-15b243b/`. The split comparison records all 37
test bodies and each moved fixture declaration. The restored native test body
and admin privacy case have separate equality checks.

## Cleanup and limits

The owned unit containers, their volumes, and `data/` are removed. Both gates
removed their own stacks. No owned gate, server or build process remains.
`data/` and `web/dist` are absent; all reserved gate ports are free. The two
stopped OIDC containers from 2026-10-23 remain untouched.

No gate source is edited, no hook is bypassed and no push is made. Existing
gate artifacts remain uncommitted. The provided worktree and local
`feat/content-store` branch remain for coordinator verification.
These results do not claim a new independent R3 verdict.
