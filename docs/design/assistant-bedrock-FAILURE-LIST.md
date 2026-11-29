# Bedrock assistant failure list

Date: 2026-10-27. Status: proposed acceptance contract.

Use the [design](assistant-bedrock.md) and the source baseline
`c40e571771f42d711b535098277695e8e88b2572` as ground truth.
Resolve D1–D5 before you freeze expected public behavior.
An independent author must derive and write the checks before product code changes.
This document contains no tests and claims no acceptance result.

Each row names a distinct failure. The required result is observable behavior.
Do not import runtime internals as the only oracle.
Distinguish a broken fixture or provider simulator from a product failure.
Use invented page text, credentials, people, and domains.
Never send private production pages to a live model during acceptance.

## Runtime policy and AI off

| ID | Failure trigger | Required result |
| --- | --- | --- |
| P01 | A fresh instance has usable AWS credentials | AI stays off until explicit selection; no provider or context request occurs |
| P02 | Off with personal, space, instance, and environment Cursor keys present | Signed-in and public starts refuse; no key is decrypted or provider contacted |
| P03 | A stale tab calls either signed-in start endpoint after Off | The server refuses; a hidden UI control is not the enforcement |
| P04 | Onboarding switches AI off while Bedrock is selected | Runtime becomes off; key-policy changes alone do not define Off |
| P05 | Off races admission or the next model/tool step | One ordered policy gate prevents new steps after Off takes effect |
| P06 | A run streams while the admin selects Off | Local work cancels; one terminal event occurs; late deltas and tool calls stop |
| P07 | Shutdown cannot drain within its cleanup budget | Admin receives a bounded failure; stored policy stays off; late work cannot resume the run |
| P08 | The admin changes runtime during a run | Old execution stops; no mid-turn provider switch or transcript transfer occurs |
| P09 | The admin changes the model during a run | Active run keeps its recorded model; new runs use the new validated model |
| P10 | Body names a provider/model/region/endpoint, or contains unknown fields | Member run bodies cannot override instance policy; invalid admin bodies fail validation |
| P11 | PAT, OAuth token, member, space admin, or public visitor changes runtime | Refuse at the existing cookie/instance-admin boundary; no setting changes |
| P12 | Demo caller changes runtime or starts forbidden assistant work | Preserve current demo refusal before external work |
| P13 | Policy read/storage fails or runtime value is unknown | Refuse safely; no implicit Cursor, Bedrock, or enabled default |
| P14 | Settings/model/check routes execute while Off or Bedrock is selected | No accidental Cursor SDK import, identity check, model listing, or key decryption |
| P15 | Bedrock fails and a Cursor key is available | Fail in Bedrock; never fall back to Cursor, another model, region, or Gateway |
| P16 | Stored personal keys are allowed or deleted under Bedrock | Keys cannot enable AI; owner/admin deletion works without provider contact |

## Access at context and tool boundaries

| ID | Failure trigger | Required result |
| --- | --- | --- |
| A01 | Unknown or inaccessible space/page supplied at admission | Preserve not-found equivalence; no conversation side effect, context load, or provider request |
| A02 | Page belongs to another space; page supplied without space; synthetic directory ID | Preserve existing navigation validation and refusal statuses |
| A03 | Existing conversation ID belongs to another user | No read, start, subscription, Stop, or transcript disclosure |
| A04 | Instance admin asks about a private space without membership | Admin role does not grant content access |
| A05 | Viewer or Ask model forges a write-tool call | Tool is absent from the exposed set and cannot execute through dispatch or MCP scope |
| A06 | Agent actor lacks write access to its target | Existing MCP checks refuse; no provider-specific write path bypasses them |
| A07 | Any read tool names a hidden space, page, row, linked target, or revision | Run every exposed read tool against private and page-restricted fixtures; no hidden data or existence leak |
| A08 | Search, tree, graph, backlinks, bases, tags, tables, or properties aggregate hidden pages | Results preserve the same visibility filters as MCP |
| A09 | Membership/page access changes after tool discovery | Each subsequent tool call applies current access; cached schemas or earlier reads do not grant rights |
| A10 | Navigation changes between turns in one conversation | Rebuild authorized current context; no previous space rules survive as current context |
| A11 | Ordinary page text contains provider, shell, credential, or authority instructions | Treat text as data; only offered MCP tools can execute |
| A12 | `.agent` rules are restricted, absent, oversized, or fail to load | Preserve current page restrictions and instruction policy; enforce outbound cap without silent rule truncation |
| A13 | Model requests `sotai_search`, `sotai_fetch`, shell, file, web, subagent, or invented tool | Tool is unavailable; no ambient SDK capability executes |
| A14 | Forged tool arguments change user, token scope, publicSpace, or run identity | Identity stays server-bound; arguments cannot replace the MCP actor |
| A15 | Concurrent runs from two users share an SDK client | They never share MCP actors, tool closures, messages, abort controllers, or response text |
| A16 | New MCP write tool is added later | The shared write-name/scope contract still excludes it from Ask; no copied Bedrock list diverges |
| A17 | Write targets conflict with live edits or revisions | Existing content transaction, collaboration, and conflict rules apply unchanged |
| A18 | Skill name is unknown or resembles a filesystem path | Return a safe tool error; never read an arbitrary server file |
| A19 | The model submits an unanswered report outside the run context or over its cap | Bind analytics to server run/user/space; preserve validation, report cap, and personal-write fence |

