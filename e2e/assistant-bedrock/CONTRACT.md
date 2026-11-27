# Bedrock layers 1 to 3 acceptance contract

Authority: [approved design](../../docs/design/assistant-bedrock.md), including
the operator decisions of 2026-10-27, and its
[failure list](../../docs/design/assistant-bedrock-FAILURE-LIST.md).
The gate author is independent of the later product implementer.
The implementer must not edit this gate to make an implementation pass.

## Scope

The gate runs the real HTTP server, migrations, Postgres, Redis and in-process
MCP `sotai_read_page`. A local HTTP server replaces only Bedrock Runtime.
Only `sotai_read_page` is offered to Bedrock in these layers. Other tools need layer 3 acceptance.
No real inference, AWS control-plane change, deployment acceptance, browser
acceptance or formal proof is claimed. The layer 3 and 4 exclusions and partial
row boundaries are in [FAILURE-LIST.md](FAILURE-LIST.md).

## Choices the implementer must match

These choices fix observables that the design leaves open. They do not add
another runtime, a production injection API or a second execution path.

| Boundary | Contract |
| --- | --- |
| Admin policy | `GET` and `PUT /api/admin/assistant/runtime`. Cookie instance admin only. GET returns `{runtime:"off",revision}`; `{runtime:"cursor",revision}`; or `{runtime:"bedrock",bedrockModelId,revision}`. Revision is a nonnegative integer. PUT accepts only `{runtime:"off"}`, `{runtime:"cursor"}`, or `{runtime:"bedrock",bedrockModelId}`. Returns the applied policy, after shutdown. Unknown fields return 400. |
| First model | `eu.anthropic.claude-haiku-5-5`, unchanged on the wire and in storage. Unsupported/global/account ARN/`auto` values return 400. No second model is invented for the gate. Model-edit continuity is checked by saving the same supported ID while active; distinct-model rollout stays in layer 4. |
| Member settings | `GET /api/assistant/settings?space=<slug>` returns a union with `runtime`. Off has no key requirement. Bedrock has `model`, `credentialSource:"aws-default-chain"`, `credentialReadiness:"unchecked"|"ready"|"unavailable"`. No `apiKeyConfigured`, `apiKeySource`, or key value in the Bedrock variant. A settings GET makes no inference request. |
| Bedrock models | `GET /api/assistant/models` returns only the configured Bedrock model in `items`. It does not contact Cursor or establish credential readiness. |
| Refusal | Off starts return 409, Agent and eligible public Bedrock starts return 409 with `code:"ASSISTANT_MODE_UNSUPPORTED"`. A missing route is never accepted as a refusal. Invalid navigation preserves current 400/404 behavior. Non-admin cookie policy writes return 403; no-cookie requests return 401; PAT policy writes return 403; OAuth bearer policy writes return 401 because REST does not authenticate OAuth ([MCP and REST credentials](../../docs/MCP.md#connecting)). Both leave the runtime unchanged. |
| Cursor operations | Under Off or Bedrock, key add/check and personal-model PUT return 409 before provider contact. Stored-key DELETE remains 204. No Cursor module may be loaded under Bedrock or Off. |
| Error event | `{type:"error",seq,code:"ASSISTANT_PROVIDER_FAILED",reason}`. Reason is `credentials`, `access_denied`, `throttled`, `unavailable`, `protocol`, `stream`, `limit`, `timeout`, or `configuration`. A credentials refusal before admission may return 503 with `reason:"credentials"`. No raw exception payload. |
| Migration | Existing conversations retain IDs, messages and Cursor provenance. `ai_conversations.runtime`, `ai_runs.runtime` identify the provider. Bedrock conversation `cursor_agent_id` is null. `ai_runs.model_id`, `region`, `config_revision` record admission configuration. Existing `ai_conversations.model` stores the exact model ID. |
| History | A start against an owned conversation from another runtime creates a new conversation. Old content stays readable. Bedrock turns send fresh context and the current user question only; old assistant answers and tool results are not replayed. |
| Runtime budgets | Deployment names are `ASSISTANT_ASK_TIMEOUT_MS`, `ASSISTANT_AGENT_TIMEOUT_MS`, `ASSISTANT_IDLE_TIMEOUT_MS`. Tests shorten deadlines only, never request/token/tool/byte limits. Defaults remain 300000/1800000/600000 ms. |
| Onboarding Off | The instance admin applies `{runtime:"off"}` through `PUT /api/admin/assistant/runtime`. Onboarding has no separate AI-off endpoint (D1 and ADR 0016). |

## Existing run API

`POST /api/assistant/runs` accepts `message`, `startNew`, `conversationId`,
`runMode`, `space`, `pageId` and `currentPath`. All other fields return 400.
It returns 202 `{runId,conversationId}`. The older `/api/assistant/chat/stream`
must apply the same policy before it starts its NDJSON response.

`GET /api/assistant/runs/:id/events?since=<seq>` returns NDJSON.
`delta.text` is visible answer text. `status` is starting/thinking/tool/writing.
Every non-ping event has a strictly increasing `seq`. One `complete`, `stopped`
or `error` terminates a subscription. Disconnect does not cancel a job.
`POST /api/assistant/runs/:id/stop` returns 202 `{stopped:true}` for an owned run,
including repeated Stop. Other owners and unknown IDs receive 404.
`GET /api/assistant/chat?conversationId=<id>` exposes owner history.
The run row and assistant-message row must agree with the terminal event.

## Local AWS transport

The server child receives `NODE_ENV=test`, `AWS_REGION=eu-west-1` and the SDK
setting `AWS_ENDPOINT_URL_BEDROCK_RUNTIME=http://127.0.0.1:8320`.
The runtime may honor this setting only in test mode and only for a loopback
HTTP endpoint. Production must refuse both this setting and `AWS_ENDPOINT_URL`,
before transmitting a prompt, even if they point to loopback. Browser bodies
cannot set either endpoint. `AWS_BEARER_TOKEN_BEDROCK` is always refused.

Only the child receives invented static AWS credentials. It uses an empty
home directory and explicit empty profile/config paths. A test preload blocks
all non-loopback TCP connections and child-process execution, except the exact
local esbuild compiler command and tsx IPC pipe needed to load TypeScript. It records
blocked connection attempts and Cursor module loads. This prevents real AWS,
Cursor, metadata, Gateway and external telemetry traffic, even on broken code.
The product receives no explicit credentials object from the gate.

The simulator serves cleartext HTTP/2, matching the pinned SDK's default handler.
Its separate HTTP/1 server on port 8321 supplies invented rotating credentials
for the SDK container-provider checks. The simulator accepts SigV4-signed POST requests at
`/model/<encoded-profile>/converse-stream`. It records JSON request bodies,
model IDs, request counts and connection closure, without Authorization values.
It emits binary AWS event-stream messages, with both CRC32 checksums and typed
headers. HTTP packet fragmentation is independent of event boundaries.
The encoding follows the [Smithy event-stream specification](https://smithy.io/2.0/aws/amazon-eventstream.html).
The fixture self-check validates its encoding with the installed Smithy decoder
and makes two real signed HTTP requests with the pinned SDK probe.

## Checks and evidence

Case IDs use the design IDs, with suffixes for distinct scenarios. `--only`
accepts comma-separated design IDs or complete case IDs. Every selected case
appears in `results.json`, including cases whose product prerequisite is absent.
A missing runtime route yields RED for P01 and PREREQUISITE-RED for dependent
cases. Broken signup, simulator framing, database, or stack setup yields
HARNESS_ERROR. Assertions about product behavior yield RED.

Each invocation saves source hashes, the exact command, source and main SHAs,
HTTP receipts without cookies, request bodies from invented fixtures, terminal
events, database readbacks, load/uptime and cleanup status. The baseline totals
come from `results.json`. Artifacts are retained under `artifacts/<run>/` and
are ignored by Git. The committed baseline receipt contains no credentials.

The runner stops only its recorded server PID and its unique Compose project.
It removes its disposable data and verifies that its containers, volumes and
networks are absent. Dependencies installed for authoring are removed after
verification. A timeout is rerun unchanged with uptime before it is reported
as a failure. The gate never connects to the release or its port-forward.


## Layer 3 contract, 2026-10-28

Layer 3 completes read discovery, skills, unanswered reports, Agent writes and
public Ask. The new cases extend the original 135 cases. Their failure IDs
come from the design failure list. Product code is not an oracle for these
expectations. The gate calls the real HTTP and MCP paths.

### Choices the implementer must match

| Boundary | Observable choice | Authority |
| --- | --- | --- |
| Ask and Agent discovery | For the same user, mode and space, Bedrock names and input schemas equal those supplied by the real Cursor adapter. Ask excludes writes; Agent includes the Cursor write set. | Coordinator confirmed 2026-10-28. |
| Read tools | Each remaining read has a successful visible control. Targetable hidden and absent resources have the same error content. Aggregate results omit private and restricted data. | Design A07/A08; inferred exact comparison uses tool-result content, not random tool-use IDs. |
| Signed-in Agent | Existing `POST /api/assistant/runs` with `runMode:"agent"` returns 202 and the existing run events. Before this part ships it returns 409 `ASSISTANT_MODE_UNSUPPORTED`. | Coordinator confirmed the existing Cursor contract. |
| Skills | `read_skill` returns the shipped `SKILL.md` body with the existing brand substitution. Unknown, traversal and absolute names fail. | Existing Cursor skill/tool contract; no new route. |
| Reports | `report_unanswered_question` accepts question/reason/missing. Limits stay 2000 characters per text, three distinct normalized questions per run. Server binds run, conversation, user, space and page. | Existing shared input and Cursor analytics contract. |
| Provenance | Reports join to `ai_runs.runtime/model_id` and `ai_conversations.runtime`. No new report columns are required. | Coordinator confirmed. |
| Conflicts | A stale `sotai_save_base` etag returns an error tool result and keeps the current body. | Existing MCP write contract. |
| Cancellation | Stop, Off or removal during a database-blocked write prevents an uncommitted late write and the next tool/provider step. A committed write remains after a later provider error. | Design R03/R07/L14. |
| Public starts | Existing `/api/public/spaces/:slug/assistant/runs` returns 202 `{runId,conversationId,guestToken}`. No provider/key override or Agent capability is introduced. Before this part ships, eligible starts return 409 `ASSISTANT_MODE_UNSUPPORTED`. | Coordinator confirmed existing Cursor route. |
| Public ownership | Continuation, history, events and Stop use the existing body/query guest token. Wrong, absent and other-site tokens return 404. Only the SHA256 is stored. | Existing public route and shared contract. |
| Public tools | Only the site's public page set is readable. Restricted pages, other spaces, `.agent` and templates stay hidden; property/history listing and writes are excluded. Public `sotai_query_base` returns an error. | Existing Cursor public/MCP contract. |
| Public limits | `PUBLIC_ASSISTANT_RUNS_PER_HOUR` and `PUBLIC_ASSISTANT_SPACE_RUNS_PER_HOUR` are separate hourly limits. Exceeding either returns 429 with positive Retry-After and no new conversation, run or provider call. | Existing public route contract. |
| Analytics | Public reports belong to the system visitor and current site. Members get 403 on admin analytics. Space managers get only their spaces; other conversations return 404. Transcript reads retain their view audit. | Existing analytics contract. |
| S15 transition | Keep explicit 409/code refusal while a mode is absent. Once shipped, that mode may return 202; layer 3 cases then own its behavior. Off still refuses both modes. | Coordinator confirmed. |

The Cursor provider fixture replaces only `@cursor/sdk` at the child preload
boundary, and only when `BEDROCK_GATE_CURSOR_RECEIPT` is set for a Cursor
comparison. It captures `local.customTools` from the real Cursor adapter and
returns a neutral answer. Product context, discovery, filtering and MCP stay
real. The fixture rejects an empty set. Each comparison also requires
`sotai_read_page` and more than one tool, and saves a self-check receipt. Bedrock
children retain the original Cursor-import prohibition. This fixture does not
prove the live Cursor service.

`A20` owns observed tool parity. `A21` owns each remaining read and aggregate
filtering. `A09.layer3` owns revocation after discovery. `A25` owns skills.
`A26` owns report binding, validation, deduplication and caps. `S18` owns scoped
analytics and view audit. `A06.agent-*`, `A17.agent-conflict`, `A23`, `A24`,
`L17` and `R10.agent` own Agent writes, conflicts, cancellation, terminal
exclusion, no replay and the total deadline. `U10`, `U11`, `U07.layer3`, `U12`
and `S17.public` own guest boundaries, public reads, revocation, limits and
public analytics. The gate does not claim live AWS, browser or formal proof.

### Committed archive runs

A run uses a `git archive` copy of a committed source revision. The archive
contains `bedrock-gate-archive.json` with source SHA, main SHA and the committed
product diff. The runner uses that identity instead of requiring `.git`.
Dependencies are a symlink to the unchanged installed dependency tree. No
install or product source overlay occurs. `BEDROCK_GATE_PORT_OFFSET=10000`
selects ports 15320, 15820, 16720, 18320 and 18321. Compose project names remain
unique. The manifest and gate source hashes remain in the receipt.


Invalid skill names may fail schema validation before dispatch with the existing
safe protocol error, or return an error tool result. Both must expose no file
content. This inferred choice preserves the tool-boundary refusal without
requiring a provider to dispatch an invalid enum value.

`A20.public` applies the same nonempty Cursor provider-fixture comparison to
the system visitor on the same published site.


Ask discovery also excludes every tool whose real authenticated MCP tools/list
response has `readOnlyHint:false`. The gate checks that this observable list
contains `sotai_update_page` and explicit annotations. It imports no product write
constant. This check catches a shared Cursor/Bedrock filter omission. MCP is
only the gate's inventory oracle; product tool execution stays in-process.

The final cancellation fixtures also require an observable tool-start status
while the real database query is blocked. Their receipts retain the status and
waiting backend IDs before Stop, Off or removal. This confirms that the race
starts during tool execution.


### Fixture maintenance, 2026-10-29

Read-tool fixtures write Markdown bodies through `PUT /api/pages/:id`.
They write tags and properties through `PUT /api/pages/:id/properties` and
check persisted values through GET. This also applies to the hidden edits in
`A22.counts`. Document-body PUT does not import arbitrary front matter.

`A06.agent-revoked` uses a fresh space editor. It checks the editor role
before discovery and a 404 after page restriction, before tool dispatch.
A space manager retains access to restricted pages and cannot test revocation.
The private-space and viewer cases retain their separate actors.

All three Cursor discovery comparisons delete the instance key and the
comparison space's key through their public DELETE routes. They disable
personal keys through the instance key-policy route. A missing space key is
an absent row, not a NULL encrypted key.

The operator decision of 2026-10-29 keeps `U11.rules` unchanged. Public Ask
receives no `.agent` rules, on both Bedrock and Cursor.
