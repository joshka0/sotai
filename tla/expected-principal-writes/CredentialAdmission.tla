---------------------- MODULE CredentialAdmission ----------------------
EXTENDS Naturals, FiniteSets
CONSTANTS Requests, Credentials, MaxTransactions, CheckInTransaction,
  KeepOriginalCredential, RecheckEachTransaction, IsolateRequests,
  CheckBeforeAllocation, UseWriteClient, RollbackDoesNotPublish,
  WriteScope, SessionKind, PatKind, OAuthKind, ConfirmCommit, ExpireTransactionScope, RegistrationChecksBeforeAllocation
Unset == "unset"
Free == "free"
Owner(c) == IF c \in {"s1","s2"} THEN "A" ELSE "B"
VARIABLES valid, revocations, stage, requestCred, resolved, earlyOK,
  used, checks, currentTx, cached, lockOwner, lastResolved,
  allocation, published, rolledBack, admissions
vars == <<valid,revocations,stage,requestCred,resolved,earlyOK,used,checks,currentTx,
  cached,lockOwner,lastResolved,allocation,published,rolledBack,admissions>>
Init ==
 /\ valid = [c \in Credentials |-> TRUE] /\ revocations = 0
 /\ requestCred \in [Requests -> Credentials]
 /\ stage = [r \in Requests |-> "idle"] /\ resolved = [r \in Requests |-> Unset]
 /\ earlyOK = [r \in Requests |-> FALSE] /\ used = [r \in Requests |-> Unset]
 /\ checks = [r \in Requests |-> 0] /\ currentTx = [r \in Requests |-> 1]
 /\ cached = [r \in Requests |-> FALSE]
 /\ lockOwner = Free /\ lastResolved \in Credentials
 /\ allocation = {} /\ published = {} /\ rolledBack = {} /\ admissions = {}
Resolve(r) ==
 /\ stage[r] = "idle" /\ resolved' = [resolved EXCEPT ![r] = requestCred[r]]
 /\ lastResolved' = requestCred[r] /\ stage' = [stage EXCEPT ![r] = "resolved"]
 /\ UNCHANGED <<valid,revocations,requestCred,earlyOK,used,checks,currentTx,
      cached,lockOwner,allocation,published,rolledBack,admissions>>
Queue(r) ==
 /\ stage[r] = "resolved" /\ stage' = [stage EXCEPT ![r] = "queued"]
 /\ earlyOK' = [earlyOK EXCEPT ![r] = valid[resolved[r]]]
 /\ UNCHANGED <<valid,revocations,requestCred,resolved,used,checks,currentTx,
      cached,lockOwner,lastResolved,allocation,published,rolledBack,admissions>>
Begin(r) ==
 /\ stage[r] = "queued" /\ lockOwner = Free /\ lockOwner' = r
 /\ stage' = [stage EXCEPT ![r] = "checking"]
 /\ UNCHANGED <<valid,revocations,requestCred,resolved,earlyOK,used,checks,currentTx,
      cached,lastResolved,allocation,published,rolledBack,admissions>>
Candidate(r) ==
 IF ~IsolateRequests THEN lastResolved
 ELSE IF KeepOriginalCredential THEN resolved[r]
 ELSE IF \E c \in Credentials: Owner(c) = Owner(resolved[r]) /\ valid[c]
 THEN CHOOSE c \in Credentials: Owner(c) = Owner(resolved[r]) /\ valid[c]
 ELSE resolved[r]
Reused(r) == (~RecheckEachTransaction \/ (~ExpireTransactionScope /\ currentTx[r] > 1)) /\ cached[r]
Allows(r) == Reused(r) \/ (IF CheckInTransaction /\ (Candidate(r) # "oauth" \/ RegistrationChecksBeforeAllocation) THEN valid[Candidate(r)] ELSE earlyOK[r])
Admit(r) ==
 /\ stage[r] = "checking"
 /\ used' = [used EXCEPT ![r] = Candidate(r)]
 /\ checks' = [checks EXCEPT ![r] = IF Reused(r) THEN 0 ELSE 1]
 /\ cached' = [cached EXCEPT ![r] = Allows(r)]
 /\ stage' = [stage EXCEPT ![r] = IF Allows(r) THEN "admitted" ELSE "refused"]
 /\ lockOwner' = IF Allows(r) THEN lockOwner ELSE Free
 /\ admissions' = admissions \cup {[request |-> r, transaction |-> currentTx[r],
      expected |-> resolved[r], actual |-> Candidate(r), accepted |-> Allows(r),
      initiatorValid |-> valid[resolved[r]], checked |-> ~Reused(r),
      client |-> IF UseWriteClient THEN "write" ELSE "unrelated"]}
 /\ UNCHANGED <<valid,revocations,requestCred,resolved,earlyOK,currentTx,
      lastResolved,allocation,published,rolledBack>>
