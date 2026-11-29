# Content ingest failure list

Status: proposed acceptance contract. Date: 2026-10-27.
Source revision: `9bba5bb`. Topic: `effect-folio-content-ingest`.

An independent author turns these cases into checks before product implementation.
This file contains no tests. It does not claim any behavior passes.
Use the [design](content-ingest.md) and the operator's accepted choices as ground truth.
Keep the ids stable. Record changes to expected results when a decision changes.
Where no bound is approved, report a decision block rather than inventing a passing threshold.

## Authority and disclosure

| Id | Failure to exercise | Required result |
|---|---|---|
| A01 | Upload without credentials, with an expired session, or as a disabled user. | Refuse before metadata publication. No new reachable asset. |
| A02 | A space viewer calls REST, MCP or Markdown import. | Refuse. Hiding a UI button is insufficient. |
| A03 | An instance admin without private-space membership uploads there. | Refuse through the current kernel. |
| A04 | A space editor supplies an unreadable restricted page. | Return the missing-page result. Publish nothing for that request. |
| A05 | A page viewer with space editor rights supplies that page. | Refuse the page-context upload. |
| A06 | Page id and space name identify different spaces. | Refuse before publication. |
| A07 | A request names a deleted page, stale destination, folder-as-page or local offline id. | Refuse; never attach to a guessed substitute. |
| A08 | PAT or OAuth has read scope, a viewer ceiling, or a revoked owning agent. | Refuse every write adapter. Preserve Token identity in kernel decisions. |
| A09 | A token owner's rights narrow while bytes transfer. | Recheck at publication; no late write based on the first check. |
| A10 | OAuth token has the wrong audience or is sent to REST upload. | Refuse. No wider OAuth acceptance is introduced. |
| A11 | Session cookie calls `/mcp`, or bearer auth tries to use a cookie's stronger rights. | MCP rejects cookie-only auth; identity precedence remains unchanged. |
| A12 | Cross-origin cookie write, forged page field or duplicate multipart authority field. | Refuse through origin, CSRF and body validation. |
| A13 | Share reader, anonymous public visitor or public assistant calls upload. | No upload and no new write capability. |
| A14 | Ask-mode assistant calls `upload_asset` directly. | Server refuses even if a client exposes the tool. |
| A15 | Import targets `.agent`, templates, internal settings or a path that normalizes into them. | Refuse or skip as specified; no instruction or policy installation. |
| A16 | Source front matter supplies ownership, grants, visibility or an existing/deleted id. | No authority or identity adoption. Report the rejected metadata. |
| A17 | Restrict a parent page while its child remains editable. | Apply the child's actual kernel policy; do not invent inherited restrictions. |
| A18 | Guess job ids as an unrelated user or anonymous caller. | No job data, counts or existence disclosure. |
| A19 | Instance admin reads an allowed report but lacks page access. | Report access grants no page access. New report fields follow D6. |
| A20 | Equal bytes already exist in another private space. | Return only this upload's allowed result; reveal no prior user, path or page. |
| A21 | Restrict/delete a page or remove the uploader after a capability upload. | Known `/a` URL remains readable under D1; never claim revocation. |
| A22 | Read a logical `/files` path through public/share routes without a permitted referring page. | Preserve existing route policy; do not confuse that policy with hash URL privacy. |
| A23 | Error messages, traces, audit or report serialization receive tokens, base64 or absolute paths. | Exclude those values. Use safe reasons and ids. |
| A24 | Page content or an imported filename contains agent instructions. | Treat content as data. Never run it or change the assistant policy. |

## Upload bytes, serving and storage

