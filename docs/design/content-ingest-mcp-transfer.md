# Resumable MCP attachment transfer

Status: proposed addendum. Date: 2026-10-27. Source revision: `1d92fce`.
Topic: `effect-folio-content-ingest`.

This proposal replaces the small-file MCP proposal in [the ingest design](content-ingest.md#mcp-upload).
The operator chose large-file transfer before MCP upload ships (D3).
The approved file limit is 50 MiB, or 52,428,800 bytes (D4).
No transfer tools, tables or behavior described here are implemented.
The [transfer failure rows](content-ingest-FAILURE-LIST.md#resumable-mcp-transfer) require independent checks before implementation.

## Evidence and protocol boundary

Checked on 2026-10-27, without installing packages:

| Evidence | Finding |
|---|---|
| [Current tools specification, 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/server/tools) | Tool calls accept JSON arguments and return structured results. Application upload handles can be ordinary arguments. |
| [Current transports overview](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports) and [Streamable HTTP binding](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http) | HTTP carries separate JSON-RPC messages. The current protocol has no connection session. Reconnection does not restore application upload state. |
| [Current resources specification](https://modelcontextprotocol.io/specification/2026-07-28/server/resources) | Resources expose server data through list/read operations. A binary `blob` is base64 in a read result. Resources define no client upload operation. |
| [Current authorization specification](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) | HTTP requests use bearer authorization. Tokens must target the protected resource. A transfer design cannot forward an MCP bearer to an arbitrary store. |
| [SDK v1 server documentation](https://ts.sdk.modelcontextprotocol.io/server) | SDK v1 supports stateless Streamable HTTP. Stateful transport resumability is a separate mechanism. |
| [Pinned SDK 1.32.1 tool declarations](https://unpkg.com/@modelcontextprotocol/sdk@1.32.1/dist/esm/server/mcp.d.ts) | `registerTool` accepts input/output schemas, annotations and a callback. Resource registration supplies read callbacks. |
| [Pinned SDK protocol declarations](https://unpkg.com/@modelcontextprotocol/sdk@1.32.1/dist/esm/types.d.ts) | Latest protocol constant is `2025-11-25`. Tool `arguments` is a record of unknown values. Binary resource contents use a string `blob`. |
| [Pinned HTTP declarations](https://unpkg.com/@modelcontextprotocol/sdk@1.32.1/dist/esm/server/webStandardStreamableHttp.d.ts) and [Node adapter](https://unpkg.com/@modelcontextprotocol/sdk@1.32.1/dist/esm/server/streamableHttp.d.ts) | SDK body reads default to 4 MiB. A supplied parsed body bypasses that read. |
| [`mcpRoutes.ts`](../../server/mcpRoutes.ts), [`demoLimits.ts`](../../server/demoLimits.ts), [`package-lock.json`](../../package-lock.json) | Sotai pins 1.32.1, supplies `request.body`, and caps `/mcp` at 1 MiB in every mode. Demo write arguments have a lower 200 KiB cap. |
| [`identity.ts`](../../server/auth/identity.ts) | PAT identity uses the PAT id. OAuth identity uses `oauth:<connectionId>`, despite older comments calling this a client id. |
| [`routesAssets.ts`](../../server/routesAssets.ts), [`assets.ts`](../../server/assets.ts) | REST receives a whole file buffer. Local/S3 storage and Postgres metadata already exist. MCP has no upload tool. |

The current specification and the pinned SDK describe different protocol revisions.
This transfer uses ordinary tools available in [the pinned protocol](https://modelcontextprotocol.io/specification/2025-11-25/server/tools).
It needs no SDK upgrade, custom transport, MCP Tasks or resource extension.
This document does not claim Sotai supports the 2026-07-28 wire protocol.
An application upload id is independent of JSON-RPC request ids and MCP transport sessions.

## Options

| Option | Resume and integrity | Client and server cost | Recommendation |
|---|---|---|---|
| Tool returns a short-lived HTTP upload URL | Needs a durable session, offset protocol and final hash check. A single PUT alone restarts the whole file. | Efficient binary transfer. Requires a client that can read the file and make extra HTTP requests. Direct S3 URLs add a second backend adapter and bearer capabilities. | Defer. This option cannot serve clients restricted to MCP tool calls. |
| Chunked MCP tool calls with a durable upload id | Stores an acknowledged byte prefix. Retries match stored chunks. Completion verifies the full hash. | Base64 adds about one third to byte volume. A 50 MiB file needs 100 chunk calls. Works through the existing endpoint with either token kind. | Recommend as the one transfer method. |
| MCP resources | Standard list/read operations return server resources. No standard resource write method accepts the client's bytes. | A URI does not grant access to a client's local filesystem. A custom write extension would need client support. | Reject for this transfer. It does not solve upload. |

The recommendation is one upload session service and five MCP tools.
The service publishes through the common asset contract; it does not create another attachment store.
Do not ship the earlier 512 KiB `upload_asset` tool as a second path.
The same session flow handles zero-byte files, small files and large files.

## Authority and binding

Every call authenticates through `/mcp`, with a PAT or an audience-bound OAuth access token.
Cookies, share links, anonymous visitors and public-site actors cannot start or access a transfer.
The built-in assistant does not receive these MCP-only tools, in either Ask or Edit mode.
Direct Ask-mode invocation must also fail.
The transfer requires `write` scope, space editor authority and editor authority on one live document page.
An instance administrator gains no private-space rights.
The kernel token actor and its ceiling remain authoritative.

A session binds immutable values at start:

- The enabled user id, credential kind, credential id and kernel agent id.
- The stable space identity and document id, not just the current slug or path.
- The normalized filename, declared byte length and expected lowercase SHA-256.
- The asset mode at start, so a later mode change cannot silently redirect publication.
- A client retry key and server expiry times.

The server mints an opaque random upload id with at least 128 bits of entropy.
The id is a handle, not a bearer capability.
Knowing it grants no access without the bound credential and current target authority.
There is no upload listing tool and no takeover by another token owned by the same user.
Another PAT, another OAuth connection, or a PAT replacing OAuth cannot resume the session.

OAuth access-token refresh within the same active connection may resume it.
The new access token must pass normal expiry, audience, revocation and scope checks.
A revoked connection followed by a new consent creates a new binding, even for the same client and user.
PAT replacement creates a new binding; the client starts a new transfer.
Never store the bearer token, refresh token, user name or email in transfer records.
Resolve current identity on each call; never reconstruct a Person from a stored user id to finish a transfer.
The current `McpActor` omits credential kind; the transfer contract must retain the resolved token binding explicitly.
Do not infer that binding from a client-supplied field.

Every operation checks current target access before returning session data.
Hidden or foreign handles return `upload_not_found`, with no offset, filename, hash or existence hint.
Scope loss and a visible target with insufficient authority return a safe permission error.
Deleted targets, a cross-space move, or an asset-mode change prevent completion.
A rename or move within the same space keeps the stable target binding.
Page restrictions follow the exact page, never an inferred parent policy.
Status cannot disclose a completed capability URL after the caller loses target access.
Cancellation needs the same binding and target authority; expiry handles sessions whose owners lose access.

## Proposed tool contract

All fields below belong in `shared/contracts.ts` before product work crosses modules.
The public names and bounds remain proposed until the operator accepts this addendum.
Each tool has an object input schema, object output schema and explicit annotations.
Reject unknown control fields, invalid integers and overlong strings.
Use canonical identifiers from existing parsers; bound ids and retry keys to 128 ASCII characters.
The retry key contains at least 128 random bits, with no file content or personal data.
The filename follows the shared 255 UTF-8-byte basename rule.

| Tool | Arguments | Success |
|---|---|---|
| `sotai_begin_asset_upload` | `space`, `pageId`, `filename`, `size`, `sha256`, `retryKey` | Session status, including `uploadId`, fixed `chunkSize`, `nextOffset`, `expiresAt` and `absoluteExpiresAt`. |
| `sotai_write_asset_upload_chunk` | `uploadId`, `offset`, `dataBase64` | Session status after the durable chunk transaction commits. No bytes in the result. |
| `sotai_get_asset_upload` | `uploadId` | Current session status; the committed asset result only when state is `complete`. |
| `sotai_complete_asset_upload` | `uploadId` | State `complete` with the shared asset result; or a safe retryable error. No page text write. |
| `sotai_cancel_asset_upload` | `uploadId` | State `cancelled`; or the saved terminal outcome if the session already ended. |

States are `receiving`, `ready`, `complete`, `cancelled`, `expired` and `failed`.
`receiving` has a committed byte prefix smaller than `size`.
`ready` has exactly `size` bytes; a zero-byte session starts ready.
`complete` has a committed success receipt. The other terminal states have a safe reason code.
There is no durable `finalizing` state that can strand a session after a crash.

Results use state-specific objects:

| State | Required result fields |
|---|---|
| `receiving` or `ready` | `uploadId`, `state`, `size`, `chunkSize`, `nextOffset`, `expiresAt`, `absoluteExpiresAt` |
| `complete` | `uploadId`, `state`, `asset` (the shared success object), `receiptExpiresAt` |
| `cancelled`, `expired` or `failed` | `uploadId`, `state`, `reason`, `receiptExpiresAt` |

Times are UTC RFC 3339 strings. `reason` is a bounded code, never an exception dump.
There is no `asset` field before committed completion.
A repeated cancel preserves any existing terminal outcome and does not extend receipt retention.

Use `structuredContent` and the same JSON object as text, as Sotai tools already do.
No response includes chunk bytes, tokens, private store locations or other uploaders' metadata.
Tool errors use `isError: true` and a safe text reason code.
Do not add structured error content without revising Sotai's shared error convention.
Useful codes include `invalid_chunk`, `offset_conflict`, `upload_incomplete`, `hash_mismatch`, `upload_expired`, `upload_busy` and `storage_unavailable`.
An incomplete upload result tells an authorized caller to call `sotai_get_asset_upload` for its durable offset.
Authentication failures remain HTTP 401 with the existing bearer challenge.
Transport body limits remain HTTP 413; rate limits remain HTTP 429 with `Retry-After`.
Unknown tools and malformed protocol messages keep normal JSON-RPC errors.

`sotai_get_asset_upload` is read-only, non-destructive, idempotent and closed-world.
Begin, write and complete are writes, non-destructive, idempotent and closed-world.
Their idempotency is bounded by the session and retry-key lifetime below.
Cancel is a destructive, idempotent, closed-world write because it removes unpublished bytes.
Add all four writes to `MCP_WRITE_TOOL_NAMES` and demo inspection.
Keep all five tools in the MCP-only set so the in-process assistant cannot bypass token binding.

## Chunk and retry rules

The fixed decoded chunk size is 524,288 bytes (512 KiB).
Every non-final chunk has that length. The final chunk has exactly the remaining length.
Offsets are nonnegative safe integers, measured in decoded bytes.
Offsets start at zero and align to chunk boundaries.
Clients send one chunk at a time for each session.

Canonical padded base64 for a full chunk has 699,052 characters.
Validate alphabet, padding, length and round-trip encoding before accepting bytes.
Reject whitespace, data URLs, URL-safe base64 and ignored trailing data.
Reject an empty chunk, gaps, overlaps, a chunk beyond `size`, and a premature short chunk.
Do not decode a file-sized string before enforcing the encoded limit.
The whole JSON-RPC message still fits the existing 1 MiB cap; large metadata can still trigger HTTP 413.

At `nextOffset`, atomically insert the immutable chunk and advance the durable prefix.
The chunk bytes and offset receipt commit in the same Postgres transaction.
For an earlier offset, acknowledge only an exact stored chunk with identical decoded bytes.
The retry does not advance the offset, consume another reservation or extend expiry.
Different bytes at an accepted offset return `offset_conflict` and leave the accepted prefix intact.
A future offset also fails without changing the prefix.

The client computes the full file's SHA-256 before begin.
Completion computes SHA-256 from the accepted bytes in offset order.
The server never trusts the declared hash as a store key without recomputing it.
Wrong length, corruption or hash mismatch produces no new asset metadata or logical file.
A hash mismatch makes the session failed; a corrected file needs a new retry key.
Hash checking proves byte integrity, not file safety or uploader authority.

Begin retries use uniqueness on the bound principal and retry key.
The same immutable arguments return the same session, including terminal state.
Changed arguments return a conflict. They never reset a session or retarget it.
Repeated completion returns the stored result, including the same logical path in tree mode.
The receipt and logical path allocation commit together, so a lost response does not create `file-2`.
This strengthens session retry behavior; separate new sessions can still allocate separate logical paths.

## Durable staging and concurrent completion

Propose private Postgres staging, with one session row and immutable `bytea` chunk rows.
Postgres already stores operational state. Transactional chunks make an acknowledged prefix survive an application restart.
They also avoid local-disk affinity and a second S3 multipart protocol.
Staging is temporary operational data; final attachments still use `assets.ts` and the existing local/S3 backend.
The cost is database writes, WAL and temporary backup retention for binary bytes.
This cost needs operator approval (MT2). Redis is not durable staging.

Proposed rows contain the binding, manifest, state, expiry, reservation, receipt and safe terminal reason.
Chunks have a unique `(upload_id, offset)` key and bounded length.
No chunk-read API, asset metadata row, `/a` URL or `/files` row exists before completion.
Even a caller who knows the final hash cannot read newly staged bytes through asset routes.
Previously published equal bytes remain subject to their existing capability policy.

Receive, decode and hash bytes outside the authorization queue.
Admit attributed staging writes through the existing authorization transaction and removal fence.
Use the lock order from [ADR 0014](../adr/0014-user-removal-write-fence.md): authorization queue, then enabled-user `FOR SHARE` lock.
After those locks, take the global reservation row, user reservation row, then session row, in that order.
Completion uses this order before the session lock listed below.
System cleanup takes the same reservation/session order; it adds no personal attribution.
Status does not update expiry or attribution.

Completion has these steps:

1. Authenticate, check the binding and current target, and obtain nonblocking finalization permits.
2. Read immutable ready chunks and compute the full length and hash outside the authorization queue.
3. Enter the authorization transaction, then take the enabled-user, reservation and session locks in the order above.
4. Check the credential, kernel actor, page, space, asset mode, state, expiry and accepted prefix again.
5. If another completion committed, return its receipt. If cancel or expiry won, publish nothing.
6. Publish through the common asset service, with the blob write before metadata and a bounded store timeout.
7. Commit asset metadata, tree path if needed, session receipt, chunk deletion and reservation release together.
8. Return success only after commit, and release the finalization permits on every exit.

The application service must accept this transaction; current `putAsset` alone does not provide this atomic receipt.
No product change is authorized by this document.
Final publication may hold the queue for a bounded object write, as the base design specifies.
Request-body receipt and hashing never hold that queue.
Do not make the finalizer wait for a permit while holding the queue or a user/session row lock.

Propose [Postgres session advisory locks](https://www.postgresql.org/docs/17/explicit-locking.html#ADVISORY-LOCKS) for finalization permits on dedicated database connections.
Acquire one per-upload permit, then one of two fixed instance-wide slots, both without waiting.
Release every acquired permit if either acquisition fails; return `upload_busy` with safe retry advice.
Release or discard the dedicated connection in `finally`; never return a locked connection to the pool.
A dead connection releases its permits. Cancel and expiry never acquire these permits.
Other requests serialize through session row state; the finalizer must recheck that state before publication.
Only then may a hash failure mark a still-ready session failed.
If cancel or expiry deleted the chunks, preserve that terminal outcome.
Use a documented advisory-key namespace that cannot overlap existing locks.
These permits bound concurrent file assembly across application replicas.

A store failure or rolled-back transaction leaves the ready chunks available for retry until expiry.
A crash before commit leaves no success receipt; a retry revalidates and repeats publication safely.
A crash after commit returns the saved result on the next status or completion call.
An object written before rollback follows [ADR 0007](../adr/0007-content-in-postgres-and-s3.md#amendment-2026-10-23).
Never delete a final hash object as rollback or session cleanup; another page may use it.
Equal-hash sessions use the shared immutable publication and safe serving policy.
Deduplication must not expose another user's page, filename or identity.

## Limits, expiry and abandonment

All bounds below except D4 are proposals (MT3).
Reservations are for temporary transfer state, not a durable attachment quota.

| Limit | Proposed value and enforcement |
|---|---|
| File bytes | 0 through 52,428,800 inclusive. Validate declared and observed length. |
| Decoded chunk | 524,288 bytes; at most 100 chunks per file. |
| Active sessions | Two per user across all credentials; 16 across the instance. Reserve atomically at begin. |
| Reserved staging bytes | 100 MiB per user; 800 MiB per instance. Reserve declared size, including unreceived bytes. |
| Finalization | At most two file assemblies across the instance, one per session. Acquire permits before reading chunks. |
| Chunk handlers | At most four active decodes per application process; reject excess without queueing request buffers. |
| Idle expiry | One hour after begin or a newly committed chunk. Reads, duplicate chunks and failed calls do not extend it. |
| Absolute expiry | 24 hours after begin, regardless of activity or token refresh. |
| Terminal receipt | Retain for 24 hours after the terminal transition; then delete the receipt and retry-key mapping. |
| Retained record admission | At most 1,000 session records per user; 10,000 across the instance, including active and terminal records. Reject new begin when full. |
| Cleanup | Check on calls, at startup, and at least once per minute. Time checks use database time. |
| Final store write | 30-second timeout; failure retains ready state until expiry. |

Zero-byte files still consume a session slot.
Duplicate begin calls consume no new capacity, including when the instance is full.
Capacity admission and release use Postgres locks and transactions, not per-process counters.
Committed chunk storage never exceeds a reservation; the finalization buffers are a separate memory cost.
Two assemblies can hold several 50 MiB buffers plus driver and decoder copies.
Container memory sizing must account for those copies; no measured throughput or memory claim is made here.
The database also needs space for WAL, indexes and retained backups beyond the 800 MiB logical byte cap.
Storage-full errors must fail safely; do not describe these bounds as a total disk cap.

At or after expiry, an unfinished session cannot receive bytes or complete.
The cleanup transaction marks it expired, deletes its chunks, and releases its reservation and session slot together.
Cancel and integrity failure use the same private-staging cleanup transaction.
If cleanup fails, capacity remains reserved; do not accept extra sessions based on assumed deletion.
Complete, cancel and expiry serialize on the row so only one terminal outcome wins.
Deletion from the live database does not erase old WAL or backups immediately.
Backup retention follows the database operator's policy.

User removal or credential revocation prevents later access and publication.
Removal must erase private staging and clear personal attribution under its existing fence.
Revoked, disabled or denied sessions also expire normally when no caller can cancel them.
No cleanup path restores a removed name, email or token.
Retained successful attachments follow approved D1 and D5: capability reads and indefinite blob retention.
Deleting transfer staging does not revoke a completed attachment URL.

The demo keeps its existing write-argument, request and rate limits.
Propose refusing transfer tools in demo mode with a clear safe reason; do not raise those limits silently (MT4).
Normal installations retain the 1 MiB `/mcp` cap and existing authentication rules.
No OAuth token is added to REST asset upload, and no new HTTP upload route is introduced.

## Client flow and page linking

1. Create or find an editable document and read its current page id and space.
2. Read the local file through the client's own file API. Compute its length and SHA-256.
3. Persist the manifest, random retry key and returned upload id in the client's private transfer state.
4. Call begin, then send chunks sequentially from the returned `nextOffset`.
5. After a broken connection, authenticate again and call status. Resume from its durable `nextOffset`.
6. If the begin response was lost, repeat begin with the same manifest and retry key.
7. When ready, call complete. If its response was lost, call status or repeat complete.
8. Read the document again, format the returned URL as Markdown, and call `sotai_update_page` with the revised text.
9. Read the page again to confirm the reference. Verify attachment bytes separately when required.

Resume uses the same file and manifest; a changed local file needs a new session.
After expiry, or after the client loses its retry key and upload id, start a new session.
The old private bytes expire. Do not add a broad session search that discloses filenames.
After receipt retention ends, a retry key may start a new session; clients must not assume indefinite idempotency.
JSON-RPC request ids, SSE replay and MCP cancellation notifications are not durable chunk acknowledgements.
Closing an HTTP connection does not cancel the application session. Explicit cancel or expiry does.

Completion returns the shared `sha256`, `size`, `filename`, `contentType`, `insertion` and `url` fields.
Tree mode also returns its stable logical `path`, allocated only once for this session.
Use the common Markdown formatter for safe labels and targets.
The returned filename and serving policy follow stored metadata; equal bytes cannot weaken safe serving.
An image uses `![label](url)`; other files use `[label](url)`.
Use the returned URL, including `/files` in tree mode; never construct an S3 address.

Transfer tools never edit page text or create a page version.
A failed page update leaves a completed, retained attachment; it does not roll back upload.
`sotai_update_page` remains a full replacement under ADR 0007; this proposal adds no append or compare-and-swap contract.
Reading before writing reduces stale edits but does not guarantee that simultaneous typing survives.
Capability links remain readable after page restriction or uploader removal under approved D1.

A client restricted to MCP can perform this entire transfer with ordinary tool calls.
The client still needs a way to read binary files, hash them and supply the arguments accurately.
The host should generate base64 outside the language model and avoid storing it in conversation history or logs.
A host that exposes no binary/file API cannot upload a local path by naming it.
Neither resources nor a signed URL fixes that missing client capability.
Host-specific argument/context caps can be lower than Sotai's cap; validate supported hosts before claiming broad client support.
Manual model generation of 100 base64 chunks is not an acceptable large-file workflow.

## Decisions for the operator

The accepted D1 through D6 choices stay in force.
The choices below are proposals, not new accepted ADR decisions.
After approval, record the transfer contract in a new ADR before implementation.

| Id | Choice, recommendation first | Consequence |
|---|---|---|
| MT1 | **Use the five chunk-session tools as the sole MCP upload method.** Or design an HTTP resumable route with MCP chunks as another adapter. | The recommendation serves MCP-only clients without another transport. It costs 100 chunk calls for 50 MiB and base64 overhead. |
| MT2 | **Stage bounded temporary chunks in Postgres.** Or design private local/S3 staging with atomic receipts and replica-safe recovery. | The recommendation avoids storage affinity and object/receipt repair. It increases database WAL and temporary backup storage. |
| MT3 | **Accept the session, expiry, capacity and receipt limits above.** Or provide replacement values before tests freeze them. | These limits bound admitted temporary work. They do not change indefinite final-blob retention or add a durable quota. |
| MT4 | **Disable transfer tools in demo mode.** Or design smaller demo chunks and an explicit demo file cap within current rate limits. | The recommendation avoids a hidden demo-limit increase. Normal PAT and OAuth transfers still support 50 MiB. |

No choice authorizes deployment, real file import, live data deletion or a push.

## Verification handoff

The appended `MT` failure rows cover this proposal; existing rows remain unchanged.
The earlier `M` rows describe the superseded small-file option and must not gate the new transfer unchanged.
For this transfer, MT rows take precedence over small-file sizes, names and retry behavior only.
Keep the existing authority, storage, serving and page-integrity cases that still apply.

An independent author derives checks from the approved contract before implementation.
Use TLA+ for receipt ordering, capacity admission, completion/cancel/expiry races and removal fences.
Bind model constants and lock order to product values and the sync commit in the verification skill.
Use Bend for pure chunk/offset decisions if those decisions warrant a proof.
This design task supplies neither proof nor acceptance tests.

Runtime evidence must use the built container, disposable Postgres and both local/S3 asset backends.
Exercise PAT and OAuth, OAuth refresh, application restart and two application processes sharing Postgres.
Read back exact bytes and hash at 0, 512 KiB and 50 MiB, with over-limit refusal.
Save the exact commands, receipts and cleanup evidence, without raw tokens or base64.
Verify a client that can make MCP calls but cannot make separate HTTP requests.
Source checks and schema checks do not establish client support, runtime acceptance or deployment readiness.

## Operator decisions, 2026-10-27

- MT1: the five chunk-session MCP tools are the only MCP upload method.
- MT2: temporary chunks are staged in Postgres.
- MT3: the limits in "Limits, expiry and abandonment" are frozen as proposed.
- MT4: transfer tools are off in demo mode.

### MT42 amendment, 2026-10-27

The operator chose to amend MT42. A lost permit connection frees its locks in Postgres at once, but the holder learns of the loss only from a client error or end event, or not at all during a silent network partition.

- Publication is exactly-once. The publishing transaction checks, under the authorization queue, that the permit connection still holds both permits. If it does not, the transaction rolls back with `upload_busy`.
- Assembly is bounded to two across replicas and one per upload while each holder's permit connection is live. Each lost permit connection may leave one more assembly for at most one detection window. Overlapping losses add up: one extra assembly for each lost connection not yet detected.
- TCP keepalive on the permit connection bounds the detection window. The code states the window as constants, and the TLA+ model binds to them.
- No lease is added.

### MT42 residual buffers, 2026-10-27

The operator chose to separate active work from residual buffers.

- Active work is work that can still read chunks, publish, or start a store write. The detection window bounds it: `TRANSFER_PERMIT_PROBE_IDLE_MS + TRANSFER_PERMIT_PROBE_INTERVAL_MS × TRANSFER_PERMIT_PROBE_COUNT`.
- A residual buffer is held only by a store write that was already in flight and is now aborted. It can no longer publish. The store timeout and the backend's settlement of the aborted write bound it; application code cannot bound that settlement. The window does not count it.
