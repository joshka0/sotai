# Sotai rename validation on main

Date: 2026-11-14. Branch: `lfs/sotai-main`. Build: Foldkit.
GitLab main `5cb6e62b4` is merged at `fba727dc6`.
The original rename source is `3ce29816`. Source fixes end at `67656d861`.
No MR, merge to main, deployment or live migration is part of this checkpoint.

## Gate results

| Check | Exit | Result |
|---|---:|---|
| Rename suite | 0 | 13 files, 114 tests passed, including real PostgreSQL migration, notification, reader, appearance and old-client cases. |
| New-main prompt and print targets | 0 | 2 files, 63 tests passed. |
| Official `npm run typecheck` | 2 | Web imports need licensed HeroUI Pro components. |
| Node/state-machine/sharing `tsrs` projects | 0 | Passed separately. Final node check passed after the caller fixes. |
| Full `test:gate -- --heroui-missing --maxWorkers 2` | 1 | 837 files; 8,188 passed, 54 failed and 290 skipped tests. The gate matched 49 baseline entries and classified 119 HeroUI environment entries. Four new failures are described below. |
| Focused baseline after caller fixes | 0 | 5 files; 78 passed and one known baseline failure. No new failures. |
| `gate:share-node` with real PR6 commit pairs | 0 | 18 files; 101 passed and 2 existing TODO cases. |
| Independent Python codemod checks | 0 | 7 checks passed. |
| Codemod rerun and grouped audit | 0 | Zero changes on rerun; zero unexplained hits. |
| ADR history comparison | 0 | Seven dated ADR bodies are unchanged; their notes name the replacement tools. |

The full gate ran on `78ff81b36`. Three new failures were existing MCP
caller fixtures that still called unprefixed search/fetch. The codemod
now recognizes MCP-client/shared-fixture contexts outside the registration
modules. Commit `67656d861` updates four caller suites without changing
assertions or runtime code. The focused baseline rerun verifies those
callers and the existing MCP initialization checks.

The fourth new failure is `web/src/app/routes/TablePageView.test.tsx`.
Vitest's JSON report keeps only a generic hoisted-mock error. The full
stderr identifies its cause as the missing HeroUI Pro native-select
component. This remains a gate failure. The gate and baseline were not
weakened. No complete green full baseline is claimed after the caller fixes.

The old instructions exceeded 2,048 characters after adding tool prefixes.
The shared wording from the React lane uses 1,910 characters with the same
tool-name set. The existing initialize test passes.

Machine-readable counts and sharing case results are in
[sotai-rename-orb.receipt.json](sotai-rename-orb.receipt.json).

## Commands and scope

Service gates ran serially with isolated task containers. Their measured
start loads were 5.75 (rename), 9.98 (full), 11.22 (caller rerun) and 7.70
(sharing). The task's containers were removed after the sharing gate.
No test used a live database. The runtime was Node 24.22.2.

```sh
# Set DATABASE_URL and REDIS_URL to disposable local test services.
node_modules/.bin/vitest run server/sotai*.test.ts \
  shared/legacyMarkers.pure.test.ts shared/sotaiExtendedMarkers.pure.test.ts \
  web/src/app/legacyStorage*.test.ts web/src/app/offline/legacyNames.test.ts --maxWorkers 1
npm run test:gate -- --heroui-missing --maxWorkers 2
npm run test:gate -- --maxWorkers 1 server/search.test.ts \
  server/tables/workbook.access.test.ts server/tables/workbook.reads.test.ts \
  server/agentHiddenMcp.test.ts server/mcp.test.ts
PR6_REACT_BASE='f96e05398^' PR6_REACT=f96e05398 \
PR6_MAIN_BASE='e6ae410e8^' PR6_MAIN=e6ae410e8 SHARE_NODE_BUILD=main npm run gate:share-node
python3 scripts/test-rename-sotai.py
python3 scripts/sotai_codemod_test.py
python3 scripts/rename-sotai.py --audit-details
```

