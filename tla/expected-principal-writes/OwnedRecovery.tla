------------------------ MODULE OwnedRecovery ------------------------
EXTENDS Naturals, FiniteSets
CONSTANTS Users, PreserveOwner, GateForeignLoad, RetainUnowned,
  CapturedCleanup, OwnerPageTupleKey, MetadataVersion, PagesStore, DirtyStore, YNamespacePrefix
Unowned == "unowned"
Unset == "unset"
Owners == Users \cup {Unowned}
Key(owner, page) == IF OwnerPageTupleKey THEN <<owner,page>> ELSE page
VARIABLES names, document, cookie, changes, retired, stage, sourceOwner, captured,
  reads, writes, copies, clears
vars == <<names,document,cookie,changes,retired,stage,sourceOwner,captured,reads,writes,copies,clears>>
Init ==
 /\ names = [owner \in Users |-> Key(owner,"page")]
 /\ document \in Users /\ cookie \in Users /\ changes = 0 /\ retired = FALSE
 /\ stage = "idle" /\ sourceOwner = Unset /\ captured = Unset
 /\ reads = {} /\ writes = {} /\ copies = {} /\ clears = {}
ChangeCookie ==
 /\ changes = 0 /\ \E u \in Users: cookie' = u /\ u # cookie
 /\ changes' = 1
 /\ UNCHANGED <<names,document,retired,stage,sourceOwner,captured,reads,writes,copies,clears>>
BeginLoad(owner) ==
 /\ ~retired /\ stage = "idle" /\ owner \in Owners
 /\ (owner = document \/ (~GateForeignLoad /\ owner \in Users))
 /\ sourceOwner' = owner /\ captured' = IF PreserveOwner THEN owner ELSE cookie
 /\ stage' = "loading"
 /\ UNCHANGED <<names,document,cookie,changes,retired,reads,writes,copies,clears>>
CompleteLoad ==
 /\ stage = "loading" /\ stage' = "loaded"
 /\ reads' = reads \cup {[owner |-> sourceOwner, recipient |-> document]}
 /\ UNCHANGED <<names,document,cookie,changes,retired,sourceOwner,captured,writes,copies,clears>>
Send ==
 /\ ~retired /\ stage = "loaded" /\ captured = cookie
 /\ stage' = "accepted"
 /\ writes' = writes \cup {[owner |-> sourceOwner, actor |-> cookie]}
 /\ UNCHANGED <<names,document,cookie,changes,retired,sourceOwner,captured,reads,copies,clears>>
Refuse ==
 /\ stage = "loaded" /\ captured # cookie
 /\ stage' = "refused" /\ retired' = TRUE
 /\ UNCHANGED <<names,document,cookie,changes,sourceOwner,captured,reads,writes,copies,clears>>
Retire ==
 /\ ~retired /\ retired' = TRUE
 /\ UNCHANGED <<names,document,cookie,changes,stage,sourceOwner,captured,reads,writes,copies,clears>>
CopyAssignedId ==
 /\ stage = "accepted" /\ stage' = "copied"
 /\ copies' = copies \cup {[source |-> sourceOwner, target |-> IF PreserveOwner THEN sourceOwner ELSE cookie]}
 /\ UNCHANGED <<names,document,cookie,changes,retired,sourceOwner,captured,reads,writes,clears>>
Acknowledge ==
 /\ stage = "copied" /\ stage' = "done"
 /\ clears' = clears \cup {[source |-> sourceOwner, target |-> IF CapturedCleanup THEN sourceOwner ELSE cookie]}
 /\ UNCHANGED <<names,document,cookie,changes,retired,sourceOwner,captured,reads,writes,copies>>
DiscardLegacy ==
 /\ ~RetainUnowned
 /\ clears' = clears \cup {[source |-> Unowned, target |-> Unowned]}
 /\ UNCHANGED <<names,document,cookie,changes,retired,stage,sourceOwner,captured,reads,writes,copies>>
Next == ChangeCookie \/ (\E owner \in Owners: BeginLoad(owner)) \/ CompleteLoad
 \/ Send \/ Refuse \/ Retire \/ CopyAssignedId \/ Acknowledge \/ DiscardLegacy
Spec == Init /\ [][Next]_vars
NamespacesSeparate == \A a,b \in Users: a # b => names[a] # names[b]
OnlyOwnerLoads == \A r \in reads: r.owner = r.recipient
RecordOwnerAdmitted == \A w \in writes: w.owner = w.actor
CopiesKeepOwner == \A c \in copies: c.source = c.target
CleanupKeepsOwner == \A c \in clears: c.source = c.target
LegacyRetained == \A c \in clears: c.source # Unowned
StorageContract == MetadataVersion = 2 /\ PagesStore = "owned-pages"
 /\ DirtyStore = "owned-dirty" /\ YNamespacePrefix = "sotai-y2:"
=============================================================================