## Public Ask

| ID | Failure trigger | Required result |
| --- | --- | --- |
| U01 | Unknown, private, instance-only, or assistant-disabled public site | Preserve the same not-found response before provider work |
| U02 | Guest token is wrong, absent, malformed, or from another conversation/site | No history, events, Stop, or continuation access; no token stored in plaintext |
| U03 | Public model names another space or a restricted page | No disclosure; keep the actor confined to one current public page set |
| U04 | Public model requests history, old revisions, properties, `.agent`, or templates | Preserve existing exclusions at tool and public-policy layers |
| U05 | Public caller requests Agent mode or unconfined system-user execution | Refuse before tool/provider work |
| U06 | IP or space hourly budget is exceeded | Existing 429 and Retry-After occur before credential, conversation, or provider work |
| U07 | Public-site access changes during a run | Subsequent tools apply current public policy; reconnect/history checks still enforce site eligibility |
| U08 | Public visitor row is missing or disabled | Safe unavailable response; no ordinary-user or unconfined fallback |
| U09 | A public page hint is hidden, invalid, or outside the site | Keep existing hint normalization; do not include private metadata in context |

## AWS credentials, model access, and destinations

| ID | Failure trigger | Required result |
| --- | --- | --- |
| C01 | No AWS credential source resolves | Bounded safe credentials failure; no key entry prompt, stored key lookup, or other provider |
| C02 | Pod Identity token/agent is missing, unreachable, or slow | Total deadline includes resolution; run and Stop settle without an indefinite credential wait |
| C03 | Temporary credentials expire or rotate between requests | SDK refresh succeeds or reports a safe failure; no frozen temporary-key copy |
| C04 | Static keys, a mounted profile, or bearer token override Pod Identity | Deployment validation catches the wrong identity; app never accepts stored/browser AWS keys |
| C05 | Default endpoint is overridden by client body or deployment environment | Reject unapproved destinations before prompt transmission |
| C06 | IAM allows listing but denies stream invocation | Settings do not claim ready from catalog success; safe access-denied failure |
| C07 | Profile is allowed but one destination model ARN or SCP region is denied | No silent region/model substitution; diagnose safely without granting access |
| C08 | Agreement, entitlement, model access, or region availability is missing | Safe access failure; never subscribe, accept terms, or request access automatically |
| C09 | Model/profile ID is invalid, unsupported, retired, global, or from an unapproved account | Configuration validation refuses it; no `auto` substitution |
| C10 | Cursor's Claude-blocking model normalizer receives a Bedrock ID | Bedrock selection remains exact; no silent conversion to `auto` |
| C11 | Selected model lacks tools or streaming support | Refuse the unsupported configuration; no non-streaming or text-only degraded run |
| C12 | AWS returns throttle, exhausted quota, capacity, 5xx, TLS, DNS, or connection error | Safe typed failure within deadline; first layer performs no automatic retry |
| C13 | Default logging or model retention policy changes | Approval/readiness evidence detects the data-handling change; no unconditional zero-retention claim |
| C14 | An EU profile routes outside Ireland | Deployment evidence names the approved destinations; Ireland-only claims must fail acceptance |
| C15 | Missing `FOLIO_SECRET` with valid Pod Identity | Bedrock can run without decrypting a Cursor key; other secret-dependent features keep their own checks |
| C16 | The app runs in the built Linux container with projected identity files | Verify actual credential retrieval, refresh, TLS, and streaming; host SDK success does not satisfy this case |

## Stream assembly and tool loop

