# ADR 0027: Assistant runs show their steps

Date: 2026-11-01. Status: accepted. Topic: [[effect-folio-assistant-runtime]].

## Context

A run told the client only its current step: `thinking`, `tool` with the tool
name, or `writing`. The panel kept a trail of tool names while the run lasted
and dropped it at the end. A reader could not see what the assistant read,
what it wrote, or why it answered as it did.

The Bedrock design (`docs/design/assistant-bedrock.md`, Streaming) discarded
reasoning from the UI and never stored it. Gates S09 and L02
(`e2e/assistant-bedrock/`) enforced that.

Both runtimes have the data. The Cursor SDK stream sends `tool_call` events
with `call_id`, `status`, `args` and `result`, and `thinking` events with
text. The Bedrock loop holds each tool input and result. Claude Haiku 5.5
always thinks; its reasoning text is empty unless the request asks for
`display: "summarized"`.

## Options

A. **Steps on the run and the saved answer.** Each tool call and each
   reasoning passage becomes a step. The run streams steps, the snapshot
   carries them, and the answer saves them.

B. **Live steps only.** The run streams steps, and nothing is saved. A reload
   or the history shows no steps.

## Choice

Option A. The operator chose it on 2026-10-31, and waived the reasoning rule
of the Bedrock design for signed-in users only.

- A step is a tool call (name, status, input, result or error) or a
  reasoning passage (text). It has an id, unique within the run.
- A run event `step` adds a step or replaces the step with the same id.
  `status` events stay for the status line.
- `AssistantRunInfo.steps` holds the steps so far; `AssistantMessage.steps`
  holds the saved ones. The column `ai_messages.steps` (jsonb) stores them in
  the same fenced insert as the answer.
- Caps: a tool input 4 KiB, a result 8 KiB, a reasoning passage 8 KiB, and
  64 steps per run. A cut value is marked `truncated`.
- Public Ask AI runs record tool steps with name, status and input only. They
  record no reasoning and no result.
- Bedrock asks for summarized reasoning in agent mode only. Ask mode keeps
  the default (no reasoning text).
- Steps never go to logs or analytics.

## Consequences

- A signed-in reader sees each tool call with its input and result, and the
  reasoning, live and after a reload.
- The admin conversation view shows the answers only, as before.
- Saved answers grow by at most the caps above.
- `server/assistant/store.ts` changes: the user removal fence model needs a
  source review and a new sync commit. No new personal-data writer exists.
- Gates S09 and L02 change: tool input may reach signed-in clients; reasoning
  may reach signed-in clients in agent mode; neither reaches public visitors.
- Future work, if wanted: reasoning in Ask mode. Haiku 5.5 thinks in both
  modes, so the display costs no extra tokens.