| Id | Failure to exercise | Required result |
|---|---|---|
| U01 | File at limit minus one, exactly the limit and one byte over. | Accept the first two; reject the excess before complete buffering/publication. |
| U02 | Missing or false Content-Length; chunked excess; truncated multipart stream. | Enforce observed bytes. Never publish a partial file. |
| U03 | Missing file, extra files, repeated fields, unknown fields or oversized text field. | Reject the malformed request without partial publication. |
| U04 | Empty file, invalid claimed MIME or absent MIME. | Empty download is valid; safe serving ignores the claim. |
| U05 | HTML or script bytes use a PNG extension and image MIME. | No active inline HTML. Apply existing safeServe policy. |
| U06 | SVG contains scripts, external references, event handlers or a long XML prolog. | Existing sandbox policy and `nosniff` remain effective. No script runs on the app origin. |
| U07 | SVG has a misleading extension, or a binary/HTML polyglot passes a signature check. | Serving remains constrained by the current classifier and security headers. |
| U08 | PDF, Office, text, archive or executable is dropped into a document. | Insert a link, retain bytes, and do not create a file page or run the file. |
| U09 | HEIC or another image type cannot render in the test browser. | Download still round-trips; no false successful-preview claim. |
| U10 | Filename contains traversal, CR/LF, quotes, Unicode, brackets, parentheses or Markdown syntax. | Safe basename, headers, URL and Markdown. No path or text injection. |
| U11 | Name becomes empty or exceeds the approved byte bound after normalization. | Use the stated empty-name result; reject overlong input consistently. |
| U12 | Hash is supplied by the client or a malformed hash reaches a read route. | Compute upload hash from bytes; reject malformed reads. |
| U13 | Two equal-hash uploads run together, including local publication. | One immutable object; consistent metadata; no temporary-file residue. |
| U14 | Equal bytes arrive with different names, MIME claims or insertion hints. | Shared stored policy stays safe; response describes actual serving behavior. |
| U15 | Tree-mode filenames collide, including concurrent calls. | Allocate distinct logical paths atomically. Never replace another space file. |
| U16 | Local disk fills, S3 refuses a write, storage times out or a checksum/readback differs. | Safe error, no success receipt for missing/wrong bytes, bounded work. |
| U17 | Blob write succeeds, then metadata transaction rolls back or process dies. | New hash is unreachable without metadata. Retain bytes; do not delete a shared object. |
| U18 | Metadata references an unavailable blob. | Read fails safely; report failure instead of empty successful bytes. |
| U19 | Response is lost after commit and client retries. | Equal bytes remain safe. Do not claim tree-mode logical allocation is idempotent. |
| U20 | Page insertion fails, is undone, or is deleted after upload. | Retain the object under ADR 0007. No implicit garbage collection. |
| U21 | Old version, cover or another page references a supposedly unused hash. | Never delete its bytes as upload cleanup. |
| U22 | Direct S3 read or app asset response uses active-content metadata. | Keep private object-store access and existing download/sandbox headers. |
| U23 | Same bytes round-trip through local and S3 backends. | Exact byte identity, hash and safe serving policy. No parallel attachment store. |
| U24 | Demo upload exceeds its lower configured limit. | Lower limit wins in every reachable adapter. |
| U25 | Repeated bounded uploads exhaust retained storage. | Honest storage-full behavior; no claim that per-job caps provide a durable quota. |
| U26 | Quota is later enabled and duplicate hashes race reservations. | Apply the approved charging rule atomically; no double charge or over-allocation. |

## Editor and Yjs