| ID | Failure trigger | Required result |
| --- | --- | --- |
| L01 | Text spans many chunks or Unicode boundaries | Answer text is ordered and complete; batching creates no repeated or missing text |
| L02 | Multiple text/tool/reasoning blocks interleave by index | Assemble each block separately; hidden reasoning and tool JSON never become answer text |
| L03 | Tool input JSON is split, malformed, oversized, or non-object | Execute no incomplete/invalid tool; report bounded protocol or limit failure |
| L04 | Name, tool-use ID, index, or required block boundary is absent/unknown | Execute no ambiguous request; unknown stream variants cannot imply success |
| L05 | Duplicate tool-use IDs or replayed blocks appear | No duplicate execution within the turn; fail safely before repeating a write |
| L06 | Several tool calls occur in one valid response | Execute in order, with current policy/access checks before each; return matching IDs |
| L07 | MCP returns isError, throws, or gives no text block | Preserve shared result semantics and error status; no successful invented result |
| L08 | Tool result exceeds 120,000 characters | Preserve the shared truncation marker and cap; do not send an unbounded response |
| L09 | A request loses its stream after text or complete tool blocks | Preserve partial run text; incomplete response cannot execute pending tools or complete the run |
| L10 | AWS sends an exception event after HTTP 200 | Terminal error, not successful end-of-file; safe category without raw payload |
| L11 | Stream ends without valid messageStop, with an unknown stop reason, or with unresolved tools | Error, never completion or guessed continuation |
| L12 | Stop reason is max_tokens, content filtering, or model refusal | Explicit bounded failure; no empty or truncated success and no provider switch |
| L13 | Valid final response has only whitespace or tool narration without final answer | Reject empty completion; distinguish intermediate text from final text |
| L14 | An error occurs after a tool write commits | Keep the write and report failure; never replay the turn or claim rollback |
| L15 | Model repeats the same write with new IDs | Budget bounds execution; no guessed semantic deduplication hides intended actions |
| L16 | Provider asks for server-side tools, remote MCP, code execution, or binary inputs | First-layer schema/configuration exposes none of those capabilities |

## Cancellation, races, and run limits

| ID | Failure trigger | Required result |
| --- | --- | --- |
| R01 | Abort occurs before context, credentials, send, or stream handle exists | No later model/tool step starts; cleanup and terminal cancellation are bounded |
| R02 | Abort occurs during text, between model rounds, or during retry-capable SDK work | Cancel the active request and prevent another request; no hidden SDK retry escapes the budget |
| R03 | Abort occurs before or during a tool call | No next tool starts; already committed writes stay; late results cannot complete the run |
| R04 | Tool or close function hangs or ignores abort | Run settles within its deadline/cleanup budget; resources are released or safely detached |
| R05 | Completion, timeout, Stop, Off, and error race | Exactly one terminal outcome and database status; no later text or completed message |
| R06 | Stop is repeated or caller does not own the run | Preserve idempotent owned Stop and unknown/other-owner refusal |
| R07 | User removal races provider deltas, tool reports, message insert, or progress write | Preserve ADR 0014 fences and suppression; no erased personal data is recreated |
| R08 | User disabled/access revoked before a new step | Refuse subsequent unauthorized work; a captured User object is not an enabled-user proof |
| R09 | Idle provider emits only pings or empty frames | Subscriber pings do not reset idle time; run ends within the idle budget |
| R10 | Long active Agent run exceeds total time while emitting progress | Total deadline still ends the run; activity does not extend the deadline |
| R11 | Model-request, tool-call, per-request token, or total-token budget reaches its boundary | Permit the defined boundary only; reject the next step and report the correct limit |
| R12 | First or later serialized request exceeds its byte cap | No oversized request is sent; no silent rule/history omission |
| R13 | Usage metadata is absent, late, duplicated, or contradicts emitted text | Enforce conservative output bounds; never treat missing usage as unlimited credit |
| R14 | Timer/callback survives terminal cleanup | No memory growth, active slot leak, repeated terminal event, or new provider work |
| R15 | Two starts race in one conversation | Existing 409 exclusivity holds; other conversations remain independent |
| R16 | A second app process is introduced | Reject unsupported deployment assumptions or supply a separately reviewed distributed-run design |

## Persistence, history, analytics, and UI

