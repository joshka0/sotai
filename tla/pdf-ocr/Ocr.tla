----------------------------- MODULE Ocr -----------------------------
(* OCR publication and the page index of a PDF page (ADR 0025 R1).        *)
(* A content commit (replace, delete, restore, OCR outcome) bumps rev.     *)
(* The index writer derives the search text after the commit and stamps   *)
(* indexed_rev under the content row lock; until then the page is dirty.  *)
EXTENDS Naturals, FiniteSets
CONSTANTS CheckBlob, CheckLive, CheckIdentity, CheckKind, CheckFailure,
          RecoverRunning, BoundRetries, MaxAttempts,
          CasChecksRev, \* the index writer stamps the revision it derived from
          MaxRev        \* bound on content commits (finite state space)
VARIABLES page, blob, kind, live, jobs, attempts, index, worker, invalidWrite, recovered,
          rev, indexedRev, derivedAt
vars == <<page, blob, kind, live, jobs, attempts, index, worker, invalidWrite, recovered,
          rev, indexedRev, derivedAt>>
Pages == {1, 2}
Blobs == {"a", "b"}
Keys == Pages \X Blobs
\* A pair like the job keys, so TLC can compare it with any key.
Empty == <<0, "none">>
Revs == 0..MaxRev
Current == <<page, blob>>
\* The search text a committed state yields: the OCR text of the current
\* live PDF's done job. The failed-text mutant also takes a failed job's text.
Derived(p, b, k, l, j) ==
  IF l /\ k = "pdf" /\ (j[<<p,b>>] = "done" \/ (~CheckFailure /\ j[<<p,b>>] = "failed"))
  THEN <<p,b>> ELSE Empty
\* One content commit: rev moves on, and the ghost derivedAt records what the
\* committed state yields at that revision.
Commit(p, b, k, l, j) == /\ rev < MaxRev /\ rev' = rev + 1
                         /\ derivedAt' = [derivedAt EXCEPT ![rev + 1] = Derived(p, b, k, l, j)]
Init == /\ page = 1 /\ blob = "a" /\ kind = "pdf" /\ live = TRUE
        /\ jobs = [k \in Keys |-> "absent"] /\ attempts = [k \in Keys |-> 0]
        /\ index = Empty /\ worker = Empty /\ invalidWrite = FALSE /\ recovered = FALSE
        \* The upload commits rev 1 with a placeholder index row: dirty.
        /\ rev = 1 /\ indexedRev = 0
        /\ derivedAt = [r \in Revs |-> Empty]
\* replaceBinaryContent: a new blob and rev under the row lock; the index waits.
Replace == \E b \in Blobs, k \in {"pdf", "office"}:
  /\ live /\ blob' = b /\ kind' = k
  /\ Commit(page, b, k, live, jobs) /\ recovered' = FALSE
  /\ UNCHANGED <<page, live, jobs, attempts, index, worker, invalidWrite, indexedRev>>
\* Trash: markPageDeleted bumps rev, and DELETE FROM pages_index removes the
\* row in the same transaction: no text is indexed for that revision.
Delete == /\ live /\ live' = FALSE /\ index' = Empty /\ recovered' = FALSE
          /\ Commit(page, blob, kind, FALSE, jobs) /\ indexedRev' = rev + 1
          /\ UNCHANGED <<page, blob, kind, jobs, attempts, worker, invalidWrite>>
\* One fresh identity is enough to retain and fence an old in-flight worker.
\* The restored row starts with a placeholder index row: dirty.
Restore == /\ ~live /\ page = 1 /\ page' = 2 /\ live' = TRUE
           /\ jobs' = [k \in Keys |-> "absent"] /\ attempts' = [k \in Keys |-> 0]
           /\ index' = Empty /\ recovered' = FALSE
           /\ Commit(2, blob, kind, TRUE, [k \in Keys |-> "absent"])
           /\ UNCHANGED <<blob, kind, worker, invalidWrite, indexedRev>>
