# OCR layer 1 review

Reviewer: Claude Sonnet 5.5 (cross-family review of a GPT implementation).
Target: `feat/ocr` at `274a3d8`, diff `b52f7cf..274a3d8` without `e2e/ocr`.
Method: read-only (`git show`, `git diff`, `git grep`). No gate, test or
container ran. Line numbers refer to files at `274a3d8`.

Verdict: no authorization bypass and no stale or deleted-page publication
found. 8 open findings (4 medium, 4 low), plus the TLA+ gaps listed below.

## Findings

### F1 (medium): OCR text now enters public HTML meta tags

`server/shareMeta.ts:150` and `server/publicSiteMeta.ts:186` build
`og:description` and `description` from `entry.body`. `rowToEntry` maps
`body` from `pages_index.plain_text`, and this change fills `plain_text`
for PDFs. Before, a PDF had no body, so the description was empty.

Scenario: you share a scanned contract PDF by link, or publish it in a
public site. A crawler or a chat link unfurler fetches the page HTML and
gets the first words of the OCR text in the meta description. The `unlisted`
and `noindex` front matter (`pageSeoFields`, `publicSiteMeta.ts:88`) applies
only to docs, so a PDF cannot opt out. The token holder could already open
the PDF, so this is not a role bypass. It is a new, undocumented disclosure
channel that the ADR does not list.

Fix: return an empty excerpt for `kind !== 'doc'` in both places, or decide
and document that OCR excerpts are public.

### F2 (medium): one unreadable asset starves every OCR job

`server/ocr/worker.ts:14-19`, `server/ocr/store.ts:33-36`. Each tick runs
`recoverOcrJobs` (sets every `running` row back to `pending`), then
`claimOcrJob` takes the oldest pending row. If `getAsset` returns nothing or
throws, the tick throws, the row stays `running`, and the next tick resets and
reclaims the same oldest row.

Scenario: the S3 object of one PDF is missing (a bucket restore, a lifecycle
rule). That row is always oldest. No later PDF is ever processed. The log
shows one warning per second.

Fix: count attempts, or mark the row `failed` for a missing asset, or order
claims by `updated_at`.

### F3 (medium): transient errors become permanent `failed` and leak paths

`server/ocr/extract.ts:30` (`writeFile`) and `worker.ts:21-22`. The worker
stores any `Error.message` as the permanent result. A `failed` row is never
claimed again: the claim takes only `pending`, and nothing resets `failed`.

Scenario 1: `/tmp` is full during one job. `writeFile` throws
`ENOSPC: no space left on device, open '/tmp/sotai-ocr-AbC123/source.pdf'`.
The page shows `failed` with that text, over MCP `sotai_read_page` (`ocrError`), to
every reader. After disk space returns, the PDF stays `failed` until someone
replaces it.

Scenario 2: the 80 s deadline fires on a busy host. The same permanent result.

Fix: store only the fixed messages from `run` and the checks. Map every other
exception to a retryable state, or retry `failed` rows with a limit.

### F4 (medium): no memory, disk or CPU cap on untrusted-input children

`server/ocr/extract.ts:18-22,53-54`. The only limits are 80 s total, the page
cap, a 2 MB stdout buffer and one OpenMP thread. `pdfinfo`, `pdftoppm` and
`tesseract` run with no address-space, file-size or core-time limit.

Scenario: a PDF with a FlateDecode stream that expands to many GB, or an
oversized image object, makes `pdftoppm` allocate memory for up to 80 s. In a
container with a memory limit the kernel OOM killer may pick the Node process
(it holds the cache and the pool) and restart the single replica. Every
upload of this file repeats it.

Also at line 22: `env: { ...process.env }` hands `DATABASE_URL`, S3 keys and
session secrets to the three parsers of untrusted files. Pass a minimal
environment (`PATH`, `OMP_THREAD_LIMIT`, `TESSDATA_PREFIX` if set).

No shell is used (`execFile`), the argument paths are fixed names in a
`mkdtemp` directory, and the first argument of each command is an absolute
path, so command injection and option injection did not occur in my reading.

Fix: wrap children in `prlimit --as=... --fsize=... --cpu=...` (util-linux in
the image) or set a cgroup limit for the OCR work.

### F5 (low): the page cap and the deadline disagree

`extract.ts:8,18,49`. The deadline is 80 s for the whole job, not per page.
Rendering at 3000 px plus Tesseract takes seconds per page, so a PDF far below
`OCR_MAX_PAGES=50` can hit the deadline and become `failed` (see F3). The
`.env.example` text hides this. This follows CONTRACT.md (90 s per job), so it
is a documentation gap: say the real page capacity, or scale the deadline with
the page count.

### F6 (low): the worker scans the whole table every second

`worker.ts:14,28`, `store.ts:24-36`. `recoverOcrJobs` runs `enqueueMissing()`
over all PDFs and an `UPDATE` on every tick, forever, even when idle. This is
one full join of `page_content` and `pages_index` per second per process.
Scenario: 200,000 pages makes a constant load on Postgres. Fix: run the sweep
at startup and on a long interval (for example 60 s). Do the cheap claim query
each second.

### F7 (low): temp directories leak after SIGKILL or OOM