| Id | Failure to exercise | Required result |
|---|---|---|
| E01 | Drop a file on Reading text, an image, padding or a nested widget. | Prevent browser navigation and use D2's edit action. |
| E02 | Viewer drops or pastes a file on the page surface. | No navigation, upload or document mutation; accessible reason. |
| E03 | File paste occurs with focus in Reading, search, comment or a dialog. | Scope page handling to the page; preserve other inputs. |
| E04 | Browser exposes no file clipboard item in Reading. | No false upload; file picker remains available. |
| E05 | Drop on Live edit or Source, including between blocks and near the protected H1. | Use the existing pipeline and a valid insertion point; preserve the title. |
| E06 | Internal text drag, page link drag, sidebar tree move or file-page replacement. | Preserve the intended existing handler. |
| E07 | Clipboard holds image File, HTML and text representations together. | Insert each intended image once. |
| E08 | Clipboard contains spreadsheet cells, rich HTML, plain Markdown or non-image files with text. | Preserve paste precedence and data formatting; do not replace text with an attachment. |
| E09 | Two local uploads share a filename or two peers upload the same filename. | Each completion belongs to its operation; no marker replacement by text match. |
| E10 | Uploads finish out of order. | Preserve chosen input order and separate progress/cancel controls. |
| E11 | Local or remote typing moves the insertion location while transfer runs. | Relative positions track it; unrelated text stays intact. |
| E12 | Local/remote deletion removes a pending range, including a zero-width point's defined cancellation case. | Cancel insertion. A late success cannot recreate deleted content. |
| E13 | MCP full replacement, restore or page deletion arrives during transfer. | Invalidate the old pending insertion; no resurrected text. |
| E14 | User navigates, changes space, changes mode or receives a new offline page id. | Preserve valid same-document work; never insert into another page or stale id. |
| E15 | Role, session or token becomes invalid after upload but before text flush. | Refuse unauthorized text. Do not show the reference as confirmed saved. |
| E16 | Cancel races a committed response. | No unwanted insertion; retained unused asset follows ADR 0007. |
| E17 | Request fails with 401, 403, 413, 429, timeout or storage error. | Safe local retry/removal state; no broken shared placeholder. |
| E18 | Browser is offline before upload or disconnects mid-transfer. | Clear connection state; no hidden file queue or base64 in IndexedDB. |
| E19 | Successful upload is followed by an offline Markdown flush. | File success and text acknowledgement remain distinct. |
| E20 | Undo/redo follows completed insertion and unrelated edits. | Correct text undo grouping; no blob deletion or duplicate reference. |
| E21 | Binding callback or progress widget throws. | Existing Yjs binding remains active; typed text is not lost. |
| E22 | Peer opens during transfer, reconnects, or reloads after completion. | No transient file bytes/markers in shared state; final reference appears once. |
| E23 | Pending files remain on cancel, unmount, session end or reload. | Release memory, object URLs and listeners; require reselection where promised. |
| E24 | Keyboard or screen-reader user attaches and cancels files. | Reachable actions, named file states and bounded live announcements. |
| E25 | Paste chooser or slash image picker supplies rich-paste data URL images. | Reuse shared byte validation and existing rich-paste conversion. |

## MCP transport and linking

| Id | Failure to exercise | Required result |
|---|---|---|
| M01 | Inspect tool schema, title, annotations and output schema. | Match `upload_asset` contract; tool is counted as a write. |
| M02 | Call with 524,287, 524,288 and 524,289 decoded bytes. | Exact decoded boundary; all accepted requests fit the 1 MiB JSON body cap. |
| M03 | Encoded length is legal but decoded bytes exceed the cap. | Reject before publication. |
| M04 | Base64 contains invalid alphabet, whitespace, wrong padding, data URL prefix or trailing junk. | Reject strict canonical validation; never silently decode a prefix. |
| M05 | Use arrays, nulls, objects, missing fields, huge names or unknown authority fields. | Schema/body refusal with no upload. |
| M06 | Pass a local path, `file:` URI or remote URL instead of bytes. | No filesystem read or network fetch. |
| M07 | Call over PAT and OAuth with the same page authority. | Both reach the same validator and asset store; no REST OAuth workaround. |
| M08 | Send oversized JSON, malformed JSON or a valid failed tool call. | Distinguish transport/protocol errors from `isError` tool results. |
| M09 | Tool fails after decoding or storage. | No base64, token or raw exception in result, telemetry or logs. |
| M10 | Upload succeeds but no text tool is called. | Page text and revision remain unchanged; retention is explicit. |
| M11 | Agent uploads then reads/updates a page with the returned Markdown target. | Exact byte readback and one intended page reference; sotai_read_page preserves the syntax. |
| M12 | Another person types between agent read and `sotai_update_page`. | Preserve documented full-replacement semantics; no conflict-free-append claim. |
| M13 | Client repeats a stateless tool call after response loss. | Same content remains immutable; no cross-request session assumption. |
| M14 | OAuth-only client sends a file above 512 KiB. | Explicit limit; no advertised large-file path that does not exist. |
| M15 | Demo or built-in assistant tool registry omits the new write tool. | Independent registry checks catch the omission before release. |

## Input paths, archives and conversion

