# Email-trust candidate specification

Status: **candidate for cross-family review**, 2026-11-10. Not approved,
not frozen, not proven, and not a binding oracle. The operator approves the
freeze after the parent's Claude review. No existing authorization kernel,
law, proof, or tag is changed by this packet.

The policy source is ADR 0036, D5/D6: “Microsoft/Entra verification”, “Native
proof storage and refresh ordering”, “Password admission evidence”, and
“Implementation and independent verification boundary”. `INTENT.md` names
the native public interfaces; the ADR supplies the policy. The definitions
are an independent formalization, not a transcription of the native unit.

## Definitions and interface encoding

`Kernel.bend` imports only Base. All definitions are pure and terminating.
It models one current binding and its local proof, not authorization state
or a sequence of refresh operations. No reachable-state premise is needed:
there is no state transition in this kernel.

| Definition | Meaning / native interface |
| --- | --- |
| `Binding` | Account id, user id, provider, object id, optional stored tenant, canonical email, binding revision. |
| `Proof` | Account/user/email/revision binding, observation time, and typed source-specific evidence. |
| `Input` | Binding, optional proof, current tenant allowlist, database time, and whether the person has a Microsoft binding. |
| `email_trust` | `emailTrustDecision`: eligibility for exact email resolution; false takes the existing `no such user` path. It grants no role. |
| `email_domain` | Extracts the complete domain from an email containing exactly one `@` and a nonempty local part. No suffix, parent-domain or wildcard inference. |
| `source_trust` | Pinned provenance requires password provider, no Microsoft binding and both nonempty provenance ids. Graph evidence requires Microsoft provider, current allowed stored tenant, exact object/value/domain, a nonempty full email domain, and fresh observation. |
| `graph_match` | `graphEmailMatch`: an exact Graph object plus an exact verified domain and matching mail or UPN yields the matched attribute/value/domain. Mail is selected first if both match. Missing user, unverified/wrong domain, or aliases alone yield no match. |
| `fresh` | Observation must not be in the future; elapsed time is at most 86,400,000 ms, inclusive. |
| `pinned_backfill` | `pinnedBackfillDecision`: current eligible password account, admitted human, genuine invitation event, and accepted nonempty pinned invitation with matching inviter and email. |
| `may_publish` | `mayPublishEmailProof`: both captured binding revision and refresh generation must still match. This alone proves no concurrent protocol. |

Identity ids and revisions are opaque **case-sensitive strings**, not hashes
or numeric aliases. Provider strings map to `Password`, `Microsoft`, or
`Other`; a missing tenant maps to `None`. Missing proof, Graph user, Graph
attribute value, invitation, or event inviter maps to `None`. Empty strings
remain empty strings. Each native proof source maps to its own constructor;
mail and UPN map to different `Attribute` constructors.

Email fields, matched mail/UPN values, and domain names enter as canonical
strings, obtained by ECMAScript `toLowerCase()` with **no trimming**. The
future harness must canonicalize independently and must test mixed case,
whitespace and non-ASCII inputs. Account/user ids, tenant ids, binding object
ids, revisions, invitation ids, and inviter ids are not case-folded. Only the Graph
response's object id is lowercased before it enters `GraphUser`; the binding and proof object ids remain case-sensitive. The Graph result's value
is canonical here: a future native comparison must canonicalize that value,
while comparing attribute and domain independently. These are the parent's explicit binding instructions for the later differential
test: fold email, value and domain case-insensitively; lowercase only the
Graph user id; preserve other identity strings. The harness must not reuse
native policy helpers.

Time is `Nat`, in integral database epoch milliseconds. This represents
nonnegative finite timestamps exactly without unary timestamp subtraction
in the harness. The later harness must assert non-negative integer milliseconds before
encoding. Negative, fractional, NaN and infinite JavaScript numbers are
outside this input domain. Generation and revision
are equality tokens: their ordering is the shell/protocol's responsibility.

`pinned_backfill` receives an eligible-current-password predicate. The shell
must establish that it is not Microsoft-bound or removed and must join the
native/authz ids to the genuine SignIn-actor FirstSignIn event and retained
accepted invitation. The model checks the supplied joined records, not the
truth of SQL provenance. Likewise, Graph/domain reads must already come
from the binding's own tenant; a caller-supplied proof is never evidence.

The model does not promise successful lookup for system, removed or
unadmitted users. Existing recipient validation and sharing authority checks
still apply outside this pure classifier. A false result is masked by the
shell. A Boolean model cannot prove wire text, timing class, SQL joins,
transaction rollback, consent, network budgets, or absence of Graph calls.

## Laws and ADR coverage

Each claim is intentionally open in `LAWS.bend`. The law list is stable only
after review and operator approval; no `PROOF.bend` exists in this candidate.
The four general email-source laws quantify over arbitrary identities,
providers, tenants,
source fields and times. Together with identity mismatch and absence they
supply general necessary conditions and positive progress, beyond the
concrete boundary witnesses. A deny-all implementation fails progress.