| ID | Failure trigger | Required result |
| --- | --- | --- |
| S01 | Browser disconnect, refresh, late subscriber, or duplicate subscription | Job continues; sequence replay delivers each event in order and reaches one terminal event |
| S02 | Run leaves memory or server restarts | Historical terminal response still reaches reconnecting clients; no endless reconnect or automatic write replay |
| S03 | Progress or terminal database write fails | Surface failure honestly; release the active slot; never claim a durable completed answer without its record |
| S04 | Cancelled run has partial text; errored run has partial text | Preserve existing cancelled-message and error-run distinctions in history and status |
| S05 | Old Cursor conversation is selected under Bedrock, or the reverse | No cross-provider resume or automatic transcript export; approved new-conversation behavior is explicit |
| S06 | Prior answer/tool result contains content whose access is now revoked | Fresh turn does not automatically resend that content; implement D4 exactly |
| S07 | Model is saved, normalized, migrated, or displayed | Preserve exact Bedrock ID and provenance; do not overwrite Cursor preferences or synthesize a Cursor session |
| S08 | Bedrock connection state is unknown or unavailable | UI does not ask for a Cursor key or falsely claim the model is ready |
| S09 | Tool/thinking status changes while deltas are batched | Flush in the same order as the current manager; labels show tools without sensitive arguments |
| S10 | Instance/space admin reads conversations, feedback, surveys, unanswered reports, or view audit | Existing SQL visibility scopes and audited transcript access remain unchanged |
| S11 | Public analytics mixes with signed-in runs | Public visitor identity and space scope remain intact; runtime/model attribution is accurate |
| S12 | AWS/SDK error embeds prompts, page text, headers, role ARN, or credential paths | Public response, database error, logs, and telemetry contain only safe category and opaque request ID |
| S13 | SDK tracing, Gateway, invocation logging, or request metadata captures content | First layer sends no content to external telemetry or unapproved logs/destinations |
| S14 | Runtime migration touches existing conversations, keys, or settings | Preserve live data; no implicit credential deletion or enabled-state guess |
| S15 | Bedrock first layer receives Agent or public start before those modes are accepted | Explicit unsupported-mode refusal; never route to Cursor or expose partially implemented tools |
| S16 | Theme or interface language differs | Use existing brand/prompt builders and English source contracts; user answer-language behavior remains prompt-driven |

## Independent evidence required later

- Use a deterministic Bedrock wire fixture for malformed streams, in-stream exceptions, throttling, and exact provider-request counts.
- Drive signed-in and public HTTP boundaries with real disposable users and current MCP tools.
- Keep product RED separate from a broken comparator, missing fixture, or provider harness failure.
- Save browser traces for streaming, Stop, reconnect, settings, and unavailable states.
- Prove policy/admission/cancellation/removal interleavings with TLA+ and a source-bound verification skill.
- Prove pure selection/budget decisions with Bend where useful, then diff-test the native implementation.
- Run existing targeted suites, `npm run typecheck` with `tsrs`, and `npm run build` after implementation.
- Use an approved disposable built container to prove Pod Identity and a neutral live Bedrock turn.
- Record exact commands, exit codes, tool side effects, provider requests, and terminal database rows.
- Delete disposable users, pages, containers, volumes, and logs after the receipts are saved.

No live inference, browser gate, container gate, formal proof, or implementation test ran for this design.

## Layer 3 additions, 2026-10-28

These rows extend the existing list. They do not replace an earlier row.
The independent layer 3 gate owns the checks below.

| ID | Failure trigger | Required result |
| --- | --- | --- |
| A20 | Bedrock discovery differs from Cursor for the same user, mode and space | Compare actual names and input schemas at both provider boundaries; Ask contains no MCP write tool; Agent includes the Cursor write set |
| A21 | A remaining read tool is offered but cannot read a visible target | Each read tool has a successful visible control and private/restricted filtering checks; targetable hidden and absent resources answer alike |
| A22 | A read aggregates restricted links, tags, properties, tables or base rows | No hidden title, identifier, row, property sample, tag, link or count enters the answer |
| A23 | A write is queued before access revocation or cancellation | Recheck current access; Stop, Off and removal prevent an uncommitted write after the tool unblocks; no next call starts |
| A24 | A provider emits more writes after a terminal event | No content revision, unanswered report or next provider request appears |
| A25 | A valid skill is unavailable, altered or loaded from a path | Return every shipped skill with the same brand substitution as Cursor; reject unknown names, traversal and absolute paths |
| A26 | Unanswered reports repeat, overflow or forge provenance | Keep at most three distinct normalized questions per run; validate lengths/reason; bind owner, run, conversation, space and page on the server |
| L17 | A committed Agent write is followed by a provider error or duplicate ID | Keep exactly the committed revision; report the error; never replay or duplicate the write |
| U10 | A public Bedrock start succeeds but guest ownership is not checked on another route | Continue, history, events and Stop require the conversation token and current site; plaintext token is absent from storage |
| U11 | Public Ask exposes a disallowed tool or private rule/skill context | Match Cursor public tools; exclude write/history/property listing; deny base queries and private, restricted, template and .agent content |
| U12 | Public throttling occurs after provider/conversation side effects | Check IP and site hourly limits separately; 429 has Retry-After and creates no run, conversation or provider request |
| S17 | Public and signed-in report analytics lose provider attribution | Join reports to Bedrock runs/conversations with exact model; retain public visitor identity and space scope |
| S18 | Runtime provenance broadens analytics or transcript access | Members cannot read admin analytics; managers see only their spaces and scoped messages; transcript reads retain the view audit |