PR6 compared nonempty, identical 391-line server diffs from the two AF21
fix commits. It did not use the empty default comparison. The three shared
runtime fixes and the MCP instructions also match the React Workspace.
Independent test authors supplied the marker, migration, storage and
codemod checks in earlier sessions. No agents were launched in this run.

## Gate names and ADR text

The wire names in the share-node A39-A44 and print callers use `sotai_`.
Npm gate names, REST routes and case IDs stay unchanged. H23's optional
sharing notice remains covered by A40. Separate `e2e/integration-health`
and `e2e/audiences` suites are absent from the fetched main; no AU07 run
is claimed. The affected ADRs retain their dated text and have one
`2026-11-14 Sotai rename` tool-name note. Ordinary browser fetch/search
prose gets no such note. Historical receipts retain their original bytes;
this run has its own receipt file.

## Migration and storage

The data step also handles stored site/export CSS and PDF header/footer
HTML. The parser changes selectors, class tokens and data attribute names;
it keeps comments, strings, unrelated values, prose and code examples.
Deleted text pages stay in `page_content`; `trash_files` holds binary asset
references. Historical assistant tool names stay data. Migration 077 is
free on the fetched main. No shipped SQL migration was rewritten.

Local and session settings move at startup. A failed key write preserves
its source and does not stop later keys. IndexedDB names and ownership
checks stay intact. The ported independent fixture loads owner-stamped
bytes and refuses other-owner and unowned copies.

## Remaining Mac half

HeroUI Pro web typecheck/tests, build and real application browser checks
remain pending. No HeroUI token is configured in the Linux dev workspace. The production
Dockerfile requires its licensed BuildKit secret, so the built production
container check also remains pending. Earlier dev-box builds exited 137
under the 1 GiB limit; no new build was attempted during this Linux workspace run.
The parser has executable tests but no formal proof. No formal proof is claimed.

## Remaining-name audit

The complete grouped grep is in `sotai-rename-audit.txt.gz`. Its uncompressed
SHA-256 is `e41f50b8dfb449a32a20eb14cfb8e71b8747a062ecf08e4a14749329af5c183d`. This snapshot was
captured at `67656d861` before this report replaced the older checkpoint.
Each allowance has its domain reason in the codemod. A fresh audit includes
this report as historical evidence. The captured summary is:

```text
Codemod vocabulary: the source names are required transformation inputs.: 41 hits
Dated ADR history: preserve the decision text; append dated MCP rename notes.: 120 hits
Dated release history: only the Unreleased section changes.: 120 hits
Existing Postgres role, password and database are operational identities.: 30 hits
Forward-only SQL history: old identifiers are migration inputs, never rewritten.: 45 hits
Historical gate evidence: keep recorded commands, outputs and baselines reproducible.: 8251 hits
Historical investigation reports and deployment receipts: recorded evidence stays intact.: 738 hits
Issued PAT and OAuth token formats stay valid for external consumers.: 48 hits
Legacy migration inputs and regression fixtures: exercise old stored names.: 381 hits
Legacy table reader accepts stored pre-migration attributes.: 1 hits
Legacy-brand rejection checks must still reject the old brand.: 8 hits
Live Deployment component selector is immutable.: 12 hits
Operator retains the FOLIO_* configuration namespace.: 696 hits
Pinned formal models and proof evidence: rename needs a separate proof rebind.: 43 hits
Registered Entra delegated API scopes cannot be renamed locally.: 37 hits
Rename failure contract: old markers are the required test inputs.: 41 hits
Repository and folder rename requires the operator final confirmation.: 320 hits
Retain unsynced IndexedDB data and its current ownership boundary.: 66 hits
Space metadata format stays .folio, including legacy sidecar extensions.: 237 hits
Upstream owns the foliowiki domains.: 82 hits
Upstream owns the repository and image identifiers.: 66 hits
Unexplained: 0 hits
```