| Id | Failure to exercise | Required result |
|---|---|---|
| I01 | Folder and zip contain the same source tree. | Same accepted manifest, page mapping and file hashes. |
| I02 | Browser lacks folder picker support or strips directory paths. | Zip stays available; never guess a hierarchy from basenames. |
| I03 | Absolute, drive, UNC, NUL, `..`, mixed-separator or percent-encoded traversal path. | Reject before extraction, normalization or publication can hide the input. |
| I04 | Symlink/hardlink archive entry or source escape through a link. | Reject; no read outside the selected input. |
| I05 | Duplicate zip names, Unicode normalization collision, case collision or `.markdown` to `.md` collision. | Reject whole manifest before page writes. |
| I06 | File/directory conflict, excessive path bytes, name bytes or directory depth. | Deterministic preflight refusal. |
| I07 | Zip metadata understates expansion or transfer size. | Actual counters enforce entry, aggregate and ratio limits. |
| I08 | Zip bomb, many empty entries, nested archive or extreme compression stream. | Bound bytes, entries, time and memory; nested archive is never recursively expanded. |
| I09 | Encrypted, split, corrupt, truncated or unsupported-compression zip. | Safe failed preflight and scratch cleanup; no partial tree. |
| I10 | Parser sanitizes entry names before the caller can inspect originals. | Reject unsafe originals; library normalization is not the containment proof. |
| I11 | Folder multipart repeats indexes, omits bytes, changes manifest sizes or exceeds part/field limits. | Reject inconsistent input before page admission. |
| I12 | Another import runs, transfer stalls or conversion exceeds its deadline. | Explicit bounded refusal/interruption; one active worker; no queue blockage during parsing. |
| I13 | `.agent`, templates, hidden configuration, `.git` or platform metadata appear in input. | Skip and report; never publish as ordinary attachments. |
| I14 | Specialized table/form/base/canvas/board files appear. | Skip with an unsupported-file reason, not accidental structure creation. |
| I15 | Unreferenced binary files appear beside notes. | Skip and count; no bulk public publication. |
| I16 | UTF-8 BOM, CRLF, CR, invalid UTF-8 or binary data in `.md`. | Accept supported text with normalization; fail invalid text explicitly. |
| I17 | No H1, foreign title, duplicate titles or H1 after front matter. | Deterministic title precedence; distinct paths stay distinct. |
| I18 | Empty folder, README/index pair or `plan.md` plus `plan/child.md`. | Match ADR 0002; no implicit index-page promotion or folder-policy invention. |
| I19 | Existing space home or chosen import-root name is occupied. | Fresh collision-free root; no overwrite, including races. |
| I20 | YAML has malformed delimiters, custom tags, alias bombs, deep structures or oversized scalars. | Safe bounded parsing; fail that page without executing values. |
| I21 | Foreign YAML keys, duplicate YAML keys or invalid reserved Sotai metadata. | Preserve safe foreign data; reject ambiguity and report reserved-key loss. |
| I22 | Front matter id conflicts with another page or a tombstone. | Allocate fresh identity; no restored/deleted id reuse. |
| I23 | Relative link uses spaces, Unicode, escaped delimiters, query or fragment. | Parse and map once; preserve supported label/fragment semantics; report unsupported parts. |
| I24 | Relative target exists only outside the chosen root. | No external read; visible unresolved-target warning. |
| I25 | Inline/reference/HTML image paths name the same file. | Upload once per source path; rewrite every supported reference correctly. |
| I26 | Code fence, inline code or prose looks like a Markdown link. | Preserve literal text; no regex-wide replacement. |
| I27 | Wikilink has alias, heading, block id, shortest-path match or duplicate basename. | Resolve unique targets deterministically; report ambiguity without wrong binding. |
| I28 | Missing link name matches an unrelated existing destination page. | Do not bind it by accident; retain visible original target as code. |
| I29 | Document embed or non-image attachment embed appears. | Preserve supported document embeds; use a download link for non-images. |
| I30 | HTML carries script/events, local `srcset`, CSS URLs or unsupported media constructs. | Existing sanitizer stays active; report unsupported local references. |
| I31 | External HTTP/HTTPS URL, active scheme, local file URI or data URL appears. | Never fetch external content; reject active/local schemes; bound image data decoding. |
| I32 | Local front-matter cover or attachment target is missing, oversize or fails storage. | Fail its dependent page before commit; continue unrelated pages. |
| I33 | Two source paths carry equal bytes or equal basenames with different bytes. | Hash dedup for equal bytes; correct source-relative mapping for distinct files. |
| I34 | A zip is attached to a page rather than selected as import input. | Retain it as a download; no automatic expansion. |
| I35 | Source note links to PDF/Office attachments. | Store links without creating file pages or claiming OCR/search text. |
| I36 | Long Markdown or many properties exceed search/index limits. | Existing bounded index behavior; no unbounded import-specific vector. |

