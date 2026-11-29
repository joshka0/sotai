# Failure-row map

Each new G/R/S row has one executable owner. Scenarios within that owner share
one active-grant control where possible. A RED at runtime selection means later
assertions were not reached. The final receipt records that distinction.

## New rows

| ID | Check | Boundary |
| --- | --- | --- |
| G01 | grants.ts G01 | Other signing key and HS256, after active-grant control. |
| G02 | grants.ts G02 | Independently signed valid control, wrong MCP audience, expired grant. |
| G03 | grants.ts G03 | Wrong subject, owned Stop, finished run; immediate 401. |
| G04 | grants.ts G04 | Real PAT write inventory; Ask hides writes and refuses a forged update. Built-ins stay grant-only. |
| G05 | grants.ts G05 | Public visible control, other-space claim, private/restricted reads, history and properties. |
| G06 | grants.ts G06 | REST and private socket refuse the grant, including with a valid cookie. Session socket control. |
| G07 | grants.ts G07 | Disabled owner; next MCP request fails and service closes; run errors. |
| G08 | grants.ts G08 | One derived Ed25519 public key, correct kid, no private fields; actual grant verifies. |
| R01 | roundtrip.ts R01 | Unreachable service, 503 and stall; bounded safe error, no retry. |
| R02 | roundtrip.ts R02 | Unknown type, malformed JSON, invalid delta, unseen done/error, reopened completed tool ID. |
| R03 | roundtrip.ts R03 | Stop closes request, forbids later scripted tool and revokes grant. |
| R04 | roundtrip.ts R04 | Text and duplicate completion after complete are ignored in events and history. |
| R05 | roundtrip.ts R05 | Concurrent people; private controls, separate grant/body/events and connection lifetime. |
| S01 | roundtrip.ts S01 | Selectable configured control, then empty URL; refusal and Off. |
| S02 | roundtrip.ts S02 | Inject stale stored cursor/bedrock; restart requires Off. Not a populated upgrade proof. |
| S03 | roundtrip.ts S03 | Every legacy key/check/model route/method is 404; SDK imports absent. |

## Runtime-neutral parity

The runtime-neutral HTTP checks in `assistant-bedrock/boundaries.ts` are shared
with the original gate. No assertion was removed. Their request counter observes
the actual selected service. Other rows use the agent protocol and real MCP.