| ADR requirement | Candidate laws |
| --- | --- |
| Absent or mismatched local evidence has the unknown-email outcome | `missing_proof_is_masked`, `identity_mismatch_is_masked` |
| Current Microsoft provider and own currently allowed tenant | `graph_requires_microsoft`, `graph_requires_stored_tenant`, `graph_requires_allowed_tenant`, `graph_rejects_other_tenant` |
| Inclusive maximum age; future evidence fails | `graph_accepts_exactly_24_hours`, `graph_rejects_24_hours_plus_one_ms`, `graph_rejects_future_proof`, `graph_positive_progress` |
| Exact object, canonical value, complete domain | `graph_rejects_wrong_object`, `graph_rejects_wrong_value`, `graph_rejects_wrong_domain`, `graph_rejects_empty_email_domain` |
| Pinned provenance has no age limit; Microsoft conversion cannot bypass Graph | `pinned_positive_without_expiry`, `pinned_cannot_bypass_microsoft_binding`, `pinned_requires_password_provider`, `pinned_requires_invite_id`, `pinned_requires_inviter_id` |
| Mail and UPN both qualify; aliases and other/unverified domains do not | `graph_match_soundness`, `graph_match_progress`, `graph_match_missing_user` (all bindings, users and domain lists; mail-first selection is explicit) |
| Publication requires both current fences | `publication_requires_both_fences`, `publication_positive_progress` |
| Backfill requires current eligibility and both genuine matching records | `backfill_positive_progress`, `any_eligible_backfill_progresses`, `backfill_requires_both_records`, `backfill_requires_current_eligible_account`, `backfill_rejects_unaccepted_or_unpinned_or_mismatched` |
| General source soundness and positive progress | `any_pinned_success_requires_provenance`, `any_eligible_pinned_account_progresses`, `any_graph_success_requires_current_evidence`, `any_eligible_graph_account_progresses` |

## Revision after cross-family review

The review of `3c1aa219` requested changes. This candidate now requires a
nonempty full email domain for Graph trust; both general Graph source laws
include that fact, and `graph_rejects_empty_email_domain` rejects every
empty-domain Graph input. Pinned evidence remains independent of domain age
or Graph validity.

The five example-specific Graph matching laws were replaced by three general
laws. `graph_match_soundness` constrains every successful result: same object,
exact nonempty complete domain, verified membership, exact email value, and
the selected attribute's match. A UPN result also requires that mail did not
match. `graph_match_progress` yields the exact `Some{Match{...}}` result when
those conditions hold. `graph_match_missing_user` covers every binding and
domain list with absent Graph user. The requirements helper states these
facts independently; it does not call `graph_match`.

`any_eligible_backfill_progresses` quantifies over all eligible account flags,
inviter strings, emails and accepted status. It complements the general
negative backfill laws and the concrete positive control. There are still
33 claims: five Graph matching examples were replaced by three general
claims, and the empty-domain and general backfill claims were added.

The 49 closed cases retain the original 23 and add: absent stored tenant;
unallowed tenant; Password/Graph, Microsoft/pinned and Other/both source
pairs; each account/user/email/revision mismatch; empty inviter; `alex@`
domain extraction and matching empty-domain Graph proof; nine individually
isolated backfill refusals; Graph mail, UPN, mail-first tie and missing user.

## Questions for the reviewer and operator

1. Confirm the revised formalization against the ADR. The parent has now
   specified the later harness encoding: case-fold email/value/domain,
   lowercase only Graph user id, and assert non-negative integer milliseconds.
   Canonicalization remains an explicit seam to exercise in the differential
   test; native raw matched values must be folded before output comparison.
2. Confirm the eligible-current-password backfill predicate may package the
   shell's not-Microsoft-bound/not-removed checks. Provenance authenticity,
   deterministic accepted-time/id selection and queue admission remain E2E
   obligations, not deductions from these booleans.
3. Review the native counterexample below. No native fix is part of this
   candidate revision. The parent must resolve it before the eventual native
   differential gate can pass for all modeled inputs.

## Native counterexample: empty Graph email domain

A direct read-only call to `emailTrustDecision` returned **true**, whereas
the revised candidate's closed case returns **false**:

```json
{
  "binding": {
    "accountId": "a", "userId": "u", "provider": "entra",
    "objectId": "o", "tenant": "t", "email": "alex@", "revision": "r"
  },
  "proof": {
    "accountId": "a", "userId": "u", "email": "alex@", "revision": "r",
    "checkedAt": 0, "source": "entra_graph", "objectId": "o", "tenant": "t",
    "attribute": "mail", "value": "alex@", "domain": ""
  },
  "allowedTenants": ["t"], "now": 0, "hasMicrosoft": false
}
```

The input uses non-negative integer time and matches all binding fields.
It is malformed as an email, but the revised law expressly covers empty
email domains. No native code was changed. This is a concrete probe, not a
claim of a completed differential harness or a planted-bug run.

## Candidate validation receipt

Run from the repository root, with Bend 2.0.39 on this Linux aarch64
Workspace. Only one Bend process runs at a time. No native build or benchmark
was run; the closed evaluator compiles to an ES module.

- `BEND_NO_TELEMETRY=1 bend authz/email-trust/Kernel.bend`: exit 0.
  The checker prints `ALL PROOFS CHECK` for definitions alone; this is
  **not** evidence that any candidate law is proved.
- `BEND_NO_TELEMETRY=1 bend authz/email-trust/LAWS.bend`: exit 1,
  `33 TODOs found`. These are the 33 intentionally open claims, with no
  additional syntax/type errors reported. This is not a proof-gate pass.
- `node authz/email-trust/scripts/check-closed.mjs`: exit 0,
  `49 CLOSED CASES PASS`. It evaluates the 49 boundary/source/backfill/fence/
  domain and Graph matching controls against the candidate only. It is not a native differential test
  or a substitute for universally quantified proofs.
- An initial interpreter run of the closed evaluator was interrupted (130)
  because normalizing large unary timestamp values is unsuitable. The
  committed runner compiles to JavaScript instead. The initial JS runner
  expected a constructor object rather than the compiler's native Boolean;
  that runner check was corrected and the committed runner passed.

The direct native counterexample probe exited 0 and printed native `true`,
candidate `false`. `git diff --check` also exited 0.

A71 remains TODO. No bug was planted and no native code was edited. The
parent arranges Claude review, resolves questions with the operator, and
obtains freeze approval before any proof or native binding work. Quint/TLC,
trace replay and the stale-completion mutant remain separate obligations.
