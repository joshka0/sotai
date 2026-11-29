----------------------------- MODULE IndexRead -----------------------------
(* One metadata read of ReadPage (GET /api/pages/:id/meta). The code reads *)
(* the title from an earlier lookup and the front matter, headings, blocks, *)
(* tags and links in separate statements. R7 reads them in one snapshot:   *)
(* one aggregate query, or one READ ONLY REPEATABLE READ transaction that  *)
(* reads the page row again inside it.                                     *)
EXTENDS IndexState

RdSet(f(_)) == ext' = [ext EXCEPT !.rd = f(ext.rd)]

ROne ==
    /\ Reader /\ ReadOneSnapshot /\ pc["reader"] = "rStart" /\ CanConnect
    /\ RdSet(LAMBDA r : [t |-> ixText[ReadPage], m |-> ixMeta[ReadPage],
                         f |-> ixFm[ReadPage], done |-> TRUE])
    /\ Go("reader", "rDone")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockI, lockL, loc, fails, aborts>>

RTitle ==
    /\ Reader /\ ~ReadOneSnapshot /\ pc["reader"] = "rStart" /\ CanConnect
    /\ RdSet(LAMBDA r : [r EXCEPT !.t = ixText[ReadPage]])
    /\ Go("reader", "rMeta")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockI, lockL, loc, fails, aborts>>

RMeta ==
    /\ Reader /\ pc["reader"] = "rMeta" /\ CanConnect
    /\ RdSet(LAMBDA r : [r EXCEPT !.m = ixMeta[ReadPage]])
    /\ Go("reader", "rFm")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockI, lockL, loc, fails, aborts>>

RFm ==
    /\ Reader /\ pc["reader"] = "rFm" /\ CanConnect
    /\ RdSet(LAMBDA r : [r EXCEPT !.f = ixFm[ReadPage], !.done = TRUE])
    /\ Go("reader", "rDone")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockI, lockL, loc, fails, aborts>>

ReaderStep == ROne \/ RTitle \/ RMeta \/ RFm

=============================================================================
