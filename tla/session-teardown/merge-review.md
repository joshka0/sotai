# Session teardown binding after the main merge

Topic: `effect-folio-foldkit-frontend`

Reviewed product: `30f0b8ac182c1cfdb39e9c34845811971af91546`.
Previous binding: `8392cc75c3997ff635d422235e7a8c74d1e11dfd`.
Main merge: `2c760ccd2ca0d64f72465dfafbf26ca77a08e7d3`.
Later product fixes: `874b402` (imports) and `30f0b8a` (attachments).

## Result

The source comparison found 31 drifted product or contract paths. Each path
is reviewed below. No merged change was found to violate a modeled property.
This is a source review, not runtime acceptance. The full TLC gate and source
comparison have separate receipts under `receipts/main-merge/`.

The five models, all bounds and fairness assumptions, 27 invariants, four
temporal properties, ten witnesses, and 42 mutants remain unchanged.
The import and upload callers map to existing owned-work and guarded-callback
actions. This review does not extend those actions into a model of file
contents, insertion positions, ingest destinations, or server commits.

All 39 prior source anchors were compared with the target commit. Only
`GENERATION_CAPTURE_SITE` moved, from `web/src/app/api.ts:198` to line 159.
The other 38 anchor lines and their owner files are unchanged. Six new sites
record the added callers. There are 45 bound sites and no TODO site.
`merge-binding-changes.json` records the exact old and new positions.

## Every drifted path

Paths in this table are relative to the repository root. An unchanged
obligation means that the diff does not change that part of the model.

| Path | Change and source result | Model binding or obligation |
|---|---|---|
| `docs/foldkit/stage3a2-failures.md` | Adds S3A2-141 through S3A2-143 for import and upload retirement and unauthorized delivery. Their client guards are traced below. | Owned work, guarded callbacks, current session signals. No claim of complete case coverage. |
| `package.json` | Adds the content-ingest and content-ingest-mcp gate commands. No runtime dependency change. | No modeled transition changes. |
| `shared/contracts.ts` | Reexports content-ingest types, including the upload response, and import report types. | Payload contract moves; no session owner change. The two dependency files are now covered. |
| `web/src/app/api-importJobs.ts` | Adds the import destinations read through the existing `request` function. | Request keeps the original stamp and current-result checks. |
| `web/src/app/api-transport.ts` | Extracts one fetch attempt, retry helpers, and unknown-write outcome classification. It passes the caller signal through. | New `REQUEST_TRANSPORT_SITE`; cancellation does not establish server rollback. |
| `web/src/app/api.ts` | Moves helpers into the transport module; retries GET only; classifies lost write responses; includes page ID in uploads. Origin capture and response/body guards stay in `request`. | Moved `GENERATION_CAPTURE_SITE`; original delayed callback and 401 guards remain. |
| `web/src/app/errorText.ts` | Renders an unknown-write message. | No new callback owner or publication path. |
| `web/src/app/fk/api/trash.ts` | Removes the per-call no-retry option because writes no longer retry centrally. | Existing root command and result guards remain. |
| `web/src/app/i18n/ingest/en.json` | Adds import and report labels. | No state or session namespace change. |
| `web/src/app/i18n/ingest/uk.json` | Adds the corresponding import and report labels. | No state or session namespace change. |
| `web/src/app/i18n/register.ts` | Registers ingest and request bundles; keeps the session bundle. | Failure and recovery labels remain registered. |
| `web/src/app/i18n/request/en.json` | Adds the unknown-write label. | No modeled transition changes. |
| `web/src/app/i18n/request/uk.json` | Adds the corresponding unknown-write label. | No modeled transition changes. |
| `web/src/app/import/MarkdownImportDialog.tsx` | Captures the original session and dialog controller; wraps fetch and body read with `withSessionWork`; checks after each wait. | New `MARKDOWN_IMPORT_WORK_SITE`; work join, late navigation/error, and current 401 rules. |
| `web/src/app/onboarding/importReport/model.ts` | Decodes reason codes for failed and skipped report entries. | No generation, request, or owner change. Decoder correctness remains outside the model. |
| `web/src/app/onboarding/importReport/view.ts` | Renders warnings and reason codes and adds report test selectors. | Existing scene lifetime and command boundary remain. |
| `web/src/app/page-meta/PageChrome.tsx` | Passes page ID to the existing cover upload request. | Payload-only diff; existing request and provider ownership remain. The preexisting mutation chain is not newly proved. |
| `web/src/app/sidebar/Sidebar.tsx` | Adds local dialog state and mounts the import dialog in the private subtree. Closing it sets local state. | Existing island withdrawal and disposal own the dialog. |
| `web/src/app/trash/page/command.ts` | Treats `WriteOutcomeUnknownError` as an unknown empty-trash outcome. | Existing result generation checks remain; a lost response is not a confirmed deletion. |
| `web/src/editor/CodeMirrorHost.tsx` | Captures the query client in the default uploader and wraps each upload in `withSessionWork`; destroys the editor on cleanup. | New `EDITOR_UPLOAD_WORK_SITE`; the originating client owns every default file and rich-paste upload. |
| `web/src/editor/ReadingAttachments.tsx` | Holds file selection in React state and hands it to the editor; clears on page change. | Selection belongs to the existing private subtree. It starts no request itself. |
| `web/src/editor/attachments.css` | Styles the pending attachment UI. | No modeled transition changes. |
| `web/src/editor/attachments.ts` | Adds per-editor pending files and request controllers; captures session/revision; guards response and completion; aborts and drops buffers on destruction. | New `ATTACHMENT_UPLOAD_ORIGIN_SITE` and `ATTACHMENT_COMPLETION_GUARD_SITE`; old completion cannot publish after retirement. |
| `web/src/editor/i18n/en.json` | Adds attachment progress and failure labels. | No modeled transition changes. |
| `web/src/editor/i18n/uk.json` | Adds the corresponding attachment labels. | No modeled transition changes. |
| `web/src/editor/index.tsx` | Adds the reading-attachment handoff and extracts viewport helpers. Keeps the live document publisher and frame cleanup. | Existing private editor and liveDocText ownership remain. |
| `web/src/editor/paths.ts` | Encodes raw indexed asset path components. | Pure path formatting; no owner or callback change. |
| `web/src/editor/uploads.ts` | Routes files through the pending-attachment controller; guards rich-paste continuation and file-picker delivery by the original revision. | New `RICH_PASTE_GUARD_SITE`; late edits, retries, and toasts cannot cross retirement. |
| `web/src/editor/viewport.ts` | Extracts viewport capture/restore functions; restore checks that its captured root is connected. | No module cache or new lifetime; scheduled frame cleanup stays in the editor. |
| `web/src/markdown/relativeLinks.ts` | Encodes raw indexed asset paths. | Existing module cache guards remain unchanged. |
| `web/src/markdown/resolvePath.ts` | Adds the pure path encoder used by link resolution. | No shared lifetime or callback change. |

