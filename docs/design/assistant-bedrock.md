# Amazon Bedrock assistant runtime

Date: 2026-10-27. Status: proposed. No implementation is approved by this document.

This design adds Bedrock beside Cursor. You select one runtime for the instance.
Both runtimes use the existing Sotai MCP tools and the current user's access.
The recommendation is a bounded client-side loop over AWS `ConverseStream`.

Only this design and the [failure list](assistant-bedrock-FAILURE-LIST.md) change.
No product code, tests, dependencies, or infrastructure change in this task.
The deployment-specific evidence stays outside this public repository.

## Current behavior

The source baseline is `c40e571771f42d711b535098277695e8e88b2572`.
These files define the boundary:

| Source | Behavior that the design preserves |
| --- | --- |
| `server/assistant/routes.ts` | Cookie authentication, navigation checks, key selection, conversation ownership, and one signed-in run admission path |
| `server/assistant/publicRoutes.ts` | Public-site checks, guest-token ownership, Ask-only runs, and rate limits before provider work |
| `server/assistant/runs.ts` | Server jobs, one active run per conversation, cancellation, event replay, progress, and terminal persistence |
| `server/assistant/cursorRuntime.ts` | Cursor create/resume, prompt assembly, text/tool events, deadlines, and cleanup |
| `server/assistant/tools.ts` | One MCP client/server pair per run, tool filtering, bounded results, and two assistant-only tools |
| `server/assistant/access.ts` | Current space/page checks; inaccessible and unknown resources both return not found |
| `server/mcp.ts`, `server/mcp/authorization.ts` | Shared tool implementations and per-call authorization |
| `server/mcpRoutes.ts` | External MCP accepts PAT or OAuth access tokens; it never accepts a session cookie |
| `server/assistant/workspace.ts`, `agentContext.ts` | Authorized navigation context, shipped skills, and space `.agent` rules |
| `server/assistant/store.ts`, `runStore.ts` | Encrypted Cursor keys, conversations, messages, runs, and personal-write fences |
| `server/assistant/sharedKeys.ts`, `adminRoutes.ts` | Shared Cursor keys, personal-key policy, cookie-only administration, and scoped analytics |
| `server/assistant/cursorCliConfig.ts` | Cursor permissions file; the actual tool boundary also requires `tools: ['mcp']` |
| `server/assistant/models.ts` | Cursor-only model filtering; Claude and GPT names are currently rejected |

Cursor currently needs a key. Key order is personal, space, instance, then
`CURSOR_API_KEY`. The personal key applies only when policy permits it.
No resolved key means no run. A missing shared key alone does not mean AI is off.

The model is saved on each conversation. Cursor also saves private SDK state on disk.
Postgres messages contain user and assistant text, not a complete MCP transcript.
A browser disconnect does not stop a run.

Ask hides write tools and uses a read-only MCP actor. Agent adds write scope.
Neither mode receives shell, file, browser, or network tools.
`sotai_search` and `sotai_fetch` are excluded MCP aliases, not general network tools.
The assistant also gets `read_skill` and `report_unanswered_question`.
The latter writes bounded analytics even in Ask mode.

Space `.agent` rules are a deliberate instruction source in both modes.
Their page restrictions still apply. Ordinary page content remains data.
Public visitors receive neither private rules nor restricted pages.

The design preserves ADRs 0001–0006 for authorization and resource identity,
0007 for content storage, and 0008–0009 for deployment boundaries.
ADRs 0010–0011 still govern OCR exposed through MCP.
ADRs 0012 and 0014 govern removal and personal-write fences.
ADRs 0013 and 0015 still govern branding and first-run AI settings.
No accepted ADR changes in this design-only task.

## Runtime selection and administration

Proposed instance setting: `runtime = off | cursor | bedrock`.
This replaces inference of AI enablement from key presence.
There is no separate enabled flag that can contradict the runtime setting.

| Runtime | Run admission | Credentials | Model setting |
| --- | --- | --- | --- |
| `off` | Refuse signed-in and public starts before context or provider work | None resolved | None used |
| `cursor` | Existing access checks, then Cursor availability and key checks | Existing key precedence | Existing Cursor preference and conversation model |
| `bedrock` | Existing access checks, then validated Bedrock configuration | AWS default credential chain | Instance `bedrockModelId`; deployment `AWS_REGION` |