Revoke(c) ==
 /\ c \in Credentials /\ valid[c] /\ revocations = 0
 /\ valid' = [valid EXCEPT ![c] = FALSE] /\ revocations' = 1
 /\ UNCHANGED <<stage,requestCred,resolved,earlyOK,used,checks,currentTx,
      cached,lockOwner,lastResolved,allocation,published,rolledBack,admissions>>
Allocate(r) ==
 /\ (stage[r] = "admitted" \/ (~CheckBeforeAllocation /\ stage[r] = "checking"))
 /\ allocation' = allocation \cup {[request |-> r, transaction |-> currentTx[r], admitted |-> stage[r] = "admitted"]}
 /\ stage' = [stage EXCEPT ![r] = "allocated"]
 /\ UNCHANGED <<valid,revocations,requestCred,resolved,earlyOK,used,checks,currentTx,
      cached,lockOwner,lastResolved,published,rolledBack,admissions>>
CurrentAllocations(r) == {a \in allocation: a.request = r /\ a.transaction = currentTx[r]}
Commit(r) ==
 /\ stage[r] = "allocated" /\ stage' = [stage EXCEPT ![r] = "done"]
 /\ published' = published \cup CurrentAllocations(r) /\ lockOwner' = Free
 /\ UNCHANGED <<valid,revocations,requestCred,resolved,earlyOK,used,checks,currentTx,
      cached,lastResolved,allocation,rolledBack,admissions>>
Rollback(r) ==
 /\ stage[r] \in {"admitted","allocated"} /\ stage' = [stage EXCEPT ![r] = "done"]
 /\ rolledBack' = rolledBack \cup {[request |-> r, transaction |-> currentTx[r]]}
 /\ published' = IF RollbackDoesNotPublish THEN published ELSE published \cup CurrentAllocations(r)
 /\ lockOwner' = Free
 /\ UNCHANGED <<valid,revocations,requestCred,resolved,earlyOK,used,checks,currentTx,
      cached,lastResolved,allocation,admissions>>
RejectedCommit(r) ==
 /\ stage[r] = "allocated" /\ stage' = [stage EXCEPT ![r] = "done"]
 /\ rolledBack' = rolledBack \cup {[request |-> r, transaction |-> currentTx[r]]}
 /\ published' = IF ConfirmCommit THEN published ELSE published \cup CurrentAllocations(r)
 /\ lockOwner' = Free
 /\ UNCHANGED <<valid,revocations,requestCred,resolved,earlyOK,used,checks,currentTx,
      cached,lastResolved,allocation,admissions>>
NextTransaction(r) ==
 /\ stage[r] \in {"done","refused"} /\ currentTx[r] < MaxTransactions
 /\ currentTx' = [currentTx EXCEPT ![r] = @ + 1]
 /\ stage' = [stage EXCEPT ![r] = "resolved"]
 /\ checks' = [checks EXCEPT ![r] = 0]
 /\ used' = [used EXCEPT ![r] = Unset]
 /\ UNCHANGED <<valid,revocations,requestCred,resolved,earlyOK,cached,lockOwner,
      lastResolved,allocation,published,rolledBack,admissions>>
Next == (\E r \in Requests: Resolve(r) \/ Queue(r) \/ Begin(r) \/ Admit(r)
 \/ Allocate(r) \/ Commit(r) \/ Rollback(r) \/ RejectedCommit(r) \/ NextTransaction(r))
 \/ (\E c \in Credentials: Revoke(c))
Spec == Init /\ [][Next]_vars
OnlyCapturedCredential == \A a \in admissions: a.accepted => a.actual = a.expected
CredentialValidAtAdmission == \A a \in admissions: a.accepted => a.initiatorValid
EachTransactionChecks == \A a \in admissions: a.accepted => a.checked
CheckUsesWriteClient == \A a \in admissions: a.client = "write"
AllocationHasAdmission == \A a \in allocation: a.admitted
RollbackNeverPublishes == \A p \in published: [request |-> p.request, transaction |-> p.transaction] \notin rolledBack
CredentialWireContract == WriteScope = "write" /\ SessionKind = "session"
 /\ PatKind = "personalToken" /\ OAuthKind = "mcpOAuth"
=============================================================================