`extract.ts:17,59-61`. `finally` removes the directory only when Node itself
survives. Process death (the gate's SIGKILL case, or F4) leaves
`/tmp/sotai-ocr-*` with a copy of the PDF at mode 0600 and a PNG of up to a
page. Nothing removes them at startup. Fix: remove stale `sotai-ocr-*` directories
in `startOcrWorker`.

### F8 (low): MCP `sotai_read_page` returns unbounded OCR text

`server/mcp/pageReads.ts:97`. `ocrText` is the whole text of up to 50 pages.
A noisy scan can produce hundreds of KB, and the result also carries
attacker-controlled text (prompt injection) without the `CONTENT_IS_DATA_NOTE`
framing the tool description gives for docs. `plain_text` is also uncapped
(only the tsvector is capped). Fix: cap the returned text with an explicit
truncation flag, and add the content-is-data note for `kind: pdf`.

## TLA+ model (item 3): a simplified story, not the code paths

`tla/pdf-ocr/Ocr.tla` is a sound abstraction of the publish fence (the two
mutants fail as expected), but it omits these code transitions:

- The `failed` outcome. `Publish` has no failure branch, so F3 and its
  `refreshBinaryIndex` call with empty text are not modeled.
- Job status. `pending`, `running`, `done`, `failed` do not exist. `Claim`
  needs `blob \notin done` and live. The real `claimOcrJob` checks only
  `status='pending'` and the join to a live current blob. The model cannot
  show F2 (a row that is never claimed, or claimed forever).
- `recoverOcrJobs`. `Restart` clears the worker only. The real recovery also
  resets `running` rows and inserts missing rows, and it runs between jobs
  (overlap during a rolling deploy is not modeled).
- A job in flight across Delete and Restore. `Restore` sets
  `worker' = Empty`, which erases the in-flight job instead of letting it
  finish for the old page identity. The code relies on `page_id` keying and
  `deleteContentRow` for that case. The model assumes it.
- `kind` as its own fence. The model folds "kind is pdf" into the value
  `"office"` of `blob`. The code checks `pages_index.kind` separately.
- Other `pages_index` writers (`copyPage`, `restoreContentRow`, the
  sidecar and move paths). Only one `Reindex` action stands for all of them.

The sync binding in `check.sh` (diff from the sync commit over listed files)
is a good guard. It does not list `server/ocr/worker.ts`'s caller
`server/index.ts` or `server/filePages.ts` (the version-restore path to
`replaceBinaryContent`).

## What I checked

1. Authorization. REST search and MCP search go through `visiblePagesSql`
   in `search.ts` (`runSearch`), so a hidden PDF's text never matches or
   snippets. `sotai_read_page` calls `checkPageRole(..., 'viewer')` before
   `readOcr`. `readOcr` has no other caller than that, the index writers and
   `upsertPagesIndexRow`. The public reader gets the same search rules as
   for docs. Markdown export and the space zip give a link or bytes only, not
   OCR text. Only share and public HTML meta use `entry.body` for PDFs (F1).
2. Publication. `finishOcrJob` locks `page_content` for update, then checks
   `deleted`, the blob hash and `kind='pdf'`, and writes the row and the index
   in one transaction. `replaceBinaryContent` locks the same row, so replace
   and finish serialize. A to B to A while a job runs publishes correct text
   (same page and same bytes). A trash restore uses a fresh page id and a
   fresh OCR row; the old row cascades away. Version restore reaches
   `replaceBinaryContent` through `filePages.ts:67`. Retry is idempotent (same
   key, same update). A Postgres outage leaves the row `running`, and the next
   tick resets it. Restart sweep: `recoverOcrJobs` covers pending, running and
   missing rows. Residual problems: F2, F3, F6.
3. TLA+ model: see the section above.
4. Untrusted input: see F4, F5 and F7. `pdfinfo` parsing: exact LF records,
   exactly one `Pages` and one `Encrypted` line, adjacent. A metadata title
   cannot override either field. `pdftoppm` and `tesseract` get fixed file
   names. `\0` is stripped from the text before storage.
5. Other writers. I read every `UPDATE` and `INSERT` on `pages_index` in
   `server/`. The doc, table and form writers are kind-specific
   (`derivedWrites.ts:61,135,194`, `storage.ts:1161,1538,1640`).
   `reindexTextPageFromRow` routes pdf and office to `refreshBinaryIndex`.
   `moveContent.ts:23` and the property writers do not touch `plain_text` or
   `tsv`. `restoreContentRow` sets a title-only `tsv` and then refreshes after
   its transaction. The restored page has a fresh id and no OCR row, so
   nothing is dropped. I found no writer that drops OCR text of a current
   blob.
6. Tests. `git diff --name-status` shows no deleted or modified test file.
   Only `server/ocr/metadata.test.ts` and `server/filePageDownload.test.ts`
   are new. No config or timeout changed in `package.json`. The download
   route moved to `server/filePageDownload.ts`, and its filename now comes
   from `basename(relPath)` instead of `${title}.${ext}`. That is a
   behavior change in an unrelated route, and only the `download=1` case has
   a new test (the report states this).

## Claims in `docs/OCR-REPORT.md`

- "Upload, replace and version restore enqueue after commit": confirmed.
- "No existing test file changed": confirmed by name-status.
- "Child processes ... bounded output": true for stdout only (F4).
- "Two existing tests were skipped" and the pass counts: not verified. I ran
  no tests.
- The report does not mention F1 (new meta-tag disclosure).