Recover == /\ worker = Empty
           /\ jobs' = [k \in Keys |->
                IF RecoverRunning /\ jobs[k] = "running"
                THEN IF BoundRetries /\ attempts[k] >= MaxAttempts THEN "failed" ELSE "pending"
                ELSE IF k = Current /\ live /\ kind = "pdf" /\ jobs[k] = "absent"
                     THEN "pending" ELSE jobs[k]]
           /\ recovered' = TRUE
           /\ UNCHANGED <<page, blob, kind, live, attempts, index, worker, invalidWrite,
                          rev, indexedRev, derivedAt>>
Claim == /\ worker = Empty /\ live /\ kind = "pdf" /\ jobs[Current] = "pending"
         /\ attempts[Current] < (IF BoundRetries THEN MaxAttempts ELSE MaxAttempts + 1)
         /\ worker' = Current /\ jobs' = [jobs EXCEPT ![Current] = "running"]
         /\ attempts' = [attempts EXCEPT ![Current] = @ + 1] /\ recovered' = FALSE
         /\ UNCHANGED <<page, blob, kind, live, index, invalidWrite, rev, indexedRev, derivedAt>>
Admitted == /\ (CheckLive => live) /\ (CheckBlob => blob = worker[2])
            /\ (CheckIdentity => page = worker[1]) /\ (CheckKind => kind = "pdf")
CorrectIdentity == live /\ kind = "pdf" /\ worker = Current
\* finishOcrJob: under the row lock it writes the outcome and bumps rev. It
\* writes no index text; a refused result changes nothing.
Publish == /\ worker # Empty
           /\ \E outcome \in {"done", "failed"}:
                IF Admitted
                THEN LET j2 == [jobs EXCEPT ![worker] = outcome] IN
                     /\ jobs' = j2
                     /\ Commit(page, blob, kind, live, j2)
                     \* Parenthesized: `x' = a \/ b` parses as `(x' = a) \/ b`.
                     /\ invalidWrite' = (invalidWrite \/ ~CorrectIdentity)
                ELSE UNCHANGED <<jobs, invalidWrite, rev, derivedAt>>
           /\ worker' = Empty /\ recovered' = FALSE
           /\ UNCHANGED <<page, blob, kind, live, attempts, index, indexedRev>>
\* A failed transaction publishes nothing. Only its running job is deferred.
Retry == /\ worker # Empty
         /\ jobs' = IF jobs[worker] = "running"
                     THEN [jobs EXCEPT ![worker] = IF BoundRetries /\ attempts[worker] >= MaxAttempts THEN "failed" ELSE "pending"]
                     ELSE jobs
         /\ worker' = Empty /\ recovered' = FALSE
         /\ UNCHANGED <<page, blob, kind, live, attempts, index, invalidWrite, rev, indexedRev, derivedAt>>
Crash == /\ worker' = Empty /\ recovered' = FALSE
         /\ UNCHANGED <<page, blob, kind, live, jobs, attempts, index, invalidWrite,
                        rev, indexedRev, derivedAt>>
\* The index writer (indexV2/indexPage.ts), after a commit or from the
\* sweeper: under the content row lock it reads the current blob and its done
\* OCR text and stamps indexed_rev = rev. The stale-index-rev mutant stamps
\* the current rev on text derived from any committed revision.
Index == /\ live /\ indexedRev < rev
         /\ IF CasChecksRev
            THEN index' = Derived(page, blob, kind, live, jobs)
            ELSE \E r \in 1..rev : index' = derivedAt[r]
         /\ indexedRev' = rev /\ recovered' = FALSE
         /\ UNCHANGED <<page, blob, kind, live, jobs, attempts, worker, invalidWrite, rev, derivedAt>>
Next == Replace \/ Delete \/ Restore \/ Recover \/ Claim \/ Publish \/ Retry \/ Crash \/ Index
Spec == Init /\ [][Next]_vars
Clean == indexedRev = rev
\* A clean page indexes only the text of its current live PDF and a done job.
CurrentTextOnly == Clean => index = Empty \/ (live /\ kind = "pdf" /\ index = Current /\ jobs[index] = "done")
\* The index holds the text of the revision it records, dirty or clean.
IndexedTextWasCurrent == indexedRev <= rev /\ index = derivedAt[indexedRev]
NoInvalidPublication == ~invalidWrite
RecoveredRunningRows == ~recovered \/ \A k \in Keys: jobs[k] # "running"
BoundedAttempts == \A k \in Keys: attempts[k] <= MaxAttempts
=============================================================================
