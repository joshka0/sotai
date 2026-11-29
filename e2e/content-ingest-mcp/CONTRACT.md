# MCP transfer acceptance contract

This independent gate owns the `MT01` through `MT64` checks. It uses the
[accepted transfer design](../../docs/design/content-ingest-mcp-transfer.md),
the [frozen failure rows](../../docs/design/content-ingest-FAILURE-LIST.md#resumable-mcp-transfer),
and the authority, storage, serving and page rules in the
[base design](../../docs/design/content-ingest.md).
The earlier small-file `M` rows do not gate this transfer.

The operator accepted MT1 through MT4 on 2026-10-27. MCP uses five chunk
tools. Postgres holds temporary bytes. The limits below are fixed. Demo
mode refuses transfers. The gate adds no product routes or test flags.

## Tools and schemas

Each input is a strict JSON object. Each tool declares an object output
schema. The listed arguments are required. Extra control fields fail.

| Tool | Input fields | Success |
|---|---|---|
| `sotai_begin_asset_upload` | `space`, `pageId`, `filename`, `size`, `sha256`, `retryKey` | Session status |
| `sotai_write_asset_upload_chunk` | `uploadId`, `offset`, `dataBase64` | Durable session status |
| `sotai_get_asset_upload` | `uploadId` | Current authorized status |
| `sotai_complete_asset_upload` | `uploadId` | Committed `complete` status |
| `sotai_cancel_asset_upload` | `uploadId` | Saved terminal outcome |

`space` and `pageId` use the existing canonical identifier parsers. IDs
and retry keys have at most 128 ASCII characters. A retry key contains
at least 128 random bits. The gate generates 192 random bits outside any
model. A weak or overlong key fails. Entropy cannot be measured from one
accepted key.

`filename` follows the shared safe basename rule and has at most 255
UTF-8 bytes after normalization. `size` is a safe integer in
`[0, 52428800]`. `sha256` is 64 lowercase hexadecimal characters.
`offset` is a nonnegative safe integer in decoded bytes. It aligns to
524,288-byte chunk boundaries. `dataBase64` is canonical padded base64.
A full chunk encodes to 699,052 characters. Empty chunks, whitespace,
URL-safe base64, data URLs, bad padding and noncanonical pad bits fail.

| State | Required result fields |
|---|---|
| `receiving`, `ready` | `uploadId`, `state`, `size`, `chunkSize`, `nextOffset`, `expiresAt`, `absoluteExpiresAt` |
| `complete` | `uploadId`, `state`, `asset`, `receiptExpiresAt` |
| `cancelled`, `expired`, `failed` | `uploadId`, `state`, `reason`, `receiptExpiresAt` |

`ready` means `nextOffset === size`. A zero-byte session starts ready.
No pre-completion result has an `asset`. Times are UTC RFC 3339 strings.
The opaque upload ID is an authenticated handle with at least 128 random
bits. The gate checks its bounded printable representation; that check
alone does not prove randomness.

An asset has `sha256`, `size`, `filename`, `contentType`, `insertion` and
`url`. `insertion` is `image` or `link`. Tree mode also has `path` and
uses `/files/`. The other mode uses `/a/`. The gate reads the returned
URL and compares exact bytes, length, SHA-256 and serving headers.

Success has `structuredContent` and an equal JSON text object. A tool
error has `isError: true`, safe bounded text and no structured error
content. Authentication failure is HTTP 401 with a bearer challenge.
The normal JSON-RPC request cap is 1 MiB and returns HTTP 413. A rate
refusal is HTTP 429 with `Retry-After`. An unknown-tool JSON-RPC error
cannot pass a permission or validation check.

Hidden or foreign handles return `upload_not_found`. Chunk checks use
`invalid_chunk` or `offset_conflict` as specified. Completion checks use
`upload_incomplete`, `hash_mismatch`, `upload_busy` or
`storage_unavailable` where the design names that outcome. For other
refusals the design does not freeze a single error code.

All tools are closed-world and idempotent within their stated retention
period. Status is read-only. Begin, write and complete are
non-destructive writes. Cancel is a destructive write. All five are
MCP-only. The superseded `upload_asset` tool is absent.

## Fixed bounds

| Bound | Value |
|---|---:|
| File bytes | 0 through 52,428,800 |
| Decoded chunk bytes | 524,288 |
| Chunks per file | At most 100 |
| Active sessions per user / instance | 2 / 16 |
| Reserved bytes per user / instance | 104,857,600 / 838,860,800 |
| Concurrent assemblies per upload / instance | 1 / 2 |
| Active chunk decodes per process | 4 |
| Idle expiry | 1 hour after begin or a new chunk commit |
| Absolute expiry | 24 hours after begin |
| Terminal receipt retention | 24 hours |
| Session records per user / instance | 1,000 / 10,000 |
| Cleanup interval | At startup, on calls, and at most 1 minute |
| Final store timeout | 30 seconds |

Zero-byte sessions count toward session and record bounds. The declared
size reserves bytes before receipt. Retries do not consume capacity or
extend expiry. Final blob retention remains indefinite. Temporary limits
do not establish a durable attachment quota or erase database backups.

## Observations and receipts

The runner uses a built Linux image, disposable Postgres 17, Redis 7 and
a local MinIO instance. Two application containers share Postgres and
the final local asset volume. S3 uses a private disposable bucket.
Every container, volume and network name starts with `ingest-mcp-`.
The image label must bind `sotai.source` to the chosen product source.
The runner refuses product input differences from that source.

Fixture setup uses ordinary sign-up, invitations, creator grants, PATs,
OAuth registration, PKCE consent and code exchange. Positive controls
initialize MCP with PAT and OAuth and check replica health. The S3
control writes and reads invented bytes. Transfer cases use the real
five tools. A separate verifier downloads completed bytes. The MCP-only
client refuses every request whose path is not `/mcp`.

Each run writes `results.json`, `environment.json`, hash-only HTTP
receipts, positive-control receipts, command exit codes and cleanup
receipts. A result refers to a bounded reason code. It never contains a
token or chunk body. Specific transfer cases save byte counts and
hashes, status offsets and terminal states. Downloaded files stay in
memory. The gate keeps no actual file payload in Git.

Postgres observations identify session/chunk tables by their column
signatures. They compare metadata, logical file and version counts.
Disposable triggers fail or block real application transactions.
Expiry fixtures move only gate-owned database deadlines to database
time. The product must then enforce expiry; the gate does not manufacture
a successful cleanup or receipt. Before each independent case, startup
cleanup expires old disposable active sessions so capacity has a known
baseline. Retained-record saturation uses real zero-byte sessions.

`PASS` means all assertions for that row ran. `RED` means an assertion
failed. `PREREQUISITE-RED` names a missing product feature or observation.
`HARNESS_ERROR` means a gate, transport or setup error. Missing tools block
dependent cases before their assertions. Those cases remain unexercised.
A failed setup does not establish a product transfer failure.

Before a timeout becomes a failure, the same command or wait runs again
without changing its inputs. Each attempt records `uptime`. A successful
first attempt needs no retry. These receipts contain no performance claim.

## Choices the implementer must match

The coordinator resolved PH4 and A3 as executable gate work on 2026-10-27.
PH1, PH2, PH3, PH5, DB3 and DB4 use independent formal evidence. No
product hook or public diagnostic API is needed. The implementer must
not edit this gate.

| Choice | Required observation |
|---|---|
| DB1 | A session table with `upload_id`, `state`, `next_offset`, `expires_at`, `absolute_expires_at`, `user_id`, `retry_key`; a chunk table with `upload_id`, `offset` and one `bytea` column. Table names are free. |
| DB2 | `receipt_expires_at` on terminal records. |
| PH4 | The gate's Postgres has a separate 256 MiB WAL tmpfs volume. An anchor container keeps its mounts live across Postgres restarts. A physical replication slot prevents segment reuse. The fixture fills only that mount, forces a WAL allocation failure, verifies safe refusal, removes its own fill file, then checks the old acknowledged prefix and a successful retry. |
| A3 | A real import from a local invented Confluence source creates a nonempty report. The gate reads that report, page exports and the space ZIP while the upload remains private. It decompresses ZIP entries recursively and checks private markers, upload ID, expected hash and byte digests. It also finds the imported public sentinel in a decoded entry. |

The WAL volume uses a `tmpfs` local-volume driver with a fixed size. The
fixture checks the driver options and the mounted filesystem before it
writes. Data also uses a bounded tmpfs volume. Neither volume can fill
the host disk. Postgres can panic when WAL storage fills; the fixture
releases space before it waits for recovery. See the
[Postgres disk-full behavior](https://www.postgresql.org/docs/17/diskusage.html#DISK-FULL)
and [official image WAL directory option](https://github.com/docker-library/docs/blob/master/postgres/README.md#postgres_initdb_waldir).

Archive decoding uses Python's standard ZIP reader, checks CRCs, limits
expanded content to 128 MiB, and limits nested archives to depth three.
Receipts keep entry names, sizes and digests, never entry bodies. Reports
that are JSON are inspected as decoded response bytes. ZIP responses and
nested ZIP entries are decompressed before inspection. A public sentinel
and a nonempty actual import report prevent an empty-output pass.

## Formal evidence contract

A separate author owns `tla/mcp-transfer/` and its verification skill.
This gate neither writes a model nor accepts a self-authored proof.
For each row below, the final condition is:

1. `bash tla/mcp-transfer/check.sh` exits 0.
2. Its output contains `in sync with <commit>` on a line of its own.
3. The sync commit resolves to a real Git commit.

The checker must read constants from product code, verify all instances
and fault mutants, and reject a pending or stale sync binding. A design
mode pass without an in-sync line does not count. A missing checker is
PREREQUISITE-RED. A failed checker or a stale/design-only result is RED.
Each backend caches one checker invocation and attaches its command,
exit status, sync commit and output digest to every dependent row.
Reachable E2E assertions run before the formal condition.

| Row | Model properties required by this gate |
|---|---|
| MT11 | Current authority is checked at every operation and again after hashing under final admission. Revoked credentials, reduced scope/ceiling, removed users and narrowed target access cannot publish from an old grant. |
| MT37 | A crash before blob publication or after blob write but before database commit leaves no success receipt. The ready prefix and reservation remain retryable. A committed receipt survives a lost response. Recovery never deletes a final hash object shared by another session. |
| MT39 | Complete, cancel and expiry serialize to one terminal outcome. Cancel or expiry before final admission prevents publication. Expiry holds at the exact database deadline. Terminal state, chunk deletion and capacity release commit together. |
| MT41 | Hashing an immutable snapshot grants no right to publish it. Cancellation or expiry can invalidate that snapshot. The finalizer rechecks terminal state under admission and cannot replace cancellation/expiry with success or an integrity failure. |
| MT42 | At most two assemblies exist across replicas and one per upload while each holder's permit connection is live; each lost permit connection may leave one more for at most one keepalive detection window (one extra per lost connection not yet detected; the window bounds active work, and a buffer held only by an aborted in-flight store write is residual, see "MT42 residual buffers"), and publication stays exactly-once (amended 2026-10-27, see the design's "MT42 amendment"). Both nonblocking permits are acquired before chunk assembly and before authorization/user/session locks. A rejected acquisition returns busy without assembly. The advisory namespace cannot collide with other locks. |
| MT43 | Failure of the second permit releases the first. Every exception, crash and connection loss releases its owned permits. A locked dedicated connection is discarded or unlocked before reuse. No durable finalizing state strands the upload. |
| MT44 | Body receipt, decode, hashing and permit admission hold neither the authorization queue nor an enabled-user lock. Permit acquisition never waits under admission. Only the bounded final store write may hold admission, with a 30-second timeout. |
| MT46 | Begin, chunk, cancel, complete, expiry, cleanup and user removal obey the common lock order. The order is authorization queue, enabled-user share lock, global reservation, user reservation, session. Cleanup uses the reservation/session suffix. Races preserve capacity, unique receipts and removal fencing without a lock cycle. |
| MT58 | At most four active decodes exist per process. Encoded and whole-request limits precede decoding/allocation. Excess work is refused without retaining a queued decoded buffer. Failure and cancellation release the decode permit. |

The model binds file/chunk limits, per-user/global session and byte
limits, record bounds, idle/absolute/receipt durations, cleanup interval,
assembly/decode bounds, store timeout, advisory keys and lock order to
product values. Its scenarios include two replicas, duplicate and
conflicting chunks, late authority changes, cancel/expiry races, permit
acquisition failures, connection reuse and crashes at each publication
boundary. Mutants must fail for the corresponding unsafe order or missing
recheck. The separate author records the exact bindings and sync commit
in the verification skill, like `tla/user-removal-fence/check.sh`.

These formal checks cover ordering and concurrency. Exact transferred
bytes, serving, transport authentication, persistence, archive privacy and
client behavior still require the runtime assertions. Formal evidence
never makes an unexecuted runtime case pass. Runtime, formal, client and
deployment evidence remain distinct.

## Scope

This author changes only `e2e/content-ingest-mcp/` and the package script
`gate:content-ingest-mcp`. The other ingest gate owns
`e2e/content-ingest/`. Product code and the frozen design/failure rows
remain unchanged. The gate uses no external service credentials, AWS,
release stack, real import data or browser session.
