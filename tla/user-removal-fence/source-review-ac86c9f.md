# Bedrock layer 3 fix round 5 fence review

Reviewed product: `5e4d75332e38ee997addc4af10db506e140d68a8`.
Fix-round-5 checkpoint: `ac86c9f3f29c00fc96b1489ec056400151b56d14`.
Prior sync: `b5b144f71e6c8d395b883e53f7dab4c2710030b3`.

The new bounded one-statement tool transaction retains READ ONLY enforcement
for untracked SELECTs. It tracks writable work and now checks abort again
immediately before COMMIT. Explicit pool and authorization transactions set
the statement/lock bounds after BEGIN, before callback SQL, and retain their
same guarded COMMIT. No enabled-user fence, transaction client or lock order
changes. A personal write still takes its owner fence before it writes.

`RunWrites.settled()` waits without a cap. `executeRun` and `discardRun` await
all tracked promises before terminal emission. Stop's six-second reply is
separate from this wait. Removal keeps its existing ten-second failure reply.
An outstanding write never gains authority from either reply deadline.
ADR 0016 records eventual write settlement as the storage assumption.

The fix-round-4 shared read changes issue SELECTs only. They add no personal
row or write path. The personal-row model remains byte-identical, as do all
of its configurations, properties, mutants and bounds. Its scope does not
prove tool content-write terminal order or read-filter security; the runtime
write model and source review cover those separate claims.

The two source counterexamples and the fix-round-5 replays remain in the
runtime receipt directory. No product code or native tests change here.
Complete baseline and synchronized checker results are recorded separately.

## Fix round 6 reply code

`5e4d753` changes only the removal deadline in covered source. It now sets
`ASSISTANT_SHUTDOWN_INCOMPLETE` explicitly. `HttpError` has no default code;
the central handler includes the code when set. Stop, Off and removal now
use the same refusal code. The added removal test is read but not executed.
This changes no concurrency action, timer value or model bound.

The complete synchronized checker exits 0 at `5e4d753`. Both source
instances pass; all 12 mutants are caught. Main explores 384,396 states
at depth 36 with eight temporal branches; recovery explores 88 states at
depth 12 with four branches. Model inputs are byte-identical to baseline.
The checker lock releases, raw logs and exact inputs are saved, and owned
scratch is removed after JVM exit. No product or native acceptance follows.
