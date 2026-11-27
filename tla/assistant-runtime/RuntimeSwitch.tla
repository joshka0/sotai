---------------------------- MODULE RuntimeSwitch ----------------------------
EXTENDS Naturals

CONSTANTS MaxChanges, InitialOldActive, AskMs, AgentMs, IdleMs, ShutdownMs, TerminalWriteMs,
          AdmissionWaitsForDrain, CursorOperationsCheckPolicy, ProgressChecksOpen,
          RegistrationChecksRevision, RegistrationChecksDrain, AdmissionNeedsSettlement

Runtimes == {"off", "cursor", "bedrock"}
RunIds == {1, 2}
Operations == {"catalog", "key-check"}
Callbacks == {"text", "tool", "thinking", "activity"}
VARIABLES policy, changes, runs, admissions, operations, observed
vars == <<policy, changes, runs, admissions, operations, observed>>

Registered(i) == runs[i].phase \in {"executing", "saving", "terminal"}
Open(i) == runs[i].phase = "executing" /\ ~runs[i].aborted
Outside(runtime) == {i \in RunIds : Registered(i) /\ ~runs[i].quiesced
                                             /\ runs[i].runtime # runtime}
Rejects(i) == (IF RegistrationChecksRevision
                  THEN admissions[i].revision # changes
                  ELSE policy # admissions[i].selected)
               \/ (RegistrationChecksDrain /\ Outside(admissions[i].selected) # {})

\* One instance starts with run 1 executing and run 2 requesting admission.
\* Another starts before either admission. Both provider directions are checked.
\* IO and cancellation can remain held
\* across any finite sequence; no fairness is imposed on their completion.
Init ==
    /\ policy \in {"cursor", "bedrock"}
    /\ changes = 0
    /\ runs = [i \in RunIds |->
          [phase |-> IF i = 1 /\ InitialOldActive THEN "executing" ELSE "idle",
           runtime |-> IF i = 1 /\ InitialOldActive THEN policy ELSE "off",
           aborted |-> FALSE, started |-> (i = 1 /\ InitialOldActive), done |-> FALSE, quiesced |-> FALSE, storageFailed |-> FALSE]]
    /\ admissions = [i \in RunIds |->
          [phase |-> IF i = 1 /\ InitialOldActive THEN "registered" ELSE "idle",
           selected |-> IF i = 1 /\ InitialOldActive THEN policy ELSE "off", revision |-> 0, pending |-> {}]]
    /\ operations = [op \in Operations |-> "idle"]
    /\ observed = [earlyStep |-> FALSE, overlappingProviders |-> FALSE, cursorOutsidePolicy |-> FALSE,
                    closedCallbacks |-> {}, earlyAdmission |-> FALSE,
                    staleRegistration |-> FALSE, undrainedRegistration |-> FALSE, timeoutCallbacks |-> {}]

\* Revision ordering is checked by AssistantRuntime. This projection starts
\* at adoption: the cached value and all listener aborts change in one tick.
Publish(runtime) ==
    /\ changes < MaxChanges
    /\ policy' = runtime /\ changes' = changes + 1
    /\ runs' = [i \in RunIds |-> [runs[i] EXCEPT
          !.aborted = (@ \/ (Registered(i) /\ ~runs[i].done
                                            /\ runs[i].runtime # runtime))]]
    /\ UNCHANGED <<admissions, operations, observed>>

ReadAdmission(i) ==
    /\ admissions[i].phase = "idle" /\ policy # "off"
    /\ admissions' = [admissions EXCEPT ![i].phase = "snapshot", ![i].selected = policy,
                                        ![i].revision = changes]
    /\ UNCHANGED <<policy, changes, runs, operations, observed>>

\* quiesceRunsOutside captures unquiesced runs, then awaits their adapters.
DrainSnapshot(i) ==
    /\ admissions[i].phase = "snapshot"
    /\ admissions' = [admissions EXCEPT ![i].phase = "waiting",
                                       ![i].pending = Outside(admissions[i].selected)]
    /\ UNCHANGED <<policy, changes, runs, operations, observed>>

DrainSuccess(i) ==
    /\ admissions[i].phase = "waiting"
    /\ (~AdmissionWaitsForDrain \/ \A j \in admissions[i].pending :
          IF AdmissionNeedsSettlement THEN runs[j].done ELSE runs[j].quiesced)
    /\ admissions' = [admissions EXCEPT ![i].phase = "preparing"]
    /\ observed' = [observed EXCEPT !.earlyAdmission = (@ \/
          \E j \in admissions[i].pending : ~runs[j].quiesced)]
    /\ UNCHANGED <<policy, changes, runs, operations>>

DrainTimeout(i) ==
    /\ admissions[i].phase = "waiting"
    /\ admissions' = [admissions EXCEPT ![i].phase = "503"]
    /\ UNCHANGED <<policy, changes, runs, operations, observed>>

\* Credential resolution and prepareRun IO may delay this continuation.
\* Insertion, the exact revision check, and the fresh registry scan cannot interleave.
Register(i) ==
    /\ admissions[i].phase = "preparing"
    /\ admissions' = [admissions EXCEPT ![i].phase = "registered"]
    /\ runs' = [runs EXCEPT ![i] = [phase |-> "executing",
          runtime |-> admissions[i].selected, aborted |-> Rejects(i),
          started |-> FALSE, done |-> FALSE, quiesced |-> FALSE, storageFailed |-> FALSE]]
    /\ observed' = [observed EXCEPT
          !.staleRegistration = (@ \/ (~Rejects(i) /\ admissions[i].revision # changes)),
          !.undrainedRegistration = (@ \/
              (~Rejects(i) /\ Outside(admissions[i].selected) # {}))]
    /\ UNCHANGED <<policy, changes, operations>>

ProviderStep(i) ==
    /\ Open(i) /\ ~runs[i].started
    /\ runs' = [runs EXCEPT ![i].started = TRUE]
    /\ observed' = [observed EXCEPT
          !.earlyStep = (@ \/ Outside(runs[i].runtime) # {}),
          !.overlappingProviders = (@ \/
              \E j \in Outside(runs[i].runtime) : runs[j].started)]
    /\ UNCHANGED <<policy, changes, admissions, operations>>

Abort(i) ==
    /\ runs[i].phase = "executing" /\ ~runs[i].aborted
    /\ runs' = [runs EXCEPT ![i].aborted = TRUE]
    /\ UNCHANGED <<policy, changes, admissions, operations, observed>>

\* The awaited adapter has returned (or thrown), and runtime.finally closes
\* progress before terminal persistence. Cancellation cleanup can delay this.
Return(i) ==
    /\ runs[i].phase = "executing"
    /\ runs' = [runs EXCEPT ![i].phase = "saving", ![i].aborted = TRUE, ![i].quiesced = TRUE]
    /\ UNCHANGED <<policy, changes, admissions, operations, observed>>

\* Terminal IO can remain held after quiescence. Success or timeout settles.
Settle(i) ==
    /\ runs[i].phase = "saving"
    /\ runs' = [runs EXCEPT ![i].phase = "terminal", ![i].done = TRUE]
    /\ UNCHANGED <<policy, changes, admissions, operations, observed>>

TerminalWriteTimeout(i) ==
    /\ runs[i].phase = "saving"
    /\ runs' = [runs EXCEPT ![i].phase = "terminal", ![i].done = TRUE,
                             ![i].storageFailed = TRUE]
    /\ UNCHANGED <<policy, changes, admissions, operations, observed>>

\* Each operation has a policy check before arbitrary key-resolution/SDK IO.
\* The final check and SDK call share one synchronous action.
ReadOperation(op) ==
    /\ policy = "cursor" /\ operations[op] = "idle"
    /\ operations' = [operations EXCEPT ![op] = "loading"]
    /\ UNCHANGED <<policy, changes, runs, admissions, observed>>

CursorCall(op) ==
    /\ operations[op] = "loading"
    /\ (~CursorOperationsCheckPolicy \/ policy = "cursor")
    /\ operations' = [operations EXCEPT ![op] = "sent"]
    /\ observed' = [observed EXCEPT !.cursorOutsidePolicy = (@ \/ policy # "cursor")]
    /\ UNCHANGED <<policy, changes, runs, admissions>>

\* Delivery may outlive adapter return and run settlement. Text, progress IO,
\* status events, and idle resets are abstract effects of their callback kind.
Callback(i, kind) ==
    /\ runs[i].started
    /\ (~ProgressChecksOpen \/ Open(i))
    /\ observed' = [observed EXCEPT !.closedCallbacks =
          IF Open(i) THEN @ ELSE @ \cup {kind},
          !.timeoutCallbacks = IF runs[i].storageFailed THEN @ \cup {kind} ELSE @]
    /\ UNCHANGED <<policy, changes, runs, admissions, operations>>

Next == (\E runtime \in Runtimes : Publish(runtime))
    \/ (\E i \in RunIds : ReadAdmission(i) \/ DrainSnapshot(i) \/ DrainSuccess(i)
           \/ DrainTimeout(i) \/ Register(i) \/ ProviderStep(i)
           \/ Abort(i) \/ Return(i) \/ Settle(i) \/ TerminalWriteTimeout(i)
           \/ (\E kind \in Callbacks : Callback(i, kind)))
    \/ (\E op \in Operations : ReadOperation(op) \/ CursorCall(op))

TypeOK ==
    /\ policy \in Runtimes /\ changes \in 0..MaxChanges
    /\ runs \in [RunIds -> [phase : {"idle", "executing", "saving", "terminal"},
              runtime : Runtimes, aborted : BOOLEAN, started : BOOLEAN, done : BOOLEAN,
              quiesced : BOOLEAN, storageFailed : BOOLEAN]]
    /\ admissions \in [RunIds -> [phase : {"idle", "snapshot", "waiting", "preparing", "registered", "503"},
                        selected : Runtimes, revision : 0..MaxChanges, pending : SUBSET RunIds]]
    /\ operations \in [Operations -> {"idle", "loading", "sent"}]
    /\ observed \in [earlyStep : BOOLEAN, overlappingProviders : BOOLEAN, cursorOutsidePolicy : BOOLEAN,
                       closedCallbacks : SUBSET Callbacks, earlyAdmission : BOOLEAN,
                       staleRegistration : BOOLEAN, undrainedRegistration : BOOLEAN, timeoutCallbacks : SUBSET Callbacks]
    /\ AskMs > 0 /\ AgentMs > 0 /\ IdleMs > 0 /\ ShutdownMs > 0 /\ TerminalWriteMs > 0

NoNewProviderBeforeDrain == ~observed.earlyStep
NoOverlappingProviders == ~observed.overlappingProviders
\* ENABLED is checked without fairness or any successful terminal write.
\* A held save may not disable the successful admission continuation.
QuiescentAdmissionEnabled == \A i \in RunIds :
    (admissions[i].phase = "waiting" /\
       (\A j \in admissions[i].pending : runs[j].quiesced)) => ENABLED DrainSuccess(i)
NoPublishAfterTerminalTimeout == observed.timeoutCallbacks = {}
NoAdmissionBeforeDrain == ~observed.earlyAdmission
NoStaleRegistration == ~observed.staleRegistration
NoUndrainedRegistration == ~observed.undrainedRegistration
NoCursorOperationOutsidePolicy == ~observed.cursorOutsidePolicy
NoProgressAfterClose == observed.closedCallbacks = {}

Spec == Init /\ [][Next]_vars
=============================================================================
