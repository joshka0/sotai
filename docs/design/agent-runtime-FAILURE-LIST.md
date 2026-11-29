# Agent runtime failure list

Date: 2026-11-03. Status: proposed acceptance contract.

Use the [design](agent-runtime.md) as ground truth. These rows add to the
runtime-neutral rows (P, A, U, L) of
[assistant-bedrock-FAILURE-LIST.md](assistant-bedrock-FAILURE-LIST.md),
which the `agent` runtime must also pass. An independent author writes the
checks before product code. Use invented people, spaces and text.

## Run grant

| ID | Failure trigger | Required result |
| --- | --- | --- |
| G01 | A grant signed by another key, or with `alg` other than EdDSA | `/mcp` 401 |
| G02 | A grant for another audience, or expired | `/mcp` 401 |
| G03 | A grant whose run has ended, was stopped, or belongs to another user | `/mcp` 401 from the moment the run ends |
| G04 | An Ask grant calls a write tool | The tool is absent from the list and refused if called |
| G05 | A public grant names another space, or calls a history or property tool | Not listed; refused; nothing disclosed |
| G06 | A grant is sent to a REST route or the socket | Refused as without a credential |
| G07 | A grant's user is disabled during the run | The next tool call is refused; the run ends with an error |
| G08 | `/.well-known/jwks.json` | Lists only the current public key; no private material |

## Service round trip

| ID | Failure trigger | Required result |
| --- | --- | --- |
| R01 | The service is unreachable, slow past the deadline, or answers 5xx | One safe error event; no partial secret; the run ends |
| R02 | The service streams an unknown, malformed or out-of-order event | The run ends with an error; nothing after it is applied |
| R03 | The user stops the run | The request closes; no tool call starts after the stop; the grant fails |
| R04 | The service streams text after `complete` | Ignored; one terminal event |
| R05 | Two users run at once | Each run's grant, tools and events stay apart |

## Selection and removal

S02 and S03 wait for the removal step (ADR 0030, Removal): they stay red
until the React UI freeze ends.

| ID | Failure trigger | Required result |
| --- | --- | --- |
| S01 | `AGENT_SERVICE_URL` empty | `agent` cannot be selected; the assistant stays off |
| S02 | A stored runtime `cursor` or `bedrock` after the upgrade | Treated as off until an admin selects `agent` |
| S03 | Any Cursor or Bedrock settings, key or model route | Gone: 404, no SDK import |