`shared/contentIngest.ts` and `shared/onboarding.ts` were also read. They hold
the reexported upload and import-report contracts. Both now belong to source
coverage so later edits cannot pass through an unchanged reexport file.
Every earlier coverage root and product path remains covered. The approved
test and test-support exclusion rule is unchanged.

## Request transport

`request` captures its origin and revision before any wait at `api.ts:159`.
It derives an abort signal from that origin. It checks the origin before each
attempt, after errors, after error-body reads, and before returning a success
body. Retry delays receive the same signal. Connectivity notifications check
the captured revision. A 401 reaches `signalUnauthorized` only after the
current-session check.

`fetchOnce` at `api-transport.ts:17` receives that signal. It does not recapture
identity or retry writes. Its unknown-write exception does not acknowledge a
write, delete a pending edit, or admit a successor. The unauthorized owner,
retirement owner, and admission barrier did not change in the merge.

## Markdown import

`MarkdownImportDialog` captures the session before building its request at
line 61. The dialog effect aborts its controller on unmount. The operation at
line 76 uses `withSessionWork` with the originating query client. Its combined
signal includes that work, the dialog, and the captured session.

Checks at lines 78, 80, 82, and 84 surround fetch, unauthorized delivery, and
JSON parsing. The final check precedes state changes and navigation. The
caller in `Sidebar` only closes local dialog state; that synchronous close
does not admit another principal. The catch path checks both dialog abort
and the original stamp before it shows an error.

The unchanged `stopSessionWork` aborts the client's controller and awaits its
tracked tasks. The import body read remains inside the tracked promise.
The callback therefore either settles inside retirement or remains pending
while the existing retirement observer can expose a failure. A late catch
remains guarded even if it runs after the tracked promise settles.

## Attachments and rich paste

`CodeMirrorHost.tsx:80` passes the originating query client into each default
upload's `withSessionWork` call. This function is passed to both the pending
attachment controller and rich HTML paste. It combines the caller and work
signals. The editor effect depends on that client and destroys the old view
on cleanup.

`attachments.ts:35` captures a session and revision before fetch. It checks
abort and revision before fetch, after fetch, after current 401 delivery, and
after JSON parsing. A late unauthorized response cannot retire a replacement
session. The tracked upload includes its response body read.

The controller captures a revision when it is created. Start and retry check
that revision. `finish` at line 164 awaits the request, then checks revision,
item ownership, connected DOM, and retained file bytes before it changes the
view. Destruction aborts requests and removes those bytes. A queued `finish`
can outlive the tracked network promise; its guards still refuse old output.
It is not counted as a newly joined network operation.

`insertConvertedHtml` at `uploads.ts:125` captures one revision for the whole
image loop. Each next upload, failure toast, and post-upload edit checks that
revision and the old view's connected DOM. The file picker captures the same
origin rule, removes its input on session abort, and checks before delivering
files. Retirement therefore blocks both late output and a next upload from
the old loop. File ordering and document contents require separate checks.

## Evidence limits

The review read the 31 drifted paths, their relevant client call graph, and
the two added shared contracts. Other merged server and infrastructure paths
are outside this review. No product or test file was edited. No browser,
container, typecheck, or product test was run by this task.

The comparison proves source equality with the chosen product commit. It
does not extract the model from TypeScript or prove the source mapping. The
new import and upload sites instantiate existing model rules; the TLC state
counts do not claim to enumerate their full protocols. Previous limits for
memory-only recovery, widget-reload logout ordering, DOM visibility, and
browser storage contents still apply. No property or fairness assumption
was weakened to accept the merge.