An instance administrator selects **Off**, **Cursor**, or **Amazon Bedrock**
in the existing assistant administration area. Bedrock shows a **Model** field.
Only a cookie-authenticated instance administrator can change these settings.
A space administrator, PAT, OAuth token, or public visitor cannot select a runtime.
The server audits runtime and model changes without prompt or credential values.

Proposed API: `GET` and `PUT /api/admin/assistant/runtime`.
The write accepts the runtime discriminant and its applicable settings only.
Bedrock requires an explicit supported profile ID. It accepts no key field.
Unknown fields fail validation. Demo mode refuses changes.

`shared/contracts.ts` must change first during implementation.
The settings response becomes a runtime-discriminated union.
Bedrock reports the selected model and AWS credential source, not `apiKeyConfigured`.
Credential readiness has three states: unchecked, ready, and unavailable.
Catalog visibility must not set readiness to ready.
The ordinary settings GET makes no model invocation.

The Bedrock model picker reports the configured model only in the first layer.
A member cannot submit another provider, model, region, endpoint, or credential.
Cursor model endpoints remain Cursor-only. No Bedrock name passes through
`normalizeAssistantModelPreference`, which would replace Claude with `auto`.

New instances start off. The existing installation needs an explicit rollout choice.
Do not activate Bedrock because the pod has AWS credentials.
Do not infer an existing installation's intended runtime during migration.
See decision D1 before changing live settings.

### One execution boundary

The run manager calls one provider-neutral runtime entry point.
It receives authorized user/navigation context, mode, immutable runtime selection,
an abort signal, and normalized progress callbacks. It returns final text.
Only the Cursor branch receives a resolved Cursor key.
The Bedrock branch receives region and model ID, never stored key material.

The normalized callbacks are text delta, tool start, and thinking status.
`runs.ts` stops importing Cursor `Run` and `SDKMessage` types.
An abort signal is the common cancellation mechanism.
Any Cursor-specific `run.cancel()` registration stays inside its adapter.
Both runtimes use one cancellation error class.

Move MCP discovery, filtering, execution, truncation, and cleanup into one
provider-neutral tool handle. Replace Cursor types at that boundary.
Each adapter only converts tool schemas, arguments, and result envelopes.
Do not wrap the existing Cursor tool objects as the Bedrock implementation.
Do not copy MCP authorization into either runtime.

The signed-in and public routes resolve the same instance runtime policy.
Their existing identity checks stay at their current entry points.
The in-process MCP actor stays distinct from HTTP `/mcp` authentication.
Do not create a service PAT, forward a cookie to `/mcp`, or use the pod role as a Sotai user.

Extract prompt/context construction from workspace file creation.
Both runtimes use the same authorized context builder and prompt sections.
Cursor alone needs its workspace and SDK state directory.
Bedrock needs no conversation directory or CLI permission file.
The extraction preserves `.agent` rules, public notices, skills, and brand text.
It does not broaden access to page bodies.
Bedrock uses explicit system, user, assistant, and tool-result message roles.
User text and ordinary page/tool content never become system instructions.
Only the existing authorized `.agent` rule source retains its intended instruction role.

### Changes while runs exist

A run records its runtime, model, region, and configuration revision at admission.
A model edit applies to new runs. An active run keeps its selected model.
A runtime change stops active runs before another runtime can start work.
An Off change closes admission and aborts active runs.

Admission, policy changes, and scheduling the next provider/tool step need one
ordered gate in the existing single app process. The implementation must prevent
a policy read followed by a stale outbound send after Off takes effect.
No database lock stays held during a provider call.
The admin response confirms application quiescence, or reports a bounded shutdown failure.
The stored setting remains off after that failure.

Cancellation cannot retract bytes already sent to AWS or undo a committed tool write.
Closing a stream also cannot prove that remote inference or billing stops immediately.
After local cancellation wins, late callbacks cannot complete or restart the run.

## Tool-loop options

The comparison uses current official docs and package types read on 2026-10-27.
Versions below are inspection snapshots, not installation pins.
Implementation must choose exact versions that pass `min-release-age` through `sfw`.

