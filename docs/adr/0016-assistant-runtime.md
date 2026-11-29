# ADR 0016: Instance assistant runtime and one execution boundary

Status: Accepted for Bedrock layers 1 and 2, 2026-10-27; amended for layer 3, 2026-10-28.
Topic: [[effect-folio-assistant-runtime]]

## Context

The assistant ran only through the Cursor SDK. The app inferred that AI was
on from key presence: a shared key, the personal-key policy, or
`CURSOR_API_KEY`. The run manager imported Cursor types, and the MCP tool
bridge returned Cursor tool objects. A second provider, Amazon Bedrock, must
use the same access checks, run jobs and persistence. The design is
[`docs/design/assistant-bedrock.md`](../design/assistant-bedrock.md) with the
operator decisions of 2026-10-27 (D1 to D5).

## Options

1. Keep key presence as the on switch and add a Bedrock flag beside it. Two
   settings can then contradict each other.
2. One instance setting `runtime = off | cursor | bedrock`, and one
   provider-neutral boundary that both runtimes implement.
3. Separate run managers per provider. Cancellation, persistence and the
   access checks would exist twice.

## Choice

Option 2.

- `instance_assistant_settings.runtime` holds the selection, with
  `bedrock_model_id` and a `runtime_revision` counter (migration 059). Every
  instance starts `off`; the migration infers nothing from stored keys or AWS
  credentials. Only a cookie-authenticated instance administrator reads or
  changes it, through `GET` and `PUT /api/admin/assistant/runtime`. The body
  is a strict union; unknown fields, keys, endpoints and unapproved models
  return 400. The demo refuses changes.
- Off refuses every signed-in and public start (409) before navigation,
  context, keys or providers are read. Cursor-only operations (key storage,
  key checks, Cursor model choice) refuse (409) unless Cursor is selected.
  Deleting a stored key stays available.
- `runtime.ts` is the only entry point of the run manager. It takes the
  authorized turn, an immutable runtime selection made at admission, an abort
  signal and three progress callbacks (text, tool, thinking). It owns the
  total and idle deadlines for both runtimes:
  `ASSISTANT_ASK_TIMEOUT_MS`, `ASSISTANT_AGENT_TIMEOUT_MS`,
  `ASSISTANT_IDLE_TIMEOUT_MS` replace the `CURSOR_AGENT_*` deadline names.
  Both runtimes throw one cancellation class.
- `tools.ts` is the provider-neutral MCP tool handle: discovery, filtering,
  execution, truncation and cleanup over the in-process MCP server. The Cursor
  adapter (`cursorTools.ts`) and the Bedrock adapter only convert schemas and
  result envelopes. No access check is copied.
- `context.ts` builds the authorized prompt context for both runtimes.
  Instruction sections go to the system role; navigation metadata, the
  question and tool results go to user-role messages.
- A run records its runtime, model, region and policy revision. A
  conversation records its runtime and never moves to another one; a start
  under another runtime creates a new conversation. A Bedrock conversation has
  no Cursor session (`cursor_agent_id` is null).
- A policy change replaces the cached policy and aborts every run of another
  runtime in the same synchronous step. Every runtime checks its abort signal
  right before each provider or tool step, so no step starts after the change
  takes effect. The `PUT` answers after those runs settle, or 503 after six
  seconds; the new policy stays stored either way.
- Bedrock uses the AWS SDK `ConverseStream` with the default credential
  chain, one request attempt, no fallback and the approved budgets. From
  layer 3 it offers the same tool set as Cursor for the same user, mode and
  space (`openAssistantTools`, no second filter), in Ask, Agent and public
  Ask.
- A public-site run gets no space `.agent` rules, under Bedrock and Cursor
  alike (operator decision 2026-10-29): an anonymous visitor is never served
  `.agent/**`, neither as data nor as instructions (`context.ts`).
- Each run owns one `RunWrites` (`server/db/runWrites.ts`), and every tool
  call runs inside it. A statement of the call that can commit (a
  transaction's COMMIT or an autocommit statement) starts only while the run
  is not aborted; the check and the start happen in one synchronous step.
  A statement that started earlier is tracked until it settles. The run
  manager aborts the run and waits for those statements before the run is
  quiesced, emits its terminal event and settles; user removal waits for them
  before it drops the run. So Stop, Off, a runtime switch and user removal
  answer success only after the run's writes have settled, within their
  existing bounds. Deferred jobs leave the scope through
  `withoutTransactionClient`.
- Every statement of a tool call is bounded: each transaction of the call,
  and each autocommit statement run as a one-statement transaction, gets
  `SET LOCAL statement_timeout` and `lock_timeout` of
  `ASSISTANT_TOOL_WRITE_TIMEOUT_MS` (default 30 seconds). A one-statement
  transaction checks the run's abort again right before its COMMIT, and rolls
  back if the run was aborted while the statement ran.
- A bound bounds the answer, never the terminal event. Stop, Off and removal
  answer 503 `ASSISTANT_SHUTDOWN_INCOMPLETE` when the run has not settled in
  time (`RUNTIME_SHUTDOWN_MS` for Stop). The run emits its terminal event,
  settles and leaves the registry only after every tracked write has settled:
  COMMIT confirmed, rolled back or failed. Storage assumption, as for terminal
  saves: the statement and lock timeouts and the connection keepalive end
  every statement, so that wait ends.

## Consequences

The onboarding rule "AI is off when there is no shared key and personal keys
are off" no longer holds: Off is the runtime setting. An existing installation
is Off after this migration until an administrator selects a runtime.

Tests that start Cursor runs must select the Cursor runtime first. The
Bedrock acceptance gate under `e2e/assistant-bedrock/` checks the HTTP
behavior. The admission and Off ordering is argued from the single-process
event loop; a TLA+ model of that order is not part of this change.
