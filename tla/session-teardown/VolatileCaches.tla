--------------------------- MODULE VolatileCaches ---------------------------
EXTENDS Naturals
CONSTANT Fault
VARIABLE c
vars == <<c>>
CacheNames == {"EmbedView", "wikilinks", "sotaiLinkIndex", "mentionIndex", "page-index", "liveDocText"}

\* One same-key slot and one old completion in each named module cache.
\* QueryClient disposal never changes a module's entry or request identity.
Init == c \in [name : CacheNames, phase : {"active"}, query : {"live"},
    entry : {"old"}, slot : {1}, callback : {"pending"}, staleEffect : {FALSE}]

Retire ==
    /\ c.phase = "active"
    /\ c' = [c EXCEPT !.phase = "retiring",
        !.entry = IF Fault = "module-clear" THEN @ ELSE "empty",
        !.slot = IF Fault = "module-clear" THEN @ ELSE 0]
ClearQuery ==
    /\ c.phase = "retiring" /\ c.query = "live"
    /\ c' = [c EXCEPT !.query = "cleared"]
Admit ==
    /\ c.phase = "retiring" /\ c.query = "cleared"
    /\ c' = [c EXCEPT !.phase = "admitted", !.slot = 2,
        !.entry = IF Fault = "module-clear" THEN @ ELSE "empty"]
FillNewSlot ==
    /\ c.phase = "admitted" /\ c.entry = "empty"
    /\ c' = [c EXCEPT !.entry = "new"]
CompleteOld(kind) ==
    /\ c.callback = "pending"
    /\ LET allowed == c.slot = 1
            \/ (kind = "fill" /\ Fault = "module-fill")
            \/ (kind = "delete" /\ Fault = "module-delete")
            \/ (kind = "notify" /\ Fault = "module-notify") IN
        c' = [c EXCEPT !.callback = "done",
            !.entry = IF ~allowed \/ kind = "notify" THEN @ ELSE IF kind = "fill" THEN "old" ELSE "empty",
            !.staleEffect = @ \/ (allowed /\ c.phase # "active")]
Next == Retire \/ ClearQuery \/ Admit \/ FillNewSlot
    \/ (\E kind \in {"fill", "delete", "notify"} : CompleteOld(kind))
Spec == Init /\ [][Next]_vars
ModuleCachesAreCurrent == c.phase = "admitted" => c.entry # "old"
ModuleCallbacksAreCurrent == ~c.staleEffect
NeverDeliverOldAfterNew == ~(c.phase = "admitted" /\ c.entry = "new" /\ c.callback = "done")
=============================================================================
