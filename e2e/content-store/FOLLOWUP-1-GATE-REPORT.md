> Archive: follow-up 1 used the earlier contract. Commit `36de03f` later removed I1 and I2.

# Content gate follow-up 1

The gate now follows the coordinator amendment at `c420d36`. Only focused
harness checks ran on the merged tree. This report does not judge the
unfinished layer 1 implementation.

## Commits and scope

- `6e36190`: merge `feat/content-store` at `c420d36` into `feat/content-gates`.
- `73b1fbd`: align the gate with the amendment and split the invocations.
- `08de451`: report each frozen item once when the amendment repeats its id.

Product files, migrations, model files and the amended failure list are
unchanged from `c420d36`. The gate author edited only `e2e/content-store/`
in this follow-up. Nothing was pushed. No delegation or package install ran.
The model remained `gpt-6.1-sol`, effort `high`.

## Amendment changes

| Contract | Gate change |
|---|---|
| Schema and B4 | `schema` names `deleted` and `page_content.ydoc`. No gate SQL reads `ydoc_state`. B4 observes body, rev and snapshot in one content row. It validates the snapshot and the committed item from that observation. |
| History | V5 and V6 require numeric `rev` and `createdAt`; version GET requires the whole `body`. History has a nonempty positive control. The numeric restore route is unchanged. |
| B1 | Documents compare public body and metadata with the parsed source. Other text kinds compare their public serialized source, including the base source route. The whole canonical source and mirror still compare byte for byte. The old representation park is removed. |
| B2 | Mirror repair is measured after the next content commit. Only doc and canvas have relink cases. A separate legacy canvas space supplies a canonical file card and a rename target without changing the I1 inputs. |
| W1 | Tables insert a row, then use MCP `folio_table_update`. Boards use the real SVG scene PUT. Two Yjs clients keep typing while those writes and property edits run for 20 seconds. Table cell edits preserve all tail prose; document and board replacements reset the retained-item set after clients observe them. Board item checks decode live scene text, so one text item is not counted again through its id or SVG encoding. |
| W5 | Tables and boards capture an earlier structured version, race a restore with a pending edit, close all clients, restart the server and reopen. The snapshot, canonical source and public read must retain each live item once. Document W5 keeps PUT, MCP and version restore. |
| W6 | A base writer retries once after 409 with a fresh etag. Both successful writes must still increase rev by two and leave one submitted whole body. |
| Trash restore | D3, V1, S4 and F2 follow the fresh page id. The helper checks body and Yjs snapshot transfer, the cleared deletion flag and removal of the old content row. V1 counts one added version across old and new identities. S4 checks the new node's transaction. |
| I1 | The archived producer keeps native metadata: Markdown frontmatter, SVG comments, YAML and canvas JSON. Each kind has a separate result. |
| I2 | The case remains PARKED for the operator's route and disposable remote. |
| I3 | The process-absence check is removed. A real commit from the private legacy repository supplies the SHA. The archived server must first read that version successfully. The target then checks both GET and restore with the valid SHA, plus invalid-SHA negatives, removed Git routes and the new-space `.git` check. |
| R3 | The gate checks existing E2E test and fixture sources outside `e2e/content-store/`. It does not judge product-test assertion strength. The coordinator's reviewer owns that review. |
| R4 | The old gate-name exception is removed. The verifier must return 0. The implementer owns the production-only guard and sync binding at the end of part C. No model or guard file was edited here. |
| Budget | The default invocation selects 88 content scenarios. `--regressions` selects 10 R scenarios. Each keeps the fixed 20-minute cap. Mixed item filters are rejected. The catalogue still covers all 36 items. |
| Startup and F1 | Startup still waits for a successful HTTP response before import or mirror checks. The initial-start allowance is unchanged. F1 now explicitly fails if the owned server process exits during the 300-second outage. |

The runner stores the exact observer source for later focused runs, beside
its hashes and result JSON. The amendment has 47 table rows that match an
item id, but only 36 distinct items. The report now deduplicates those ids;
case registration and assertions are unchanged by that formatting fix.

## Focused validation

[The follow-up ledger](followup-1-report.md) gives exact commands and links all raw
receipts. No full content or regression invocation ran. No assertion was
weakened to make the unfinished implementation pass.

- `npm run typecheck` returned 0. It ran `tsrs`.
- `node_modules/.bin/tsrs -p e2e/content-store/tsconfig.json --noEmit`
  returned 0 after the final code change. No `tsc` ran.
- `git diff --check` passed. The code commits' secret scans found no findings.
- The catalogue has 98 scenarios: 88 content and 10 regression, for 36 ids.
- The listed focused selections had zero harness errors and no budget result.
  Their latest observations cover 25 distinct scenarios: six PASS,
  16 PREREQUISITE-RED and three RED. The other 73 scenarios did not run.
- The base control observed 200 and 409, then one retry returned 200.
  Missing content rows blocked the later revision and body assertions.
- Table and board schedules accepted their structured writes for 20 seconds.
  Their canonical snapshot assertions remained prerequisite-blocked.
- The legacy fixture proved the valid SHA through the archived server before
  starting the target. Its import and route observations are retained as
  harness output, without an implementation verdict.
- The final `--regressions --only R3` check returned 0 and wrote one R3
  summary row. It did not start the content fixture or any container.

The first table W5 check reported an absent earlier version as RED. That
is now PREREQUISITE-RED when the version list is empty. The first receipt
remains, and the focused repeat records the corrected classification.
The restore and reopen assertions still run when the positive control exists.

## Remaining decisions and proof limits

**I2 is the only remaining parked contract decision.** The operator must
name the one-time Git import route and an allowed disposable remote.
The gate has one explicit PARKED case for it.

R4 still depends on the implementer's part C binding. That is pending work,
not an unanswered gate contract. R4 was not rerun in this follow-up.
The coordinator's reviewer must judge assertion strength in the product diff.
The narrowed R3 check does not replace that review.

A missing content row or earlier version blocks later assertions. The
focused checks do not prove history payloads, trash identity transfer,
transaction boundaries, timers, the 300-second outage or the 20-page crash
schedule on the merged implementation. Canvas registration blocked its
import and relink assertions. Full execution time for either invocation is
unverified; the fixed cap remains enforced. No built-container or browser
validation ran for this tests-only change.

[The archived baseline report](BASELINE-GATE-REPORT.md) and
[baseline ledger](baseline-report.md) preserve the earlier `03865f1`
self-check. W2 and S1 did not meet that brief's named-failure requirement.
This follow-up does not recast those results or force a failure.
Archived fixture source outside the paths needed for the producer remains
unread. The producer is a scratch archive, not another worktree.

## Cleanup

All focused runs close their private server, Postgres, Redis, volume and data
paths. No package was installed. The temporary dependency link reused the
implementation checkout after the lockfiles compared equal. Its target is
preserved. Final cleanup receipts are in `artifacts/followup-cleanup.json`.
Required reports, observer snapshots and run evidence remain in this checkout.
The unmerged branch `feat/content-gates` is retained. Nothing was pushed.