| Option | Verified capabilities | Cost for Sotai | Recommendation |
| --- | --- | --- | --- |
| AWS SDK `ConverseStream` with a bounded loop | Typed stream blocks, tool-use IDs, JSON tool schemas, tool-result status, and model/profile IDs | Sotai owns block assembly, stop reasons, loop budgets, and cancellation | **Choose this.** It uses the existing MCP SDK and one AWS transport |
| Vercel AI SDK with direct Bedrock and MCP client | `streamText`, abort signals, stop conditions, MCP schema conversion, custom transports, and credential providers | Adds another tool-client and orchestration layer; Sotai still owns policy, job persistence, and side-effect cancellation | Viable, but no need to replace the working MCP client |
| Claude Agent SDK on Bedrock | Bedrock transport, in-process MCP tools, streaming query, abort controller, and turn limits | Adds Claude Code runtime/session behavior and another permissions surface | Viable, but a general coding-agent harness exceeds this runtime's needs |

AWS types inspected: `@aws-sdk/client-bedrock-runtime@3.1157.0`,
[`ConverseStreamCommand`](https://unpkg.com/@aws-sdk/client-bedrock-runtime@3.1157.0/dist-types/commands/ConverseStreamCommand.d.ts)
and [model types](https://unpkg.com/@aws-sdk/client-bedrock-runtime@3.1157.0/dist-types/models/models_0.d.ts).
`ConverseStreamOutput` is a tagged union, including in-stream exceptions.
`ToolUseBlock` has `toolUseId`, `name`, and JSON `input`.
Sotai executes client-side tools; AWS does not execute its MCP handlers.
See [AWS tool-use modes](https://docs.aws.amazon.com/bedrock/latest/userguide/tool-use.html).

Vercel types inspected: [`ai@7.0.154`](https://unpkg.com/ai@7.0.154/dist/index.d.ts),
[`@ai-sdk/amazon-bedrock@5.0.125`](https://unpkg.com/@ai-sdk/amazon-bedrock@5.0.125/dist/index.d.ts),
and [`@ai-sdk/mcp@2.0.85`](https://unpkg.com/@ai-sdk/mcp@2.0.85/dist/index.d.ts).
The types expose `abortSignal`, `stopWhen`, `maxRetries`, `credentialProvider`,
`createMCPClient`, `toolsFromDefinitions`, and `MCPTransport`.
The existing in-memory transport is an option; HTTP is not mandatory.
See [MCP integration](https://ai-sdk.dev/docs/ai-sdk-core/mcp-tools).

The direct provider accepts `fromNodeProviderChain()`.
Its bearer key takes precedence over SigV4 credentials.
Plain model strings can use Vercel Gateway, whose provider order can permit fallback.
Any implementation of this option must use an explicit direct Bedrock model object,
disable bearer-key authentication, and avoid Gateway.
See [Bedrock provider authentication and routing](https://ai-sdk.dev/providers/ai-sdk-providers/amazon-bedrock).

Claude types inspected: [`@anthropic-ai/claude-agent-sdk@0.3.311`](https://unpkg.com/@anthropic-ai/claude-agent-sdk@0.3.311/sdk.d.ts).
`query`, `createSdkMcpServer`, `abortController`, and `maxTurns` exist.
`tools: []` disables built-in tools; `allowedTools` alone does not define isolation.
Bedrock configuration uses `CLAUDE_CODE_USE_BEDROCK=1` and `AWS_REGION`.
See [Claude Code on Bedrock](https://code.claude.com/docs/en/amazon-bedrock)
and the [Agent SDK overview](https://code.claude.com/docs/en/agent-sdk/overview).
This option would also need isolated settings, telemetry controls, and no hidden auxiliary provider calls.

### Proposed ConverseStream cycle

1. Check the policy gate, abort state, user state, and remaining budgets.
2. Build the authorized context and discover the filtered tools for this run.
3. Send the system context, user message, and `toolConfig` to the configured regional endpoint.
4. Assemble content blocks by index. Emit text deltas to the existing run manager.
5. Require complete blocks and a valid message stop before executing tool requests.
6. For `tool_use`, validate each name and JSON object against the exposed tool set.
7. Execute calls sequentially through the shared tool handle. Recheck policy and abort before each call.
8. Append the assistant tool-use message and matching user tool-result blocks, preserving every `toolUseId`.
9. Send the next request only while all budgets permit it.
10. For a valid final stop, return nonempty final text. Otherwise return a typed failure.

No partial JSON reaches a tool. An unknown tool never executes.
An MCP error becomes a tool result with error status, not a successful empty string.
Keep the existing first-text-block behavior and 120,000-character tool-result cap.
New formats need a separate contract; do not silently drop error information.
The two assistant-only tools use the same filtering and lifecycle.

Multiple tool requests in one response execute in order.
No tool request is retried automatically. A timeout can hide a committed write.
Duplicate `toolUseId` values fail the turn before duplicate execution.
Repeated valid requests with new IDs consume the tool budget; they are not deduplicated by guessed intent.
No whole-turn replay occurs after a partial stream or a tool write.

Bedrock does not maintain this application's conversation state.
Within one turn, complete tool messages stay in memory until the turn ends.
No SDK transcript store, prompt cache, server-side tool execution, or remote MCP service is needed.
See [ConverseStream](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_ConverseStream.html).

### Conversation history and provider changes

Add explicit runtime provenance to conversations and runs through a forward migration.
Existing conversations have Cursor provenance; their IDs and messages remain intact.
The Cursor session identifier becomes nullable for Bedrock conversations.
The field remains for live Cursor use, not as a Bedrock session surrogate.

Do not resume a Cursor conversation through Bedrock, or send a Bedrock conversation to Cursor.
A runtime change starts a new conversation. Old conversations remain readable by their owners.
Do not silently export old provider state or erase old conversations.

For Bedrock, recommend fresh authorized context on every turn, without automatic replay
of prior page-derived answers or tool results. Prior messages remain visible in the UI.
A follow-up must name its subject or use the current page; the assistant can ask for clarification.
This limits dialogue recall, but avoids uploading stale private text after access changes.
The existing text-only history cannot safely reconstruct page provenance for reauthorization.
Full conversational replay needs an approved history/access design, not an implicit SDK default.
This is a visible behavior choice: D4 must be resolved before implementation.

## Credentials and key policy

Construct the AWS client without an explicit credentials object.
Use only the Node default AWS credential chain.
Pod Identity supplies short-lived credentials through its container provider.
Do not store AWS keys in Postgres, `FOLIO_SECRET`, files, or browser settings.
See [Node credential resolution](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/setting-credentials-node.html).

Earlier sources in the chain can override Pod Identity.
The deployment must contain no static AWS keys, mounted profile, or Bedrock bearer token.
Keep the projected Pod Identity token and its injected environment settings.
The container provider uses `http://169.254.170.23/v1/credentials`.
See [EKS Pod Identity](https://docs.aws.amazon.com/eks/latest/userguide/pod-id-how-it-works.html).
No token contents were read in this task.

Reject Bedrock bearer authentication and unapproved endpoint overrides for this runtime.
These would change the credential or data destination contract.
Do not accept a client-supplied endpoint or model ARN from another account.
Credential refresh uses the SDK provider; never copy resolved temporary keys into a permanent client option.

| Setting or operation | Bedrock behavior |
| --- | --- |
| Shared instance or space Cursor key | Ignored; never decrypted, checked, or used as fallback |
| Personal Cursor key | Ignored, even when `personalKeysAllowed` is true |
| `CURSOR_API_KEY` | Ignored |
| `personalKeysAllowed` | Applies only to Cursor; does not enable or disable Bedrock |
| Missing `FOLIO_SECRET` | Does not block Bedrock inference; other app features can still require the secret |
| Add/check Cursor key or choose Cursor model | Hidden in Bedrock UI; direct mutation/check requests fail before contacting Cursor |
| Delete stored Cursor key | Existing owner/admin deletion remains available; it makes no external request |
| Switch back to Cursor | Requires explicit instance selection; retained keys follow the existing policy |

Retain encrypted Cursor keys and preferences until their owners delete them.
Selecting Bedrock does not authorize deletion of live credentials.
There is no provider fallback when credentials, IAM, model access, or capacity fail.
Off ignores every stored key and AWS credential.

The onboarding AI-off action must set `runtime=off`.
Deleting shared keys and disabling personal keys no longer suffices.
The UI must distinguish **Off** from **Amazon Bedrock unavailable**.

## Model catalog and observed access

Read-only AWS checks ran on 2026-10-27 with `AWS_PROFILE=test` in `eu-west-1`.
An STS equality check confirmed that the profile account matches the intended deployment account.
All commands below exited 0. No inference request ran.
No model access request, agreement, subscription, or AWS setting changed.

```sh
AWS_PROFILE=test aws bedrock list-foundation-models --region eu-west-1 --by-provider anthropic \
  --query 'modelSummaries[].{id:modelId,name:modelName,status:modelLifecycle.status,stream:responseStreamingSupported,inference:inferenceTypesSupported}' --output json
AWS_PROFILE=test aws bedrock list-inference-profiles --region eu-west-1 \
  --query "inferenceProfileSummaries[?contains(inferenceProfileId, 'anthropic')].[inferenceProfileId,status]" \
  --output text --cli-connect-timeout 10 --cli-read-timeout 20
AWS_PROFILE=test aws bedrock get-foundation-model-availability --region eu-west-1 \
  --model-id anthropic.claude-sonnet-4-6 --output json --cli-connect-timeout 10 --cli-read-timeout 20
AWS_PROFILE=test aws bedrock get-inference-profile --region eu-west-1 \
  --inference-profile-identifier eu.anthropic.claude-sonnet-4-6 \
  --query '{id:inferenceProfileId,status:status,models:models[].modelArn}' \
  --output json --cli-connect-timeout 10 --cli-read-timeout 20
AWS_PROFILE=test aws bedrock get-model-invocation-logging-configuration --region eu-west-1 \
  --query 'loggingConfig.{textDataDeliveryEnabled:textDataDeliveryEnabled,hasS3:s3Config!=`null`,hasCloudWatch:cloudWatchConfig!=`null`}' \
  --output json --cli-connect-timeout 10 --cli-read-timeout 20
```

The listings use output projections to omit unrelated models and metadata.
The foundation listing reports streaming and inference-profile support for all entries below.
Profile visibility is a catalog result, not proof of invocation rights.

| Claude model | Foundation status | EU profile observed from `eu-west-1` |
| --- | --- | --- |
| Haiku 4.5 | ACTIVE | `eu.anthropic.claude-haiku-4-5-20251001-v1:0` |
| Sonnet 4.5 | LEGACY | `eu.anthropic.claude-sonnet-4-5-20250929-v1:0` |
| Sonnet 4.6 | ACTIVE | `eu.anthropic.claude-sonnet-4-6` |
| Opus 4.5 | ACTIVE | `eu.anthropic.claude-opus-4-5-20251101-v1:0` |
| Opus 4.6 | ACTIVE | `eu.anthropic.claude-opus-4-6-v1` |
| Opus 4.7 | ACTIVE | `eu.anthropic.claude-opus-4-7` |
| Opus 4.8 | ACTIVE | `eu.anthropic.claude-opus-4-8` |
| Sonnet 5 | ACTIVE | `eu.anthropic.claude-sonnet-5` |
| Opus 5 | ACTIVE | `eu.anthropic.claude-opus-5` |
| Sonnet 5.5 | ACTIVE | `eu.anthropic.claude-sonnet-5-5` |
| Haiku 5.5 | ACTIVE | `eu.anthropic.claude-haiku-5-5` |
| Opus 5.5 | ACTIVE | `eu.anthropic.claude-opus-5-5` |
| Fable 5 | ACTIVE | None; `global.anthropic.claude-fable-5` observed |
| Fable 5.1 | ACTIVE | None; `global.anthropic.claude-fable-5-1` observed |

The profile list also contains EU Claude 3 Sonnet and Haiku, plus global Claude profiles.
These are not recommended for the first layer.
Do not substitute a global profile if an EU profile fails.

The Sonnet 4.6 availability result reports `AUTHORIZED`.
Agreement, entitlement, and region availability each report `AVAILABLE`.
See [the availability API fields](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_GetFoundationModelAvailability.html).
Access for other listed models was not checked.
The pod role's effective invocation permission and streaming behavior remain unverified.

Recommend `bedrockModelId=eu.anthropic.claude-sonnet-4-6` for the first layer.
It has observed account access and precedes the documented new retention behavior.
This is a conservative starting point, not a measured quality or cost claim.
No `auto` alias, automatic upgrade, or automatic region/model substitution applies.

The selected profile reports six destination regions:
`eu-west-1`, `eu-west-3`, `eu-central-1`, `eu-north-1`, `eu-south-1`, and `eu-south-2`.
EU geographic profiles can process outside the source region.
Global profiles can process worldwide.
See [cross-region inference](https://docs.aws.amazon.com/bedrock/latest/userguide/cross-region-inference.html).
Ireland-only processing is not established by this design. See D2.

## Infrastructure and data handling

The inspected pod-identity source defines the existing service-account association
and a file-store policy. That file contains no Bedrock grant.
This is source evidence, not a complete effective-IAM audit of the deployed role.
Infrastructure changes require separate operator approval and an exact reviewed plan.

### Proposed IAM contract

Grant `bedrock:InvokeModelWithResponseStream` for the selected profile and all its
destination foundation-model ARNs. `ConverseStream` uses that IAM action.
There is no `bedrock:ConverseStream` IAM action to grant.
Grant `bedrock:InvokeModel` only if an approved non-streaming operation needs it.
The first layer uses streaming for every model request and needs no non-streaming fallback.
See [ConverseStream permissions](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_ConverseStream.html).

The resource set for the recommended model is:

- `arn:aws:bedrock:eu-west-1:<account-id>:inference-profile/eu.anthropic.claude-sonnet-4-6`.
- `arn:aws:bedrock:<destination-region>::foundation-model/anthropic.claude-sonnet-4-6`, expanded once for each of the six regions.

Constrain foundation-model grants with `bedrock:InferenceProfileArn` equal to the approved profile ARN.
Use exact ARNs, not all models or all regions.
Applicable SCPs must permit every profile destination.
See [profile IAM prerequisites](https://docs.aws.amazon.com/bedrock/latest/userguide/inference-profiles-prereq.html).

The first layer needs no catalog list permission in the pod.
An operator can inspect profiles outside the app, as this task did.
If an admin readiness probe reads profile metadata, grant only `bedrock:GetInferenceProfile` on that profile.
A future catalog UI needs separate read permissions.
Do not grant marketplace subscription, model-access request, profile creation, AgentCore,
Bedrock Agents, retention-policy writes, logging-policy writes, or general Bedrock administration.

### Network

The supplied deployment context says public TCP 443 egress already exists.
Direct inference uses TLS to `bedrock-runtime.eu-west-1.amazonaws.com:443`.
No new broad public egress rule is proposed.
Retain DNS and the existing database, Redis, and file-store paths.

Verify Pod Identity agent access separately: its link-local HTTP endpoint uses TCP 80.
Public TCP 443 permission does not prove that credential retrieval works.
Only add a narrow link-local rule if the cluster's network enforcement requires it.
The node agent's EKS Auth access is a cluster prerequisite, not an app permission grant.

A Bedrock Runtime VPC endpoint with private DNS is a separate operator option.
It changes routing, endpoint policy, and security-group requirements.
The first layer does not require one. No live NetworkPolicy was inspected or changed.
Public TLS does not itself provide an exclusive AWS egress allowlist.

### What stays private

Bedrock processes prompts in AWS service-owned model deployment accounts.
It does not run the model inside the customer's own account.
Model providers cannot access those accounts or their prompts and completions.
See [AWS data protection](https://docs.aws.amazon.com/bedrock/latest/userguide/data-protection.html).
Thus, “stays in our account” is too strong; “processed by AWS under our account's controls” is accurate.

AWS's ConverseStream reference says supplied content is not stored for inference.
That statement must be read with the current model-specific retention rules.
AWS documents unchanged retention for Claude models released before Fable 5.
Fable 5 and Fable 5.1 require retention and possible AWS human review.
They are excluded from the first layer.
See [data retention](https://docs.aws.amazon.com/bedrock/latest/userguide/data-retention.html)
and [abuse detection](https://docs.aws.amazon.com/bedrock/latest/userguide/abuse-detection.html).
Do not promise unconditional zero retention for arbitrary future models.
No image input or output is proposed in this layer.

Invocation logging is disabled by default and can retain full inputs and outputs when enabled.
The read-only logging lookup returned no configuration in `eu-west-1`.
That observation does not establish policy in every destination region or future configuration.
See [invocation logging](https://docs.aws.amazon.com/bedrock/latest/userguide/model-invocation-logging.html).
Any logging or retention-policy change needs its own approval.

Sotai still retains conversations, partial run text, feedback, and unanswered reports in Postgres.
Existing admin analytics access rules still apply.
No new external telemetry, prompt tracing, request-body logs, or SDK transcript store is proposed.
Store only safe error categories and opaque request IDs in operational logs.
Never attach page text, tool arguments, prompts, credentials, or guest tokens to request metadata.

## Streaming, limits, and errors

| Current Cursor behavior | Proposed Bedrock behavior |
| --- | --- |
| POST returns a server-job ID | Keep the same run manager and admission response |
| Text callbacks feed the delta batcher | Map text blocks to the same callback; never stream tool JSON or hidden reasoning as answer text |
| Tool and thinking status | Map tool starts and reasoning activity to status; discard hidden reasoning from UI and logs |
| NDJSON sequence replay and 15-second pings | Keep unchanged; HTTP disconnect only unsubscribes |
| Progress persists at most once per five seconds | Keep unchanged, with personal-write fences |
| One active run per conversation | Keep unchanged; retain the one-replica deployment constraint |
| Ask total deadline 300 seconds; Agent 1,800 seconds | Use the same defaults as provider-neutral budgets |
| Idle deadline 600 seconds | Preserve the default; reset on real model/tool activity, not subscriber pings |
| Cursor timers start before `send` | Bedrock total deadline starts before credentials/context/setup and includes tools, retries, and cleanup |
| Stop cancels and waits for terminal state | Abort SDK requests, stop scheduling tools, suppress late completion, and settle within a bounded cleanup period |
| Close operations have five-second caps | Close transport/stream handles and timers with the same cleanup ceiling |
| Cancelled partial answer can be saved | Keep cancelled status and `stopped`; never label that answer complete |
| Provider failure keeps partial run text | Keep error status and no completed assistant message |
| Restart marks running jobs error | Keep recovery; do not rerun writes or resume inference automatically |
| Answers, ratings, surveys, unanswered questions | Keep existing storage and SQL access scopes |

The deadline must cover slow credential resolution and a tool that never returns.
If a tool ignores cancellation, detach its late result from the settled run.
Its write may already have committed. Do not report that Stop rolled it back.
User removal keeps the stronger existing suppression and personal-write fences.

Proposed first-layer limits: 24 model requests, 64 tool calls, 4,096 output tokens per request,
and 32,768 output tokens per run. The existing deadlines remain additional limits.
Cap each tool-argument JSON block at 256 KiB and each outbound serialized request at 1 MiB.
These are proposed product budgets, not AWS model limits. See D5.
Before each request, reserve its full `maxTokens` against the remaining run budget.
Reconcile that reservation only with valid final usage metadata.
If usage is missing, keep the full reservation. Missing usage cannot grant more requests.
Preserve opaque reasoning blocks only as required for the current turn's next model request.
Never emit or persist hidden reasoning as answer text, analytics, or logs.
On a limit breach, fail visibly; do not return a truncated success or switch models.
Check before the next request or tool, including before the first call.
An oversized first `.agent` page can exceed its nominal context cap today;
the outbound-request limit must still refuse safely without silent rule omission.

Use provider-neutral timeout names when the runtime boundary is implemented.
Remove the old Cursor-only timeout names in the same change, updating deployment configuration explicitly.
Keep Cursor's credential and SDK-specific environment names where they still describe Cursor.
No environment-name compatibility layer is proposed.

For the first layer, set AWS SDK request attempts to one.
Throttling and transient failures end the run with a retryable error category.
The user can start a new turn. No automatic tool or turn retry applies.
Later request-only retries need a separate budget and proof against duplicate writes.

| Failure | Client result | Safe operational category |
| --- | --- | --- |
| Off or invalid selection | Refused before start | disabled or configuration |
| Missing/expired credentials | Unavailable or run error | credentials |
| IAM, agreement, entitlement, or profile denial | Unavailable or run error; no access request | access_denied |
| Throttle, quota, or capacity | Run error; no fallback | throttled or unavailable |
| Malformed response, partial stream, missing stop, empty final answer | Run error with partial run text retained | protocol or stream |
| Token, tool, request, total, or idle limit | Run error with explicit limit reason | limit or timeout |
| Explicit Stop or policy shutdown | Cancelled and `stopped` | cancelled |

The existing public event code is `ASSISTANT_PROVIDER_FAILED`.
Keep it in the first layer; add bounded safe reason categories through the shared contract
where the UI needs a useful diagnosis. Never return the raw AWS exception message.
Unknown errors use a safe generic category.
Token usage is useful run metadata, not a claimed currency cost.
Admin analytics must record runtime/model provenance without widening transcript access.

## Layered implementation plan

These layers are planned, not implemented. Each layer ends with an end-to-end acceptance receipt.
The design author does not write the acceptance tests.

1. **Freeze the contract and independent checks.** Resolve D1–D5. Write the shared runtime/settings contract and accepted ADR.
   An independent author derives checks from the failure list before product implementation.
   Specify the public routes, history behavior, budgets, and error categories in that contract.
2. **Deliver the smallest complete path.** Add the instance selector, explicit Off state, forward migration, shared context/tools boundary,
   and one Bedrock Ask turn with `sotai_read_page`, streamed text, Stop, job persistence, and safe errors.
   Use the approved EU model and default credential chain. Keep all Bedrock entry points governed by Off.
   Do not expose Bedrock Agent or public starts until their checks pass; return an explicit unsupported-mode response.
3. **Complete the current assistant surface.** Enable the remaining filtered read tools, shipped skills, unanswered reports, and Agent writes.
   Verify current per-tool access, write conflicts, cancellation during tools, and user-removal races.
   Enable public Ask only with guest-token, rate-limit, public-page, and analytics checks.
4. **Approve and validate deployment.** The infrastructure owner reviews exact IAM resources and EU processing destinations.
   Validate the built container, Pod Identity refresh, streaming, cancellation, and credential failures in an approved disposable deployment.
   Run the relevant existing suites, `npm run typecheck` using `tsrs`, and `npm run build`.
   Save browser/container receipts and remove disposable data. Update handoff and changelog in the implementation task.

Pure selection and budget decisions are candidates for Bend proofs and native differential checks.
Cancellation, Off/admission order, terminal state races, and removal interleavings need TLA+.
Bind those models to actual code constants and the verification skill's sync commit.
No proof, test pass, live inference, or deployment acceptance is claimed here.

## Decisions for the operator

All choices below remain open. Recommendations do not authorize implementation or AWS changes.

| ID | Choice | Recommended option first | Other option and effect |
| --- | --- | --- | --- |
| D1 | Who selects the runtime, and what happens at rollout? | Instance-admin selection; new and target instances start Off; explicitly select Bedrock after deployment acceptance | Deployment-only selection reduces admin flexibility; preserving existing Cursor activation needs an approved per-instance migration |
| D2 | Where may inference run? | Approve the six EU destinations of `eu.anthropic.claude-sonnet-4-6` | Require Ireland only; first confirm an in-region model/capacity path, then revise IAM and model choice. Global profiles broaden processing geography |
| D3 | Which runtime library? | AWS SDK ConverseStream with the shared in-process MCP handle | Direct Vercel AI SDK adds loop utilities; Claude Agent SDK adds coding-agent session and permissions machinery |
| D4 | What history may reach Bedrock? | Start a new conversation on provider change; refresh context each turn without automatic old answer/tool replay | Full multi-turn recall needs durable provenance and a reviewed reauthorization design; text-only replay can resend revoked page content |
| D5 | Which limits apply? | Approve the proposed request, tool, token, byte, and deadline budgets; no automatic retries | Choose different explicit budgets before acceptance checks are frozen |

The operator must also approve the concrete pod-role IAM plan and any required
network change before deployment. This task prepares neither an apply nor a cutover.

## Operator decisions, 2026-10-27

- D1, D3, D5: accepted as recommended.
- D2: the six EU destinations of the `eu.anthropic.*` profile.
- Model: `eu.anthropic.claude-haiku-5-5`, not Sonnet 4.6. Read-only checks on
  2026-10-27: foundation model ACTIVE, `authorizationStatus` AUTHORIZED, profile
  ACTIVE with the same six destinations. The IAM grant names this profile and
  its six `anthropic.claude-haiku-5-5` foundation-model ARNs.
- Retention: AWS lists only Claude Fable 5 and 5.1 as requiring `aws_review`
  ([data retention](https://docs.aws.amazon.com/bedrock/latest/userguide/data-retention.html)).
  The control plane shows no per-model retention signal, so whether Haiku 5.5
  allows `none` is unverified. Layer 4 checks it before Bedrock is selected.
- D4: layer 1 sends a fresh context each turn, with no replay of old answers or
  tool results. The operator wants a later layer to add conversation memory
  with forget: remembered items keep the pages they came from, and an item is
  dropped when the user forgets it or loses access to a source page. That layer
  needs its own design and is not part of layers 1 to 4.