## Transactions, partial jobs and restarts

| Id | Failure to exercise | Required result |
|---|---|---|
| J01 | Preflight fails after receiving input bytes. | No import root or page; safe report/error and scratch cleanup. |
| J02 | One page conversion or attachment fails. | Accurate failure; unrelated components continue. No false imported count. |
| J03 | Parent page fails, a forward target fails, or page links form a cycle. | Skip failed-parent descendants; resolve cycles normally; report unresolved references without losing committed pages. |
| J04 | Database fails between page write, snapshot, kernel event, index, version and report entry. | All commit together or all roll back. |
| J05 | Server dies before/after page commit or final status update. | Restart preserves committed page/report pairs and marks unfinished jobs interrupted. |
| J06 | Job poll, browser reconnect or retry repeats a start request. | Actor-bound start retry returns the same job; no second worker. |
| J07 | Start response is lost before the browser learns the job id. | Retry key recovers the admitted job without a duplicate root. |
| J08 | Manual import starts again after interruption. | New root; earlier partial pages remain; no silent in-place overwrite. |
| J09 | Destination moves/deletes, permissions narrow, or credentials expire mid-job. | Recheck before each publication; stop denied work with a terminal reason. |
| J10 | A token job outlives token revocation. | Never continue as the owning Person or retain reusable raw tokens. |
| J11 | User removal races job admission or publication. | Commit-before-removal or refuse-after-removal; no late personal profile writes. |
| J12 | Personal-data lock is taken before the authorization queue. | Verification detects prohibited lock order and potential deadlock. |
| J13 | Another user's write runs while removal/import work waits. | Preserve existing progress guarantees; parsing/network receive never holds the global queue. |
| J14 | Removal occurs before background progress/report rendering. | Use Former member; no stale name/email captured in job data or errors. |
| J15 | Terminal report update follows user removal. | Record safe system outcome without restoring personal metadata. |
| J16 | Report reader lacks access to an imported page or a newly added detail field. | Enforce ADR 0015 access and approved D6 disclosure; no implicit asset/page capability. |
| J17 | Report grows to the maximum input entry count or contains hostile filenames. | Bounded serialization and escaped rendering; no HTML execution or missing terminal outcome. |
| J18 | Process dies with scratch, another live process owns scratch, or a name is unknown. | Clean only proven dead owned scratch; preserve live/unknown owners. |
| J19 | Transfer disconnects before job admission, terminal failure occurs, or cancellation wins. | Remove private scratch; retain committed immutable assets as specified. |
| J20 | Job status says done while some entries failed or were skipped. | Render all outcomes and warnings; never equate done with complete success. |

## Existing guarantees and release evidence

| Id | Failure to exercise | Required result |
|---|---|---|
| R01 | Editor upload changes cover, sidebar upload or file-page replacement behavior. | Existing targeted/browser checks still pass. |
| R02 | Confluence adoption changes its target, page collision or credential behavior. | Existing import regression checks pass; attachments have explicit outcomes. |
| R03 | Implementation tries to make Markdown import depend on the Wiki.js CLI. | Markdown remains a local-file UI import; Wiki.js stays a separate CLI. |
| R04 | Attachment imports enqueue OCR or publish its text in previews. | OCR stays limited to PDF file pages and its existing disclosure rules. |
| R05 | Old binary history, restored pages or old Markdown references lose their files. | Immutable blobs and current authorized history remain readable. |
| R06 | Import and MCP linking bypass search, tree, graph, backlink or export ACLs. | Hidden pages stay hidden in every derived view. |
| R07 | Upload clears `ydoc_state`, replaces a room or forces sockets to reload. | Reject that implementation; preserve snapshots, tombstones and normal publication. |
| R08 | Development-only parsing/header behavior differs in the built Linux image. | Built-container parsing, safe headers and byte readback supply release evidence. |
| R09 | Green static checks are reported as browser/formal/deployment acceptance. | Report each evidence level and its limits separately. |
| R10 | Gate fails because its fixture, comparator or prompt is wrong. | Classify harness error before changing product behavior. |

