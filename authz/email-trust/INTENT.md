# Local email proof decision

Status: native interface for independent formalization, 2026-11-10.
Topic: [[effect-folio-sharing]]. Contract: ADR 0036, D5/D6 amendment.
This file does not freeze a model or claim a proof.

## Pure unit

`server/authorization/emailTrustDecision.pure.ts` is included in the existing
closed `tsconfig.sharing-pure.json` compile budget. It reads no clock or I/O.

`emailTrustDecision(EmailTrustInput): boolean` decides whether one account's
positive local proof permits exact email resolution. The shell supplies the
database clock in epoch milliseconds, the current account binding, its proof,
the current tenant allowlist and whether the user has a Microsoft binding.

- No proof means false.
- Account id, user id, binding revision and case-insensitive exact canonical
  email must match the current binding for either source.
- `pinned_invite` needs a current password credential, no Microsoft binding,
  and retained nonempty invitation and inviter ids. Its timestamp has no age
  limit. Only the trusted admission or approved backfill writer creates it.
- `entra_graph` needs a current Microsoft provider, a stored allowed tenant,
  that same proof tenant and object id, a canonical mail/UPN match, and the
  exact canonical email domain. Age must be in `[0, 86400000]` milliseconds.
  Exactly 24 hours is true; 24 hours plus one millisecond and a future time
  are false. A stale password proof cannot qualify a converted account.
- A positive pinned and a positive Microsoft control must return true.
- The shell still checks the target and current issuer authority first and
  applies the existing kernel recipient rules. This decision creates no grant.

`graphEmailMatch` constructs the matched attribute/value/domain from a
successful own-tenant Graph object/domain read. Object id must match. Only an
exact complete domain with `isVerified:true` qualifies. Canonical mail or UPN
may match; aliases, inferred parent domains and substring matches may not.

`pinnedBackfillDecision` needs a current password account, admission, no system
flag, a FirstSignIn invitation's inviter and an accepted pinned invite with
the same inviter and exact case-insensitive current email. The shell joins
authorization ids to native user ids and selects the matching historical
records. Genesis alone and cascade-deleted invitation rows cannot qualify.

`mayPublishEmailProof` requires equality of the captured and current binding
revision and refresh generation. Model the ordering below with Quint as well
as this pure equality decision with Bend.

## Refresh ordering for independent Quint/TLC binding

Each account has a binding revision and monotonic refresh generation. A begin
step advances the generation and captures the current binding and database
observation-start time. It does not renew or erase existing evidence.

Graph reads run outside the authorization queue. Publication takes a new short
authorization transaction. It checks both markers and the exact binding.
Successful evidence replaces the positive row. Failure or a negative result
deletes it while keeping the ordering markers. A stale completion does neither.

Identity changes erase incompatible evidence and advance both markers in the
same transaction. Account deletion erases the row and the markers. A new
account cannot inherit an older account's result. A timed-out attempt cannot
later publish success. A newer failed refresh defeats an older held success.

Microsoft sign-in commits authTransaction before refresh begins. Its Graph
work has one three-second budget and no Retry-After wait. It publishes in a
new short transaction. Failure leaves sign-in successful with no positive
proof. Startup and scheduled sync refresh existing bindings, including users
who never signed in. A zero interval starts no schedule.

Sync captures evidence before account writes and also checks its existing
run-generation fence at publication. A newly provisioned or converted binding
can publish its prefetched evidence in the creating item's transaction. A
profile email change invalidates the previous identity before such publication.
An unchanged binding publishes only against its original capture markers.

A71 needs independent Bend definitions, cross-family proofs and differential
cases, plus the Quint/TLC model, native trace replay and a planted stale-result
mutant. The implementation author does not write those gate assertions.
