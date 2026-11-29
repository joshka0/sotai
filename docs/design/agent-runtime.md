# Agent runtime

Date: 2026-11-03. Status: proposed. Decision: [ADR 0030](../adr/0030-agent-runtime.md).

## Run

1. Admission, navigation checks, conversation and context stay as they are
   (`routes.ts`, `publicRoutes.ts`, `admission.ts`, `context.ts`).
2. `runtime.ts` calls the `agent` adapter with the authorized turn, the
   abort signal and the three callbacks.
3. The adapter signs a run grant and sends `POST <AGENT_SERVICE_URL>/api/sotai/runs`
   with `Authorization: Bearer <grant>` and a body: the system and user
   messages from `context.ts`, the run mode, and the deadlines.
4. The service verifies the grant against Sotai's `/.well-known/jwks.json`,
   opens an MCP client to `<FOLIO_URL>/mcp` with the same grant, and runs
   the tool loop. It streams NDJSON events: `text`, `step` (tool call or
   reasoning, as ADR 0027), then one of `complete`, `error`. There is no
   `status` event: the adapter derives the status line from `step` and
   `text`. A tool step starts with `running` and ends once with `done` or
   `error`; any other order, an unknown or malformed event ends the run
   with an error, and events after the terminal one are ignored.
   Protocol: agent-hub `docs/design/sotai-runs.md`.
5. The adapter maps the events to the callbacks. Abort closes the request;
   the service stops at its next step and Sotai revokes the grant.

## Run grant

| Claim | Value |
| --- | --- |
| `iss` | `PUBLIC_URL` |
| `aud` | `[AGENT_SERVICE_AUDIENCE, PUBLIC_URL + "/mcp"]` |
| `sub` | the user id, or the public visitor's id |
| `run` | the run id |
| `scp` | `read`, or `read write` |
| `space` | `publicSpace` for a public-site run; absent otherwise |
| `exp` | the run's total deadline |

- Signed with an Ed25519 key whose 32-byte seed is
  `HKDF-SHA256(ikm = FOLIO_SECRET as UTF-8, salt = empty, info = "sotai run grant ed25519 v1")`.
  Plain `SHA-256(FOLIO_SECRET)` is the encryption key (`secretCrypto.ts`), so
  the grant key needs its own derivation. `kid` is the base64url SHA-256 of
  the raw 32-byte public key. `/.well-known/jwks.json` publishes the public
  key.
- `/mcp` accepts a grant only for a run that is still active
  (`ai_runs.status = 'running'`), whose user and space still match, so a stopped run's
  grant fails at once.

## Budgets

- Tool calls: Sotai counts the `/mcp` tool calls of each run grant and
  refuses the call past the run's limit (64 today); the run then ends with
  an error.
- Model requests and tokens: Sotai sends `maxModelRequests`,
  `maxOutputTokensPerRequest` and `maxTotalTokens` in the request body; the
  service enforces them and ends with error code `budget`. Sotai records the
  counts from `complete`. Today: 24 requests, 4096 output tokens per
  request, and 262144 total tokens. The total counts input plus output,
  because every tool step resends the context.

## Configuration

| Variable | Meaning |
| --- | --- |
| `AGENT_SERVICE_URL` | Base URL of the agent service. Empty: the runtime `agent` cannot be selected. |
| `AGENT_SERVICE_AUDIENCE` | The service's audience in the grant (default: `AGENT_SERVICE_URL`). |

## Proof

- Parity: the P, A, U and L rows of `assistant-bedrock-FAILURE-LIST.md`,
  run against `agent` with a fake agent service that drives a scripted model
  through the real `/mcp`.
- New rows: [agent-runtime-FAILURE-LIST.md](agent-runtime-FAILURE-LIST.md).
- An independent author writes the checks before product code.