| Bedrock row | Agent owner | Scope or limit |
| --- | --- | --- |
| P01 | P01 | Fresh Off with configured fake service and invented AWS/environment credentials. |
| P02 | P02 | Signed-in/public Off before service contact. Stored legacy-key paths are removed, not preserved. |
| P03 | P03.runs, P03.stream | Both signed-in start routes refuse stale Off starts without conversation writes. |
| P04 | P04 | Existing admin Off path. |
| P05, P06, P08 | P05 | Off closes admission, cancels active transport and suppresses later work. |
| P07 | P07 | Real terminal-write trigger forces bounded Off failure; policy remains Off. |
| P09 | OUT OF SCOPE | Per-provider model selection is removed; coordinator decision 2026-11-03. |
| P10 | P10 | Strict member/admin policy bodies. |
| P11 | P11.cookies, P11.tokens | Member, manager, anonymous, real PAT and OAuth controls. |
| P12 | P12 | Demo refusal before external work. |
| P13 | P13, S02 | Unreadable policy column and stale unknown runtime; no enabled default. |
| P14 | S03 | Legacy model/check/key routes and SDK imports must be absent. |
| P15 | P15, R01 | Service failure never selects a legacy provider. |
| P16 | OUT OF SCOPE | Personal Cursor keys and their deletion routes are removed. |
| A01 | A01 | Hidden/unknown admission equality; no conversation write or service request. |
| A02 | A02.other-space, A02.no-space, A02.directory | Existing navigation refusal statuses. |
| A03 | A03 | Other-owner history/start/events/Stop are 404. |
| A04 | A04 | Admin role grants no private-space assistant admission. |
| A05 | A05, G04 | Forged Ask update fails, hidden from discovery, content unchanged. |
| A06 | A06, A23 | Successful Agent write; viewer/private denial; cancellation during blocked write. |
| A07, A08, A21 | A07.* | Each of the 16 offered content-read tools; visible control and hidden/absent equivalence. |
| A09 | A09, U07 | Current metadata and public policy after discovery. |
| A10 | A10 | Fresh authorized navigation and removal of old current-space rules. |
| A11 | A11 | Ordinary page/tool text never becomes system instructions. |
| A12 | A12, A12.cap | Authorized/restricted/oversized rules. Absent rules occur in ordinary fresh-space turns. |
| A13 | A13 | Alias/ambient/invented tool discovery and dispatch; no external work. |
| A14 | A14 | User/scope/publicSpace/run arguments cannot replace the actor. |
| A15 | R05 | Concurrent grant, context, read authority, text and connection separation. |
| A16 | G04, A20.ask | Dynamic MCP write annotations plus frozen tool/schema parity. |
| A17 | A17 | Stale base etag preserves current content. Live collaborative editing needs browser evidence. |
| A18 | A18 | Unknown, traversal and absolute skill names. |
| A19, A26 | A19 | Invalid lengths/reason, normalized duplicates, three-report cap and observable provenance. Run ID is not exposed by analytics. |
| A20 | A20.ask, A20.agent, A20.public | Names/schemas equal the pre-change real adapter capture. No live Cursor call. |
| A22 | A07.*, A22 | Private aggregate results; hidden tag/property/graph/backlink edits cannot change visible counts. |
| A23 | A23.Stop, A23.Off, A23.removal | Real database-blocked grant write, cancellation, no late body or retained credential. |
| A24 | A24, R04 | Revoked terminal grant refuses writes/reports; trailing events are ignored. |
| A25 | A25, A18 | Six complete branded skill bodies and invalid-name refusal. |
| A27 | A27 | Admin-person positive control; all eleven existing admin reads retain grant-only content. See limits below. |
| A28, A29 | A28 | Admin viewer receives the granted rule/page and omits its restricted rule. |
| U01 | U01 | Eligible control followed by disabled/private/unknown site equivalence. |
| U02, U10 | U02, U10.stop | Guest ownership, other-site refusal, valid continuation/Stop and hashed token storage. |
| U03 | U03, G05 | Public visible read, private/restricted absent equivalence, confined space. |
| U04 | U04, G05 | History/property/write exclusions; same-site rules/templates and valid base are refused. |
| U05 | U05 | Public Agent/identity override bodies fail before service contact. |
| U06, U12 | U06.ip, U06.space | Separate hourly limits; Retry-After; no new conversation/service request. |
| U07 | U07 | Revoke after discovery; history after unpublication. |
| U08 | U08 | Disabled public visitor has no ordinary-user fallback. Missing-row deletion is not exercised. |
| U09 | U09 | Private/restricted/synthetic page hints add no metadata to service context. |
| U11 | U03, U04, U11.steps, A20.public | Public tool parity, policy and step privacy. |
| L01 | L01 | Ordered text and single-byte UTF-8 fragmentation. |
| L02 | L02, U11.steps | Structured tool/reasoning steps; no answer-text contamination or public output. |
| L03, L04, L05 | SERVICE-OWNED | Raw provider blocks, fragmented tool JSON and duplicate model tool-use IDs execute in the service. R02 owns Sotai NDJSON validation. |
| L06 | SERVICE-OWNED | The service executes its model tool loop in order. Sotai tool results and step mapping have owners L02/L07. |
| L07 | L07 | Real MCP not-found result remains an error step. Throw/no-text service behavior is not simulated. |
| L08 | L08 | Current 120000-character text cap and truncation marker. |
| L09 | L09 | Partial text observed before an intentional connection loss; terminal error. |
| L10 | L10 | Service error after HTTP 200, with private unknown field and forbidden later text. AWS framing is service-owned. |
| L11 | L11 | EOF without terminal and complete with unresolved tool step cannot imply success. |
| L12 | SERVICE-OWNED; R11.body | Model max_tokens/refusal/filter stop reasons and their limits belong to the service. |
| L13 | L13 | Empty/whitespace-only final text. Semantic narration detection is not specified in the service protocol. |
| L14, L17 | L14 | Failure after committed write preserves content and makes no retry. Duplicate model IDs are service-owned. |
| L15 | R11.tools | Authoritative run tool-call cap. The direct boundary uses reads; repeated-write budget is not separately replayed. |
| L16 | A13, R11.body | Exact protocol body and no ambient/grant-only tool escape. Provider configuration is service-owned. |
| R11 model/token parts | R11.body; SERVICE-OWNED enforcement | Sotai sends 24/4096/262144 limits; service executes model/token accounting. |

## Evidence limits

A27 repeats the eleven existing admin-read boundaries with granted controls and
hidden/absent comparisons. As in the old gate, admin-specific `sotai_query_base`,
`sotai_table_list`, `sotai_table_schema`, `sotai_list_orphans` and `sotai_resolve_url`
are outside that matrix. The member matrix covers those tools.


The public visitor is disabled through the disposable fixture database because
administrative user routes protect system users. The missing-row variant is not
created by deleting live data. S02 checks restart interpretation; it does not run
a populated old deployment through a migration.

AWS rows C, persistence/UI rows S, browser traces, built-container behavior,
formal interleavings and live service/model behavior are outside this test brief.
The new S01-S03 are selection/removal rows, not the old persistence S rows.

The initial first-request size is checked through A12.cap. Subsequent model-request
byte limits, model IDs, regions, model calls and token accounting are service-owned.
These checks do not certify the agent service's own acceptance gate.
