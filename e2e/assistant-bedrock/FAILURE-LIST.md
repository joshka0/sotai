# Failure-list mapping

The design failure IDs stay unchanged. A suffix identifies a distinct executable
scenario. Each in-scope row has a primary HTTP gate owner. The notes state the
part of a broader row that layers 1 and 2 exercise. Passing these checks does not
certify the unexercised layer 3 or 4 behavior.

| Design ID | Gate owner or exclusion | Layer 1/2 boundary |
| --- | --- | --- |
| P01 | P01 | A fresh instance has usable AWS credentials |
| P02 | P02 | Poisoned stored keys and environment key. Public Off refusal also has owner S15. |
| P03 | P03 | A stale tab calls either signed-in start endpoint after Off |
| P04 | P04 | Onboarding AI-off uses the existing admin runtime route (D1 and ADR 0016). |
| P05 | P05 | HTTP admission/Off ordering. Exhaustive interleavings still require the implementation TLA+ proof. |
| P06 | P06 | A run streams while the admin selects Off |
| P07 | P07 | Slow terminal database update forces the bounded shutdown-failure path. |
| P08 | P08 | The admin changes runtime during a run |
| P09 | P09 | Same supported model saved while active; distinct supported-model change awaits layer 4 approval. |
| P10 | P10 | Body names a provider/model/region/endpoint, or contains unknown fields |
| P11 | P11 | Real cookie, PAT and OAuth identities, each with a positive control. |
| P12 | P12 | Demo caller changes runtime or starts forbidden assistant work |
| P13 | P13 | Stored runtime column made unreadable during boot. Unknown-value DB constraint and audit failures need the implementation review. |
| P14 | P14 | Settings/model/check routes execute while Off or Bedrock is selected |
| P15 | P15 | Bedrock fails and a Cursor key is available |
| P16 | P16 | Stored personal keys are allowed or deleted under Bedrock |
| A01 | A01 | Unknown or inaccessible space/page supplied at admission |
| A02 | A02 | Page belongs to another space; page supplied without space; synthetic directory ID |
| A03 | A03 | Existing conversation ID belongs to another user |
| A04 | A04 | Instance admin asks about a private space without membership |
| A05 | A05 | Viewer or Ask model forges a write-tool call |
| A06 | OUT OF SCOPE: layer 3 | Agent actor lacks write access to its target |
| A07 | A07 | Only sotai_read_page, against private, restricted and missing page IDs. All other read tools stay in layer 3. |
| A08 | OUT OF SCOPE: layer 3 | Search, tree, graph, backlinks, bases, tags, tables, or properties aggregate hidden pages |
| A09 | A09 | Only sotai_read_page, revoked after provider tool discovery. |
| A10 | A10 | Owned follow-up with a different authorized space/page. |
| A11 | A11 | Ordinary page text contains provider, shell, credential, or authority instructions |
| A12 | A12 | Restricted rules; first oversized rule is owned by R12.first. Absent rules are covered by ordinary fresh-space turns. |
| A13 | A13 | Model requests `sotai_search`, `sotai_fetch`, shell, file, web, subagent, or invented tool |
| A14 | A14 | Strict argument rejection or safe MCP error both preserve the actor. |
| A15 | A15 | Concurrent runs from two users share an SDK client |
| A16 | OUT OF SCOPE: layer 3 | New MCP write tool is added later |
| A17 | OUT OF SCOPE: layer 3 | Write targets conflict with live edits or revisions |
| A18 | OUT OF SCOPE: layer 3 | Skill name is unknown or resembles a filesystem path |
| A19 | OUT OF SCOPE: layer 3 | The model submits an unanswered report outside the run context or over its cap |
| A27 | A27.* | Rule 123: an instance admin's run (granted on a space, no grant on a restricted page or another private space) receives restricted or private content through sotai_list_spaces, sotai_read_page, sotai_get_page_metadata, sotai_search_pages, sotai_list_tree, sotai_get_backlinks, sotai_list_tags, sotai_list_properties, sotai_get_graph, sotai_list_unresolved_links or sotai_table_query. Hidden and absent targets must stay indistinguishable. sotai_query_base, sotai_table_list/schema, sotai_list_orphans and sotai_resolve_url are not covered. |
| A28 | A28 | Rule 123: an instance admin's run in a granted space receives a restricted `.agent` rule page it has no grant on |
| A29 | A29 | Rule 123 positive control: an admin with a real viewer grant still gets the granted page and the granted `.agent` rule through the assistant (a kernel that refuses everything fails) |
| U01 | OUT OF SCOPE: layer 3 | Unknown, private, instance-only, or assistant-disabled public site |
| U02 | OUT OF SCOPE: layer 3 | Guest token is wrong, absent, malformed, or from another conversation/site |
| U03 | OUT OF SCOPE: layer 3 | Public model names another space or a restricted page |
| U04 | OUT OF SCOPE: layer 3 | Public model requests history, old revisions, properties, `.agent`, or templates |
| U05 | OUT OF SCOPE: layer 3 | Public caller requests Agent mode or unconfined system-user execution |
| U06 | OUT OF SCOPE: layer 3 | IP or space hourly budget is exceeded |
| U07 | OUT OF SCOPE: layer 3 | Public-site access changes during a run |
| U08 | OUT OF SCOPE: layer 3 | Public visitor row is missing or disabled |
| U09 | OUT OF SCOPE: layer 3 | A public page hint is hidden, invalid, or outside the site |
| C01 | C01 | Missing default-chain credentials. No static keys, profile or metadata source can reach AWS. |
| C02 | C02 | Pod Identity token/agent is missing, unreachable, or slow |
| C03 | C03 | Local container credential provider only; real Pod Identity is layer 4. |
| C04 | C04 | App rejects browser/stored AWS keys. Identity-source deployment validation is layer 4. |
| C05 | C05 | Production endpoint and bearer rejection, plus member body rejection in P10. |
| C06 | C06 | IAM allows listing but denies stream invocation |
| C07 | C07 | Wire access-denied and unavailable-profile responses. IAM/SCP resource validation is layer 4. |
| C08 | C08 | Local entitlement-denial response only. No AWS subscription or access request. |
| C09 | C09 | Model/profile ID is invalid, unsupported, retired, global, or from an unapproved account |
| C10 | C10 | Cursor's Claude-blocking model normalizer receives a Bedrock ID |
| C11 | C11 | Selected model lacks tools or streaming support |
| C12 | C12 | HTTP throttle/5xx and dropped stream. TLS/DNS deployment evidence is layer 4. |
| C13 | OUT OF SCOPE: layer 4 | Default logging or model retention policy changes |
| C14 | OUT OF SCOPE: layer 4 | An EU profile routes outside Ireland |
| C15 | C15 | Whole-server no-secret start can remain prerequisite RED because authentication itself requires FOLIO_SECRET. Poisoned-key independence also has owners P14/P16. |
| C16 | OUT OF SCOPE: layer 4 | The app runs in the built Linux container with projected identity files |
| L01 | L01 | Text spans many chunks or Unicode boundaries |
| L02 | L02 | Text, reasoning and sotai_read_page blocks only. Reasoning never enters answer text. It enters step events and `ai_messages.steps` in a signed-in Agent run (L02.agent), and no event or row in Ask (L02) or a public run (L02.public). |
| L03 | L03 | Tool input JSON is split, malformed, oversized, or non-object |
| L04 | L04 | Name, tool-use ID, index, or required block boundary is absent/unknown |
| L05 | L05 | Duplicate sotai_read_page IDs. Write-side effects are layer 3. |
| L06 | L06 | Several tool calls occur in one valid response |
| L07 | L07 | Actual MCP not-found/error result. Throw/no-text formats need more exposed tool types in layer 3. |
| L08 | L08 | Tool result exceeds 120,000 characters |
| L09 | L09 | EOF after partial text and after a complete pending sotai_read_page block. |
| L10 | L10 | AWS sends an exception event after HTTP 200 |
| L11 | L11 | Stream ends without valid messageStop, with an unknown stop reason, or with unresolved tools |
| L12 | L12 | Stop reason is max_tokens, content filtering, or model refusal |
| L13 | L13 | Valid final response has only whitespace or tool narration without final answer |
| L14 | OUT OF SCOPE: layer 3 | An error occurs after a tool write commits |
| L15 | OUT OF SCOPE: layer 3 | Model repeats the same write with new IDs |
| L16 | L16 | Actual SDK request schema and blocked tool dispatch; no ambient execution. |
| R01 | R01 | Immediate Stop after HTTP admission and held provider headers; credential setup is also covered by C02. |
| R02 | R02 | Abort occurs during text, between model rounds, or during retry-capable SDK work |
| R03 | R03 | Stop before tool message stop. Cancellation of an executing read is owned by R04. |
| R04 | R04 | Real sotai_read_page waits on an exclusive Postgres table lock; Stop must settle before release. |
| R05 | R05 | Completion/Stop/Off race; stream/error and deadline outcomes also have owners L09/C12/R09. |
| R06 | R06 | Stop is repeated or caller does not own the run |
| R07 | OUT OF SCOPE: layer 3 | User removal races provider deltas, tool reports, message insert, or progress write |
| R08 | R08 | Disable after first provider request, before tool and next model step. |
| R09 | R09 | Shortened idle budget, held provider, live subscriber. Default 15-second ping interval is not shortened. |
| R10 | OUT OF SCOPE: layer 3 | Long active Agent run exceeds total time while emitting progress |
| R11 | R11 | 24/25 requests, 64/65 tool calls, 4096-token request cap; total reservation is owned by R13. |
| R12 | R12 | First oversized rule and later aggregate of capped sotai_read_page results exceed one MiB. |
| R13 | R13 | Missing, duplicate and invalid usage cannot reclaim reservations. Additional contradictory provider metadata needs implementation review. |
| R14 | R14 | Release the active slot and start the next owned turn; long-duration memory measurement is layer 4. |
| R15 | R15 | Two starts race in one conversation |
| R16 | OUT OF SCOPE: layer 4 | A second app process is introduced |
| S01 | S01 | HTTP subscriber disconnect/replay/duplicate. Browser refresh trace is layer 4. |
| S02 | S02 | Terminal and interrupted jobs across a real process restart. |
| S03 | S03 | Assistant-message insert fails in the real database. Progress-write fault is a separate variant. |
| S04 | S04 | Cancelled and errored partial text, messages and run status. |
| S05 | S05 | Cursor-to-Bedrock provenance and no transcript export. Reverse Cursor execution is outside this Bedrock gate. |
| S06 | S06 | Prior answer/tool result contains content whose access is now revoked |
| S07 | S07 | Exact model/runtime/region/revision and null Cursor session persisted. |
| S08 | S08 | Settings API readiness and no Cursor-key fields. Visual UI checks remain layer 4. |
| S09 | S09 | Tool/thinking status changes while deltas are batched. Status events carry no tool arguments; step events carry the input and result for a signed-in run. |
| S10 | OUT OF SCOPE: layer 3 | Existing signed-in admin analytics access must remain scoped; full analytics extension is layer 3. |
| S11 | OUT OF SCOPE: layer 3 | Public analytics mixes with signed-in runs |
| S12 | S12 | Provider errors with private sentinels checked in events, database and server logs. |
| S13 | S13 | No external network or content in request metadata. AWS invocation logging policy is layer 4. |
| S14 | S14 | Retained ciphertext and transcript across selection. Full upgrade from a populated pre-migration deployment is layer 4. |
| S15 | S15 | Explicit Agent/public unsupported refusal, with an eligible public-site positive control. |
| S16 | S16 | Shared default English prompt/brand text. Theme and language browser matrix stays in layer 4. |