## Evidence handoff

The independent author groups cases by adapter and invariant.
Each E2E run saves its exact command and a repeatable report, trace or screenshot set.
Use invented neutral fixtures. Never import real notes into a public test artifact.
Run concurrency cases against disposable Postgres and the real authorization queue.
Check both local and S3 asset backends without changing the live deployment.
Derive pure-decision checks independently, then compare native behavior with the proved Bend oracle.
Use TLA+ for upload publication, import retries and removal interleavings, with code-bound values.
Save receipts before removing only the test data and scratch the gate created.
The implementer reports code changes and uncovered cases; the independent author owns new acceptance tests.

## Resumable MCP transfer

These rows follow the proposed [transfer addendum](content-ingest-mcp-transfer.md).
Freeze MT1 through MT4 operator choices before turning proposed bounds into passing thresholds.
For this transfer, these rows replace the earlier small-file `M` expectations only where they conflict.
All existing rows above remain unchanged. No row below claims an implementation passes.

| Id | Failure to exercise | Required result |
|---|---|---|
| MT01 | Call any transfer tool without a bearer, with only cookies, or with a bad token plus a valid cookie. | Refuse through MCP authentication; no cookie fallback, session data or staging write. |
| MT02 | Use an expired/wrong-audience OAuth access token, a refresh token as bearer, or a revoked PAT. | Existing 401 challenge; no transfer state disclosure or publication. |
| MT03 | A viewer, a read-scoped token, or an agent with a viewer ceiling begins or continues a transfer. | Refuse through current scope and kernel authority, including chunk receipt and completion. |
| MT04 | Instance admin without private-space access, hidden restricted page, wrong space/page pair, non-document or deleted target. | Apply shared destination checks; hidden targets stay indistinguishable from absent targets. |
| MT05 | Anonymous/public actor, share token or Ask-mode caller invokes a transfer tool directly. | No upload, offset, receipt or write capability. |
| MT06 | Built-in assistant tool discovery in Ask and Edit modes includes transfer tools. | All five tools stay MCP-only; direct Ask invocation also refuses. |
| MT07 | Same owner uses another PAT, another OAuth connection, or a different credential kind with a known upload id. | `upload_not_found`; no takeover or manifest/offset/URL disclosure. |
| MT08 | Two users or OAuth connections share an OAuth client id. | Bind to the authenticated connection and user, never client id alone. |
| MT09 | OAuth access token expires, then refresh issues a valid token for the same active connection. | No operation with the expired token; the refreshed token resumes within current scope, ceiling and session expiry. |
| MT10 | Revoke an OAuth connection, then consent again with the same client/user. | The new connection cannot resume the old session. No stored bearer or Person impersonation. |
| MT11 | Narrow page access, token ceiling or write scope after begin, after the last chunk, or during completion hashing. | Recheck every operation and final admission; no late publication based on begin authority. |
| MT12 | Move a target within its space, rename the space, move the target across spaces, or change asset mode. | Preserve stable identity for same-space moves/renames; refuse cross-space or mode-changed completion. No silent retarget. |
| MT13 | Parent restriction changes but target page's own access remains editable. | Use exact page authority; no invented inheritance or widened space access. |
| MT14 | Caller loses access after completion and asks for status, completion retry or cancel. | No new disclosure of the stored capability URL or target metadata. Previously known capability URLs retain D1 behavior. |
| MT15 | Two begin calls use the same bound principal, retry key and manifest, including a lost begin response. | One session and one reservation; return its durable offset or terminal state. |
| MT16 | Repeat a begin key with a different filename, size, hash, page or space. | Conflict; no reset, overwritten manifest, second session or redirected bytes. |
| MT17 | Begin when capacity is full, then retry an already admitted begin key. | New sessions fail safely; the admitted duplicate still returns its session without new capacity. |
| MT18 | Begin with malformed hash, unsafe/overlong filename, invalid ids, weak/overlong key, unknown field or invalid size. | Reject before reservation. Apply shared filename rules and explicit integer/hash/key bounds. |
| MT19 | Upload 0 bytes, 50 MiB minus one, exactly 50 MiB, or 50 MiB plus one. | Empty session starts ready; first three sizes can complete; excess refuses before staging/publication. |
| MT20 | Send negative, fractional, unsafe-integer or misaligned offset. | `invalid_chunk`; no offset or byte change. |
| MT21 | Send an empty chunk, short non-final chunk, oversized chunk, gap, overlap or bytes beyond the declared size. | Refuse; accepted prefix stays intact. Final chunk must match the exact remainder. |
| MT22 | Send whitespace, data URL, URL-safe alphabet, bad padding, noncanonical pad bits or ignored trailing data in base64. | Reject before chunk acceptance; never silently alter the supplied bytes. |
| MT23 | Send a full 512 KiB chunk and one decoded byte over; also exceed the whole 1 MiB JSON-RPC cap. | Full canonical chunk fits bounded metadata; excess chunk refuses; transport excess returns 413 without a receipt. |
| MT24 | Repeat an accepted chunk exactly after its response is lost. | Same durable next offset; no duplicate bytes, extra charge, version or expiry extension. |
| MT25 | Repeat an accepted offset with changed bytes, or send a future offset before the preceding receipt. | `offset_conflict`; no overwrite, gap, offset change or expiry extension. |
| MT26 | Two identical chunk calls race at one offset. | One chunk row and one prefix advance; both successful receipts describe the same committed prefix. |
| MT27 | Different chunks race at one offset; another client tries parallel chunks for one session. | At most one next chunk wins. Conflicts recover through status, with no mixed bytes or unbounded out-of-order queue. |
| MT28 | Disconnect before a chunk commit, after commit, or while its response is sent. | Status reports only durable bytes. Retry preserves exactly one accepted copy. |
| MT29 | Kill/restart the application after a chunk acknowledgement, or route the next call to another process. | Same authenticated session and offset from Postgres; no sticky process or Redis dependency. |
| MT30 | Lose upload id but retain retry key; then lose both id and key. | Begin retry recovers the first session. Otherwise start a new session; no broad listing or path-based adoption. |
| MT31 | Local file changes before resume or the client uses bytes from a second file. | Client starts a new manifest; server rejects conflicting chunks or final hash. Never publish mixed content. |
| MT32 | Use SSE replay ids, JSON-RPC ids or a transport reconnection as proof that bytes committed. | Only stored chunk receipts/status decide resume; no assumed transport acknowledgement. |
| MT33 | Close a request or send protocol cancellation after a chunk or completion commit. | Durable application state survives. Explicit session cancel or expiry governs unpublished bytes. |
| MT34 | Complete with missing bytes or corrupted staged chunks; supply a false expected hash. | No new asset/file metadata. Incomplete remains resumable; verified hash mismatch fails and clears private staging. |
| MT35 | Complete an empty file or a 100-chunk 50 MiB file. | Server recomputes the exact full-file length/hash in order; byte readback matches on local and S3 backends. |
| MT36 | Two completion calls race, or completion response is lost after commit. | One session receipt and one tree path allocation; status/retry returns the exact saved asset result. |
| MT37 | Crash before blob write, after blob write before transaction commit, or after commit before response. | Retry ready state before commit; recover receipt after commit. Never report an uncommitted success or delete a shared final blob. |
| MT38 | Object-store write fails/times out, or asset metadata, logical path, chunk deletion or receipt write fails. | One atomic database rollback; ready bytes/reservation remain for retry. No partial receipt or second logical file. |
| MT39 | Cancel races completion hashing or publication; expiry races completion at its exact deadline. | One row-serialized terminal outcome. Cancel/expiry before final admission publishes nothing; committed completion returns its receipt. |
| MT40 | Two sessions publish equal hashes with different names/types, or tree-mode names collide. | Existing safe serving and immutable deduplication hold; per-session path allocation is atomic; no other uploader metadata leaks. |
| MT41 | Finalizer hashes while another request cancels/deletes chunks. | Recheck state under final admission; no publication or false integrity diagnosis from an invalidated snapshot. |
| MT42 | More than two finalizers run across two application processes, or one session gets concurrent completion calls. | Nonblocking global/per-upload permits bound assemblies; excess returns safe busy advice before file assembly. |
| MT43 | Finalizer crashes, cannot acquire its second permit, or exits with an exception. | Release/discard dedicated connections on every exit; no locked connection returns to the pool or stranded finalizing state. |
| MT44 | Slow body receipt, chunk decoding, hashing or waiting for a permit blocks another user's authorization operation. | None holds the authorization queue or user lock; final store write alone has the approved bounded admission. |
| MT45 | User removal races begin, chunk acceptance, reservation, receipt or publication. | Existing queue-before-user lock order; commit before removal or refuse afterward. Erase private staging without restoring personal fields. |
| MT46 | Cleanup, chunk, cancel, capacity admission and completion take reservation/session locks in different orders. | Independent concurrency verification catches the inversion; all operations use the documented common order. |
| MT47 | Concurrent begins exceed two sessions/100 MiB per user or 16 sessions/800 MiB globally, across tokens and replicas. | Atomic reservation refusal. Zero-byte sessions count; accepted chunks never exceed reserved bytes. |
| MT48 | Cancel, failure or completion releases capacity twice; cleanup fails after marking terminal. | Terminal state, chunk deletion and release commit together exactly once; rollback keeps capacity reserved. |
| MT49 | Read status, repeat begin/chunk, fail validation or refresh OAuth to keep a session alive. | No idle extension except a newly committed chunk; 24-hour absolute expiry never extends. |
| MT50 | Reach the idle/absolute deadline, then restart without a cleanup timer having run. | Calls enforce expiry at the boundary. Startup/minute cleanup frees only expired private state; restart does not revive it. |
| MT51 | Retry a terminal session before and after its 24-hour receipt retention. | Return the saved terminal outcome within retention; afterward no indefinite idempotency promise or receipt disclosure. |
| MT52 | Many tiny completed/cancelled sessions fill retained records while byte usage stays low. | Approved per-user/global terminal-record bounds refuse new begins; retry mappings do not grow without bound. |
| MT53 | Storage/WAL fills, Postgres restarts, or session cleanup transaction fails. | Safe error and honest reservation state; no success based on lost chunks or assumed capacity release. |
| MT54 | Staged hash is known and requested through `/a`, `/files`, MCP resources, export, reports or search. | New private chunks remain unreachable before publication. Existing equal-hash capabilities retain their prior policy. |
| MT55 | Cleanup considers an asset referenced by history, another session, cover or page to be abandoned. | Delete private chunk rows only; never collect final immutable objects or revoke completed links. |
| MT56 | Logging, tracing, errors, audit, client conversation or status captures a token/base64/private store address. | No secret or file-byte echo. Client host generates arguments outside the model; use safe bounded reasons and handles. |
| MT57 | Demo transfer attempts bypass 200 KiB argument caps, write counting or request limits. | Apply approved MT4 policy; proposed policy refuses all transfer tools. No silent limit increase or OAuth-on-REST expansion. |
| MT58 | Concurrent chunk decodes exceed the per-process limit, or clients flood oversized arguments. | Refuse excess without queued decoded buffers; enforce encoded and whole-request bounds before allocation. |
| MT59 | Upload succeeds but page update fails, a collaborator types, or the agent retries linking after a lost update response. | Upload changes no text/version. Read/reconcile page before retry; no claim of conflict-free append or automatic upload rollback. |
| MT60 | Completion result is linked with a guessed S3 URL, unsafe label, wrong insertion type or rebuilt tree path. | Use shared formatter and returned URL/policy/path; read page again and verify exact attachment bytes separately. |
| MT61 | Client can make MCP calls/file reads but cannot issue an independent HTTP PUT. | Entire 50 MiB transfer completes through the five tools using PAT and OAuth; no signed-URL dependency. |
| MT62 | Host lacks file access/hash generation or has a lower argument/context cap than Sotai. | Report the client limit honestly; no local-path fetch, invented bytes, manual model base64 workflow or unsupported-client claim. |
| MT63 | Filename, page text or chunk content contains instructions or a remote fetch URL. | Treat bytes as data; no instruction execution, server-side local-file read or remote fetch. |
| MT64 | A developer changes old failure rows or product code to satisfy the new transfer design task. | Preserve the original rows and design-only scope; independent author owns executable acceptance checks. |

Transfer evidence must include the built container, both asset backends, two application processes, token refresh and application restart.
Keep model checks, runtime receipts, client support and deployment evidence separate.
