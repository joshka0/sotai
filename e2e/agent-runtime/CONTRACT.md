# Acceptance contract

The authority is ADR 0030, `docs/design/agent-runtime.md`, its failure list,
the runtime-neutral Bedrock rows, and the agent service's Sotai protocol.
The coordinator supplied these further decisions on 2026-11-03 before product code.
This gate changes no product module or design document.

## Grants

The Ed25519 seed is HKDF-SHA256 with these inputs:

- IKM: UTF-8 bytes of `FOLIO_SECRET`.
- Salt: an empty buffer.
- Info: `sotai run grant ed25519 v1`.
- Length: 32 bytes.

The key ID is base64url SHA-256 of the raw 32-byte public key.
The gate uses the stack's invented secret to sign independent invalid claims.
It first requires its independently signed valid control to read a visible page.
It never substitutes an invalid signature for an audience or expiry check.

An active signed-in grant must read an authorized page through real `/mcp`.
A public grant must read a public page. Rejection checks depend on those controls.
A valid grant authenticates neither REST nor sockets. A cookie does not replace a
present bearer. A valid session socket is the G06 positive control.

## Service request and response

The request uses `POST /api/sotai/runs` with a bearer grant and JSON body.
It contains `messages`, `mode`, `deadlineMs`, `idleTimeoutMs`,
`maxModelRequests`, `maxOutputTokensPerRequest` and `maxTotalTokens`.
The budget values are 24 model requests, 4096 output tokens per request and
262144 total tokens (input plus output; operator decision 2026-11-03).
The MCP boundary owns the current 64-call limit per run.
The 65th tool call fails and ends the run with an error.

The service sends only `text`, `step`, `complete` and `error` events.
Sotai derives status from text and steps. No service `status` event exists.
A tool step ID starts with `running`. A first `done` or `error` is invalid.
A tool step cannot return to `running` after `done` or `error`.
Reasoning can arrive as a complete passage. Events after a terminal are ignored.
Unknown fields do not grant authority or expose private error text.
Unknown event types, invalid required fields and malformed JSON fail the run.
The event after a protocol error cannot append text or complete the run.

One run emits one terminal event. Run subscriptions retain the existing sequence,
partial-text and history rules. NDJSON packet boundaries do not define text or
UTF-8 boundaries. The gate sends single-byte fragments.

## Parity and exclusions

The extracted Bedrock HTTP checks retain their assertions. `requestCount()` reads
the selected fixture's actual request count. The agent gate overrides selection,
completion observation and transport only. It does not translate Bedrock frames
into artificial agent requests or supply synthetic tool results.

Cursor/Bedrock model, region, key and SDK cases are out of scope as behavior to
preserve. S03 instead requires their routes and SDK imports to be absent.
Raw model frames, duplicate model tool-use IDs, model-request counts and token
budgets belong to the service. R11.body checks Sotai's transmitted limits.
R11.tools checks Sotai's authoritative grant tool-call boundary.
The row map states partial coverage and remaining limits explicitly.

Database changes are disposable fixture setup or fault injection only: reserved
folder paths, oversized context, disabled system visitor, legacy stored policy
and blocked writes. Product outcomes use HTTP, run events, MCP and history or
analytics APIs. Guest-token hashing and absence of admission side effects retain
the existing gate's direct storage checks.

S02 injects a stale stored selection after dropping only runtime check constraints.
It restarts the real server, then requires Off. It restores Off and every dropped
constraint. This tests startup behavior, not a populated deployment upgrade.

No built-container, browser, live model, deployment or formal-proof result is claimed.