## Required later evidence

Layer 3 owns every remaining read tool, write tool, skill, unanswered report,
public identity and analytics scope. Layer 4 owns approved IAM resources,
destinations, retention, invocation logging, real Pod Identity and built-container
proof. Browser settings, streaming, Stop, unavailable-state and reconnect traces
also remain required before a release. Bend and TLA+ proof are implementation
evidence; this independent HTTP gate contains no product proof model.

Every layer 1/2 case must be RED or PREREQUISITE-RED on the untouched baseline.
A HARNESS_ERROR invalidates that baseline.

## Layer 3 owners

The earlier table records layer 1/2 scope. These owners extend it without
removing its checks. Formal and deployment exclusions still apply.

| New owner | Extended failure rows | Observable |
| --- | --- | --- |
| A20.ask/agent | A16, A20 | Names and schemas equal the nonempty real Cursor adapter capture. |
| A21.* | A07, A08, A21, A22 | Fifteen remaining MCP reads; visible control, hidden/absent equivalence and aggregate filtering. |
| A09.layer3 | A09 | Metadata read rechecks access after discovery. |
| A25.* | A18, A25 | All six shipped skills, unknown names and filesystem paths. |
| A26.* | A19, A26 | Bound provenance, validation, normalized duplicates and three-report cap. |
| S18.signed-in | S10, S18 | Scoped analytics and audited transcript read. |
| A06.agent-* | A06 | Successful document write, viewer/private refusal and revoked access. |
| A17.agent-conflict | A17 | Stale base etag leaves the current body intact. |
| A23.Stop/Off/removal | R03, R07, A23 | Real database-blocked write cannot commit or continue after cancellation. |
| A24.terminal | R14, A24 | Trailing write blocks cannot outlive terminal completion. |
| L17.* | L05, L14, L17 | Duplicate IDs and provider failure after a committed write do not replay it. |
| R10.agent | R10 | Total Agent deadline while progress remains active. |
| U10.* | U02, U10 | Guest ownership on continuation/history/events/Stop and hashed storage. |
| U11.* | U03, U04, U09, U11 | Public page set, private hints, rules, tools and base refusal. |
| U07.layer3 | U07 | Public policy rechecks and history after unpublication. |
| U12.ip/space | U06, U12 | Separate hourly limits, Retry-After, no rejected-start side effects. |
| S17.public | S11, S17, S18 | Visitor and Bedrock provenance with unchanged analytics/transcript scope. |

L16 now checks the offered sotai_read_page and excludes ambient/alias tools;
A20 owns exact discovery parity for the expanded set. S15 keeps the explicit
unsupported code until each mode ships, then requires normal 202 admission.
Off remains a mandatory refusal. These transitions are coordinator-approved.

`A22.counts` also compares visible aggregate results before and after a hidden
page edit. Hidden tags, properties and backlinks must not change visible counts.

`A20.public` also compares the observed Cursor and Bedrock tool names and
schemas for the same public visitor and site. Its Cursor capture must be nonempty.
