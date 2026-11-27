--------------------------- MODULE PageWriteOrder ---------------------------
(* Mirror-free page write protocol: ADR 0007, amendment 2026-10-23.       *)
(* Postgres holds bodies, revisions, snapshots, versions and trash state. *)
(* PageDocs, PageState, PageRoom and PageRequests model one text page.    *)
(* PageTree checks subtree paths, revisions and lock order.              *)
(* Every retained protocol switch is TRUE in each instance.              *)
EXTENDS PageRoom, PageRequests

----------------------------------------------------------------------------

Quiet ==
    /\ fpc = "idle" /\ (~dirty \/ ~roomOpen)
    /\ \A a \in OptionalActors \ {"trash"} : pc[a] \in {"idle", "done", "refused"}
    /\ pc["trash"] \in {"idle", "deleted", "done", "refused"}
    /\ roomPend = EmptyDoc /\ verJobs = {} /\ authzLate = {}

\* The writers are done.
WritersDone ==
    /\ fpc = "idle" /\ (~dirty \/ ~roomOpen) /\ roomPend = EmptyDoc
    /\ \A a \in OptionalActors \ {"trash"} : pc[a] \in {"idle", "done", "refused"}
    /\ pc["trash"] \in {"idle", "deleted", "done", "refused"}
Finished == WritersDone /\ UNCHANGED vars

Next ==
    \/ \E e \in Edits : RoomEdit(e)
    \/ FlushStart \/ RetryDropped \/ FlushLock \/ FlushCommit \/ FlushSnap
    \/ FlushFail \/ RoomApply \/ RoomIdleClose \/ RoomOpenLoad \/ Tick \/ TimerFires
    \/ LookupFail \/ ShutdownStore
    \/ \E a \in BodyActors : BodyLock(a) \/ BodyCommit(a)
    \/ (\E s \in {"move", "trash"}: CredentialRefuse(s) \/ CredentialAdmit(s))
    \/ MoveFirst \/ MoveSecond \/ MoveAbort \/ MoveCommit
    \/ DelFirst \/ DelSecond \/ DelCommit
    \/ UndelFirst \/ UndelSecond \/ UndelCommit
    \/ LateVersion \/ LateAuthzEvent
    \/ Finished

\* No fairness on user steps (typing, starting a request). Every step after
\* a request has started is weakly fair. A failure is never forced. A flush
\* commit is strongly fair: a save that keeps failing commits in the end
\* (rule 14 assumes the database comes back).
Fairness ==
    /\ WF_vars(FlushStart) /\ WF_vars(RetryDropped) /\ WF_vars(FlushLock)
    /\ SF_vars(FlushCommit) /\ WF_vars(FlushSnap) /\ WF_vars(RoomApply)
    /\ WF_vars(Tick) /\ WF_vars(TimerFires)
    /\ \A a \in BodyActors : WF_vars(BodyCommit(a))
    /\ (\A s \in {"move", "trash"}: WF_vars(CredentialAdmit(s)))
    /\ WF_vars(MoveSecond) /\ WF_vars(MoveAbort) /\ WF_vars(MoveCommit)
    /\ WF_vars(DelSecond) /\ WF_vars(DelCommit)
    /\ WF_vars(UndelSecond) /\ WF_vars(UndelCommit)
    /\ WF_vars(LateVersion) /\ WF_vars(LateAuthzEvent)

Spec == Init /\ [][Next]_vars /\ Fairness

----------------------------------------------------------------------------
(* Properties                                                              *)
----------------------------------------------------------------------------

\* 1. No lost update. Every item that was live in a committed body is live
\* now, or a later writer removed it after it read it under the row lock.
NoLostUpdate == \A i \in everAlive : i \in Alive(bodyDoc) \/ i \in replaced

\* 1b. Text a REST PUT or MCP update removed (in Postgres or in the live
\* room) never comes back. Text typed after the request may stay.
ReplaceHolds == \A i \in replaceKilled : i \notin Alive(bodyDoc)

\* 1c. An edit in an open room reaches a committed body, unless the page is
\* deleted first. (A delete closes the room for good.) Rule 3a: after a
\* shutdown that could not save the room, the edit is held in the flagged
\* snapshot until the page opens again (AheadSaved).
EditCommits ==
    \A e \in Edits : (<<e, Gen.room>> \in roomDoc.ins /\ roomOpen)
                       ~> (\/ <<e, Gen.room>> \in bodyDoc.ins \/ pgDel
                           \/ ahead /\ <<e, Gen.room>> \in pgDoc.ins)

\* 2a. No resurrection of the body: while the page is in the trash, the last
\* commit is the delete. No flush, retry or request wrote after it.
NoResurrection == pgDel => hist[Len(hist)].by = "trash"

\* 4. Unless the row is flagged ydoc_ahead, ydoc_state and page_content come
\* from the same commit: the snapshot is the document whose text is the
\* body. Rule 3a, restated 2026-10-30 (lead ruling, ADR 0025 round 5).
SnapshotMatchesBody == ~ahead => pgDoc = bodyDoc
\* 4b. The snapshot always extends the body: a flagged snapshot only adds
\* room edits and tombstones to the body's document.
SnapshotExtendsBody == bodyDoc.ins \subseteq pgDoc.ins /\ bodyDoc.del \subseteq pgDoc.del
\* 4c. A flagged page is saved while its room is open: the flag clears, unless
\* the room ends first (a shutdown). Each later open starts this again, so a
\* flagged page is saved after the next open that lasts.
AheadSaved == (ahead /\ roomOpen) ~> (~ahead \/ pgDel \/ ~roomOpen)

\* 5a. An explicit event (REST PUT, MCP update, move, restore) commits a
\* version equal to the body it wrote, at its rev.
ExplicitVersions ==
    \A r \in explicitRevs : [rev |-> r, body |-> HistAt(r).body] \in versions
\* 5b. When writes stop, a version equal to the body exists.
VersionOfBody == <>[](pgDel \/ \E v \in versions : v.body = pgBody)
\* 5c. The timer fires only after a full quiet period since the last flush
\* commit.
TimerWaitsQuiet == ~firedEarly

\* 6. A restore of version v makes the body equal to v. No later write
\* brings back an item the restore removed.
RestoreHolds ==
    /\ lastRestore.rev = pgRev => pgBody = lastRestore.body
    /\ \A i \in lastRestore.killed : i \notin Alive(bodyDoc)

\* 7. A structural write and its authorization event commit together.
AuthzWithContent ==
    \A r \in 1..pgRev : HistAt(r).by \in {"move", "trash"} => r \in authzEvents

\* 8. Text is never duplicated: no two live items carry the same text. A
\* room seeded as a new Yjs document from text duplicates every line when
\* it merges with ydoc_state.
NoDuplicateText ==
    \A i, j \in Alive(bodyDoc) : i # j => i[1] # j[1]

\* Begun structural requests finish with a commit, domain refusal or credential refusal.
BegunCompletes ==
    /\ pc["trash"] \in {"d2", "drow", "dc"} ~> pc["trash"] \in {"deleted", "refused"}
    /\ pc["trash"] \in {"r2", "rrow", "rc"} ~> pc["trash"] \in {"done", "refused"}
    /\ pc["move"] \in {"l2", "lrow", "c"} ~> pc["move"] \in {"done", "refused"}
    /\ pc["restore"] = "commit" ~> pc["restore"] = "done"
=============================================================================
