---------------------------- MODULE IndexDelete ----------------------------
(* The deletion of DeletedPage in the authorization transaction (design): *)
(* trashRows locks the content row, then DELETE FROM pages_index locks the *)
(* index row FOR UPDATE and applies ON DELETE SET NULL to the link rows of *)
(* every source that links to the page. The space generation moves in the *)
(* same commit. No index work runs inside.                                 *)
EXTENDS IndexState

DelSources == {l[1] : l \in InLinks(DeletedPage)}

DlStart ==
    /\ Deleter /\ pc["deleter"] = "dStart" /\ CanConnect
    /\ conns' = [conns EXCEPT !["deleter"] = 1]
    /\ Go("deleter", "dLockC")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, lockC, lockI, lockL, loc, fails, aborts, ext>>

DlLockC ==
    /\ Deleter /\ pc["deleter"] = "dLockC" /\ lockC[DeletedPage] = None
    /\ lockC' = [lockC EXCEPT ![DeletedPage] = "deleter"]
    /\ Go("deleter", "dLockI")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockI, lockL, loc, fails, aborts, ext>>

DlLockI ==
    /\ Deleter /\ pc["deleter"] = "dLockI" /\ CanI("deleter", DeletedPage, "U")
    /\ TakeI("deleter", DeletedPage, "U")
    /\ Go("deleter", "dSetNull")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockL, loc, fails, aborts, ext>>

\* ON DELETE SET NULL: the link rows of each source, in one physical order.
DlSetNull ==
    LET n == NextIn(DelSources, "deleter") IN
    /\ Deleter /\ pc["deleter"] = "dSetNull" /\ n # "-" /\ lockL[n] = None
    /\ lockL' = [lockL EXCEPT ![n] = "deleter"]
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockI, pc, loc, fails, aborts, ext>>

\* The cascade leaves every link into the page reading as unresolved, which
\* is its correct resolution: lnk follows the new path version.
DlCommit ==
    LET a == DeletedPage
        path2 == [pathVer EXCEPT ![a] = @ + 1]
    IN
    /\ Deleter /\ pc["deleter"] = "dSetNull" /\ NextIn(DelSources, "deleter") = "-"
    /\ pathVer' = path2
    /\ lnk' = [l \in Links |-> IF l[2] = a THEN path2[a] ELSE lnk[l]]
    /\ gen' = IF StructBumpsGen THEN [gen EXCEPT ![Space[a]] = @ + 1] ELSE gen
    /\ ext' = [ext EXCEPT !.deleted[a] = TRUE]
    /\ ReleaseAll("deleter")
    /\ Go("deleter", "dDone")
    /\ UNCHANGED <<rev, ixRev, ixText, ixMeta, ixFm, lnkGen, frg, loc, fails, aborts>>

DeleterStep == DlStart \/ DlLockC \/ DlLockI \/ DlSetNull \/ DlCommit

=============================================================================
