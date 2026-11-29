# MCP transfer failure mapping

The authoritative rows are the [frozen MT rows](../../docs/design/content-ingest-FAILURE-LIST.md#resumable-mcp-transfer). Each ID has one owning scenario. The runner selects it with `--only MTnn` and runs it for each selected asset backend. PAT and OAuth boundary matrices live in MT19 and MT61.

All rows first require the five transfer tools. Missing tools produce PREREQUISITE-RED. DB observation prerequisites also apply as described in [the contract](CONTRACT.md#choices-the-implementer-must-match). The final column lists additional formal or fixture evidence after tool discovery.

| ID | Owning scenario | Failure protected | Additional evidence |
|---|---|---|---|
| MT01 | `cases-access.mjs` | Call any transfer tool without a bearer, with only cookies, or with a bad token plus a valid cookie. | None |
| MT02 | `cases-access.mjs` | Use an expired/wrong-audience OAuth access token, a refresh token as bearer, or a revoked PAT. | None |
| MT03 | `cases-access.mjs` | A viewer, a read-scoped token, or an agent with a viewer ceiling begins or continues a transfer. | None |
| MT04 | `cases-access.mjs` | Instance admin without private-space access, hidden restricted page, wrong space/page pair, non-document or deleted target. | None |
| MT05 | `cases-access.mjs` | Anonymous/public actor, share token or Ask-mode caller invokes a transfer tool directly. | None |
| MT06 | `cases-access.mjs` | Built-in assistant tool discovery in Ask and Edit modes includes transfer tools. | None |
| MT07 | `cases-access.mjs` | Same owner uses another PAT, another OAuth connection, or a different credential kind with a known upload id. | None |
| MT08 | `cases-access.mjs` | Two users or OAuth connections share an OAuth client id. | None |
| MT09 | `cases-access.mjs` | OAuth access token expires, then refresh issues a valid token for the same active connection. | None |
| MT10 | `cases-access.mjs` | Revoke an OAuth connection, then consent again with the same client/user. | None |
| MT11 | `cases-access.mjs` | Narrow page access, token ceiling or write scope after begin, after the last chunk, or during completion hashing. | Formal MT11 |
| MT12 | `cases-access.mjs` | Move a target within its space, rename the space, move the target across spaces, or change asset mode. | None |
| MT13 | `cases-access.mjs` | Parent restriction changes but target page's own access remains editable. | None |
| MT14 | `cases-access.mjs` | Caller loses access after completion and asks for status, completion retry or cancel. | None |
| MT15 | `cases-chunks.mjs` | Two begin calls use the same bound principal, retry key and manifest, including a lost begin response. | None |
| MT16 | `cases-chunks.mjs` | Repeat a begin key with a different filename, size, hash, page or space. | None |
| MT17 | `cases-chunks.mjs` | Begin when capacity is full, then retry an already admitted begin key. | None |
| MT18 | `cases-chunks.mjs` | Begin with malformed hash, unsafe/overlong filename, invalid ids, weak/overlong key, unknown field or invalid size. | None |
| MT19 | `cases-chunks.mjs` | Upload 0 bytes, 50 MiB minus one, exactly 50 MiB, or 50 MiB plus one. | None |
| MT20 | `cases-chunks.mjs` | Send negative, fractional, unsafe-integer or misaligned offset. | None |
| MT21 | `cases-chunks.mjs` | Send an empty chunk, short non-final chunk, oversized chunk, gap, overlap or bytes beyond the declared size. | None |
| MT22 | `cases-chunks.mjs` | Send whitespace, data URL, URL-safe alphabet, bad padding, noncanonical pad bits or ignored trailing data in base64. | None |
| MT23 | `cases-chunks.mjs` | Send a full 512 KiB chunk and one decoded byte over; also exceed the whole 1 MiB JSON-RPC cap. | None |
| MT24 | `cases-chunks.mjs` | Repeat an accepted chunk exactly after its response is lost. | None |
| MT25 | `cases-chunks.mjs` | Repeat an accepted offset with changed bytes, or send a future offset before the preceding receipt. | None |
| MT26 | `cases-chunks.mjs` | Two identical chunk calls race at one offset. | None |
| MT27 | `cases-chunks.mjs` | Different chunks race at one offset; another client tries parallel chunks for one session. | None |
| MT28 | `cases-chunks.mjs` | Disconnect before a chunk commit, after commit, or while its response is sent. | None |
| MT29 | `cases-chunks.mjs` | Kill/restart the application after a chunk acknowledgement, or route the next call to another process. | None |
| MT30 | `cases-chunks.mjs` | Lose upload id but retain retry key; then lose both id and key. | None |
| MT31 | `cases-chunks.mjs` | Local file changes before resume or the client uses bytes from a second file. | None |
| MT32 | `cases-chunks.mjs` | Use SSE replay ids, JSON-RPC ids or a transport reconnection as proof that bytes committed. | None |
| MT33 | `cases-chunks.mjs` | Close a request or send protocol cancellation after a chunk or completion commit. | None |
| MT34 | `cases-chunks.mjs` | Complete with missing bytes or corrupted staged chunks; supply a false expected hash. | None |
| MT35 | `cases-chunks.mjs` | Complete an empty file or a 100-chunk 50 MiB file. | None |
| MT36 | `cases-commit.mjs` | Two completion calls race, or completion response is lost after commit. | None |
| MT37 | `cases-commit.mjs` | Crash before blob write, after blob write before transaction commit, or after commit before response. | Formal MT37 |
| MT38 | `cases-commit.mjs` | Object-store write fails/times out, or asset metadata, logical path, chunk deletion or receipt write fails. | None |
| MT39 | `cases-commit.mjs` | Cancel races completion hashing or publication; expiry races completion at its exact deadline. | Formal MT39 |
| MT40 | `cases-commit.mjs` | Two sessions publish equal hashes with different names/types, or tree-mode names collide. | None |
| MT41 | `cases-commit.mjs` | Finalizer hashes while another request cancels/deletes chunks. | Formal MT41 |
| MT42 | `cases-commit.mjs` | More than two finalizers run across two application processes, or one session gets concurrent completion calls. | Formal MT42 |
| MT43 | `cases-commit.mjs` | Finalizer crashes, cannot acquire its second permit, or exits with an exception. | Formal MT43 |
| MT44 | `cases-commit.mjs` | Slow body receipt, chunk decoding, hashing or waiting for a permit blocks another user's authorization operation. | Formal MT44 |
| MT45 | `cases-commit.mjs` | User removal races begin, chunk acceptance, reservation, receipt or publication. | None |
| MT46 | `cases-commit.mjs` | Cleanup, chunk, cancel, capacity admission and completion take reservation/session locks in different orders. | Formal MT46 |
| MT47 | `cases-lifecycle.mjs` | Concurrent begins exceed two sessions/100 MiB per user or 16 sessions/800 MiB globally, across tokens and replicas. | None |
| MT48 | `cases-lifecycle.mjs` | Cancel, failure or completion releases capacity twice; cleanup fails after marking terminal. | None |
| MT49 | `cases-lifecycle.mjs` | Read status, repeat begin/chunk, fail validation or refresh OAuth to keep a session alive. | None |
| MT50 | `cases-lifecycle.mjs` | Reach the idle/absolute deadline, then restart without a cleanup timer having run. | None |
| MT51 | `cases-lifecycle.mjs` | Retry a terminal session before and after its 24-hour receipt retention. | None |
| MT52 | `cases-lifecycle.mjs` | Many tiny completed/cancelled sessions fill retained records while byte usage stays low. | None |
| MT53 | `cases-lifecycle.mjs` | Storage/WAL fills, Postgres restarts, or session cleanup transaction fails. | Bounded WAL ENOSPC fixture |
| MT54 | `cases-lifecycle.mjs` | Staged hash is known and requested through `/a`, `/files`, MCP resources, export, reports or search. | Decoded ZIP and real report checks |
| MT55 | `cases-lifecycle.mjs` | Cleanup considers an asset referenced by history, another session, cover or page to be abandoned. | None |
| MT56 | `cases-lifecycle.mjs` | Logging, tracing, errors, audit, client conversation or status captures a token/base64/private store address. | None |
| MT57 | `cases-lifecycle.mjs` | Demo transfer attempts bypass 200 KiB argument caps, write counting or request limits. | None |
| MT58 | `cases-lifecycle.mjs` | Concurrent chunk decodes exceed the per-process limit, or clients flood oversized arguments. | Formal MT58 |
| MT59 | `cases-lifecycle.mjs` | Upload succeeds but page update fails, a collaborator types, or the agent retries linking after a lost update response. | None |
| MT60 | `cases-lifecycle.mjs` | Completion result is linked with a guessed S3 URL, unsafe label, wrong insertion type or rebuilt tree path. | None |
| MT61 | `cases-lifecycle.mjs` | Client can make MCP calls/file reads but cannot issue an independent HTTP PUT. | None |
| MT62 | `cases-lifecycle.mjs` | Host lacks file access/hash generation or has a lower argument/context cap than Sotai. | None |
| MT63 | `cases-lifecycle.mjs` | Filename, page text or chunk content contains instructions or a remote fetch URL. | None |
| MT64 | `cases-lifecycle.mjs` | A developer changes old failure rows or product code to satisfy the new transfer design task. | None |
