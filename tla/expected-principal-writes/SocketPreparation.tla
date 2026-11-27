---------------------- MODULE SocketPreparation ----------------------
EXTENDS Naturals
CONSTANTS PendingWatchBeforeCheck, AdmissionBeforeSeed, OverlapWatchers,
  HonorCancellation, ActivationOutsideCredential
VARIABLES stage, valid, revoked, pending, live, ended, checked, seeded,
  activated, accepted, persisted, staleActivation, uncheckedSeed, gap, requestContext
vars == <<stage,valid,revoked,pending,live,ended,checked,seeded,activated,
  accepted,persisted,staleActivation,uncheckedSeed,gap,requestContext>>
Init ==
 /\ stage = "resolved" /\ valid = TRUE /\ revoked = FALSE
 /\ pending = FALSE /\ live = FALSE /\ ended = FALSE /\ checked = FALSE
 /\ seeded = FALSE /\ activated = FALSE /\ accepted = FALSE /\ persisted = FALSE
 /\ staleActivation = FALSE /\ uncheckedSeed = FALSE /\ gap = FALSE /\ requestContext = FALSE
Start ==
 /\ stage = "resolved" /\ stage' = "checking"
 /\ pending' = PendingWatchBeforeCheck
 /\ UNCHANGED <<valid,revoked,live,ended,checked,seeded,activated,accepted,persisted,
      staleActivation,uncheckedSeed,gap,requestContext>>
Check ==
 /\ stage = "checking" /\ stage' = IF valid THEN "admitted" ELSE "refused"
 /\ checked' = valid
 /\ UNCHANGED <<valid,revoked,pending,live,ended,seeded,activated,accepted,persisted,
      staleActivation,uncheckedSeed,gap,requestContext>>
WatchLate ==
 /\ stage = "admitted" /\ ~pending /\ pending' = TRUE
 /\ UNCHANGED <<stage,valid,revoked,live,ended,checked,seeded,activated,accepted,persisted,
      staleActivation,uncheckedSeed,gap,requestContext>>
Seed ==
 /\ ((stage = "admitted" /\ pending) \/ (~AdmissionBeforeSeed /\ stage = "checking"))
 /\ (~ended \/ ~HonorCancellation)
 /\ stage' = "prepared" /\ seeded' = TRUE /\ uncheckedSeed' = ~checked
 /\ UNCHANGED <<valid,revoked,pending,live,ended,checked,activated,accepted,persisted,
      staleActivation,gap,requestContext>>
ReleaseEarly ==
 /\ stage = "prepared" /\ pending /\ ~OverlapWatchers
 /\ pending' = FALSE /\ gap' = TRUE
 /\ UNCHANGED <<stage,valid,revoked,live,ended,checked,seeded,activated,accepted,persisted,
      staleActivation,uncheckedSeed,requestContext>>
Activate ==
 /\ stage = "prepared" /\ (OverlapWatchers \/ gap)
 /\ (~ended \/ ~HonorCancellation)
 /\ stage' = "live" /\ live' = TRUE /\ pending' = FALSE /\ activated' = TRUE
 /\ staleActivation' = ~valid /\ requestContext' = ~ActivationOutsideCredential
 /\ UNCHANGED <<valid,revoked,ended,checked,seeded,accepted,persisted,uncheckedSeed,gap>>
Revoke ==
 /\ valid /\ valid' = FALSE /\ revoked' = TRUE
 /\ ended' = (ended \/ pending \/ live) /\ live' = FALSE
 /\ UNCHANGED <<stage,pending,checked,seeded,activated,accepted,persisted,
      staleActivation,uncheckedSeed,gap,requestContext>>
AcceptUpdate ==
 /\ live /\ valid /\ ~accepted /\ accepted' = TRUE
 /\ UNCHANGED <<stage,valid,revoked,pending,live,ended,checked,seeded,activated,persisted,
      staleActivation,uncheckedSeed,gap,requestContext>>
Flush ==
 /\ accepted /\ ~persisted /\ (~requestContext \/ valid) /\ persisted' = TRUE
 /\ UNCHANGED <<stage,valid,revoked,pending,live,ended,checked,seeded,activated,accepted,
      staleActivation,uncheckedSeed,gap,requestContext>>
Next == Start \/ Check \/ WatchLate \/ Seed \/ ReleaseEarly \/ Activate \/ Revoke \/ AcceptUpdate \/ Flush
Spec == Init /\ [][Next]_vars
SeedRequiresAdmission == ~uncheckedSeed
NoStaleActivation == ~staleActivation
AcceptedPersistenceIndependent == accepted /\ revoked => ~requestContext
=============================================================================
