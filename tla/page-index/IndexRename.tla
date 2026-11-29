---------------------------- MODULE IndexRename ----------------------------
(* The structural rename of MovedPage, for both protocols.              *)
EXTENDS IndexState

----------------------------------------------------------------------------
(* The structural rename of MovedPage, in the authorization transaction. *)
(* main: moveContentPaths, rewriteLinksAfterMove (editDocBodyWith + its   *)
(* index in the same transaction), resolveSpaceLinks inside it.           *)
(* design: the same locks; no index work inside; the space generation    *)
(* moves in the same commit.                                             *)
----------------------------------------------------------------------------

MvStart ==
    /\ Mover
    /\ pc["mover"] = "mStart" /\ CanConnect
    /\ conns' = [conns EXCEPT !["mover"] = 1]
    /\ Go("mover", "mLockCa")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, lockC, lockI, lockL, loc, fails, aborts, ext>>

MvLockCa ==
    /\ Mover
    /\ pc["mover"] = "mLockCa" /\ lockC[MovedPage] = None
    /\ lockC' = [lockC EXCEPT ![MovedPage] = "mover"]
    /\ Go("mover", "mLockIa")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockI, lockL, loc, fails, aborts, ext>>

MvLockIa ==
    /\ Mover
    /\ pc["mover"] = "mLockIa" /\ CanI("mover", MovedPage, "U")
    /\ TakeI("mover", MovedPage, "U")
    /\ Go("mover", IF MoveRewrites THEN "mLockCs"
                   ELSE IF Protocol = "main" THEN "mResAll" ELSE "mCommit")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockL, loc, fails, aborts, ext>>

MvLockCs ==
    /\ Mover
    /\ pc["mover"] = "mLockCs" /\ lockC[RewriteSource] = None
    /\ lockC' = [lockC EXCEPT ![RewriteSource] = "mover"]
    /\ Go("mover", IF Protocol = "main" THEN "mLockIs" ELSE "mCommit")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockI, lockL, loc, fails, aborts, ext>>

MvLockIs ==
    /\ Mover
    /\ pc["mover"] = "mLockIs" /\ CanI("mover", RewriteSource, "NKU")
    /\ TakeI("mover", RewriteSource, "NKU")
    /\ Go("mover", "mLockLs")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockL, loc, fails, aborts, ext>>

MvLockLs ==
    /\ Mover
    /\ pc["mover"] = "mLockLs" /\ lockL[RewriteSource] = None
    /\ lockL' = [lockL EXCEPT ![RewriteSource] = "mover"]
    /\ Go("mover", "mResAll")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockI, loc, fails, aborts, ext>>

MvResLock ==
    LET n == NextIn(SpaceSources(Space[MovedPage]), "mover") IN
    /\ Mover
    /\ pc["mover"] = "mResAll" /\ n # "-" /\ lockL[n] = None
    /\ lockL' = [lockL EXCEPT ![n] = "mover"]
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockI, pc, loc, fails, aborts, ext>>

MvCommitStep ==
    LET s == RewriteSource
        a == MovedPage
        rev2 == IF MoveRewrites THEN [rev EXCEPT ![s] = @ + 1] ELSE rev
        path2 == [pathVer EXCEPT ![a] = @ + 1]
        meta2 == IF Protocol = "main" /\ MoveRewrites THEN [ixMeta EXCEPT ![s] = rev2[s]] ELSE ixMeta
        inSpace(l) == Space[l[1]] = Space[a]
    IN
    /\ \/ pc["mover"] = "mCommit"
       \/ pc["mover"] = "mResAll" /\ NextIn(SpaceSources(Space[a]), "mover") = "-"
    /\ rev' = rev2
    /\ pathVer' = path2
    /\ IF Protocol = "main"
       THEN /\ ixMeta' = meta2
            /\ ixText' = IF MoveRewrites THEN [ixText EXCEPT ![s] = rev2[s]] ELSE ixText
            /\ ixFm' = IF MoveRewrites THEN [ixFm EXCEPT ![s] = rev2[s]] ELSE ixFm
            /\ lnk' = [l \in Links |-> IF inSpace(l) THEN path2[l[2]] ELSE lnk[l]]
            /\ frg' = [l \in Links |-> IF inSpace(l) THEN meta2[l[2]] ELSE frg[l]]
            /\ UNCHANGED <<gen, ixRev, lnkGen>>
       ELSE /\ gen' = IF StructBumpsGen THEN [gen EXCEPT ![Space[a]] = @ + 1] ELSE gen
            /\ UNCHANGED ixVars
    /\ ReleaseAll("mover")
    /\ Go("mover", "mDone")
    /\ UNCHANGED <<loc, fails, aborts, ext>>
MvCommit == Mover /\ MvCommitStep

=============================================================================
