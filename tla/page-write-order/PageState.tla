----------------------------- MODULE PageState ------------------------------
(* Constants, variables and the commit of one write transaction.           *)
EXTENDS PageDocs, Sequences, FiniteSets

CONSTANTS
    Active,                 \* optional requests in this run
    Edits,                  \* labels the collab room can type
    QuietTicks,             \* the 90 s quiet period, in abstract ticks
    RoomReopens,            \* how often the room may close when idle and open again
    \* Protocol rules (PROTOCOL.md). TRUE is the protocol.
    ReadUnderLock,          \* rule 1: the flush reads the row with FOR UPDATE
    MergeUnderLock,         \* rule 2: a flush merges into the locked snapshot
    SnapshotInSameTx,       \* rule 3: body and ydoc_state in one transaction
    CheckDeletedUnderLock,  \* rule 4: a write refuses a deleted page under the lock
    ExplicitVersionInTx,    \* rule 6: an explicit version row is in the write transaction
    TimerArmsOnCommit,      \* rule 7: the 90 s timer starts at a flush commit ...
    TimerRestarts,          \* rule 7: ... and each flush commit restarts it
    ReplaceKeepsTombstones, \* rule 8: a restore is a diff applied to the snapshot
    AuthzBeforeRow,         \* rule 12: lock order authz tail, then row lock
    ReplaceThroughRoom,     \* rule 13: a replace also applies to the live room
    RetryUntilCommit,       \* rule 14: a failed flush retries until it commits
    AuthzEventInTx,         \* rule 15: the authz event commits with the content ...
    AuthzEventWritten,      \* rule 15: ... and it is written at all
    RoomLoadsSnapshot,      \* rule 17: a room opens from the committed ydoc_state
    UndelReadsRow,          \* rule 18: a restore from trash reads the row, not the trash file
    AheadWrites,            \* rule 3a: snapshot-only stores of an unsaved room (bound)
    SnapshotOnlySetsFlag,   \* rule 3a: a snapshot-only store sets ydoc_ahead ...
    SnapshotWriteClearsFlag, \* rule 3a: ... a write that stores its own snapshot clears it ...
    FlaggedOpenDirty        \* rule 3a: ... and a room that opens on a flagged row saves

OptionalActors == {"put", "put2", "mcp", "relink", "restore", "move", "trash"}
BodyActors == {"put", "put2", "mcp", "relink", "restore"}
Paths == {"p1", "p2"}

VARIABLES
    \* Postgres, committed
    pgDoc,        \* ydoc_state
    pgBody,       \* page_content body
    bodyDoc,      \* ghost: the Yjs document the committed body is the text of
    pgRev,        \* page_content rev
    pgLoc,        \* node path
    pgDel,        \* page is in the trash
    versions,     \* page_versions: set of [rev, body]
    verJobs,      \* explicit versions still to insert (rule 6 mutant)
    authzEvents,  \* revs whose authorization event is committed
    authzLate,    \* revs whose event a second transaction still has to write
    ahead,        \* page_content.ydoc_ahead: the snapshot holds room edits the body lacks
    aheadWrites,  \* snapshot-only stores of an unsaved room so far
    rowLock,      \* holder of the page_content row lock, or "none"
    authz,        \* holder of the authorization transaction tail, or "none"
    \* collab room (server/collab.ts)
    roomOpen, roomDoc, dirty,
    roomCycles,   \* how often the room closed and opened again
    roomPend,     \* a committed replace the room has still to apply (EmptyDoc: none)
    fpc,          \* flush state
    fRead,        \* snapshot the flush read
    fNew,         \* snapshot a split flush still has to write (rule 3 mutant)
    fails,        \* failed flush attempts (rule 14 mutant)
    \* 90 s version timer
    vt,           \* "off" or "armed"
    vtLeft,       \* ticks until the timer fires
    quietFor,     \* ghost: ticks since the last flush commit
    firedEarly,   \* ghost: the timer fired less than QuietTicks after a commit
    \* requests
    pc,           \* [OptionalActors -> state]
    \* ghosts for the properties
    hist,         \* hist[r+1] = [loc, del, body, by] committed at rev r
    everAlive,    \* items that were live in some committed body
    replaced,     \* items a later writer removed after it read them
    explicitRevs, \* revs that an explicit event committed
    replaceKilled, \* items a REST PUT, MCP update or restore removes by its spec
    lastRestore   \* [rev, body, killed] of the last restore of a version

dbVars == <<pgDoc, pgBody, bodyDoc, pgRev, pgLoc, pgDel, versions, verJobs,
            authzEvents, authzLate, hist, everAlive, replaced, explicitRevs,
            ahead, aheadWrites>>
roomVars == <<roomOpen, roomDoc, roomCycles, roomPend, dirty, fpc, fRead, fNew, fails>>
timeVars == <<vt, vtLeft, quietFor, firedEarly>>
reqVars == <<pc, replaceKilled, lastRestore>>
vars == <<dbVars, rowLock, authz, roomVars, timeVars, reqVars>>

HistAt(r) == hist[r + 1]
TypeOK ==
    /\ Active \subseteq OptionalActors
    /\ pgRev \in Nat
    /\ pgLoc \in Paths
    /\ pgDel \in BOOLEAN
    /\ ahead \in BOOLEAN
    /\ rowLock \in OptionalActors \cup {"room", "none"}
    /\ authz \in {"move", "trash", "none"}
    /\ fpc \in {"idle", "lock", "commit", "snap", "retry"}
    /\ vt \in {"off", "armed"}
    /\ vtLeft \in 0..QuietTicks
    /\ Len(hist) = pgRev + 1

Init ==
    /\ pgDoc = Doc0
    /\ pgBody = Text(Doc0)
    /\ bodyDoc = Doc0
    /\ pgRev = 0
    /\ pgLoc = "p1"
    /\ pgDel = FALSE
    /\ versions = {[rev |-> 0, body |-> Text(Doc0)]}
    /\ verJobs = {}
    /\ authzEvents = {}
    /\ authzLate = {}
    /\ ahead = FALSE
    /\ aheadWrites = 0
    /\ roomCycles = 0
    /\ rowLock = "none"
    /\ authz = "none"
    /\ roomOpen = TRUE
    /\ roomDoc = Doc0
    /\ roomPend = EmptyDoc
    /\ dirty = FALSE
    /\ fpc = "idle"
    /\ fRead = Doc0
    /\ fNew = Doc0
    /\ fails = 0
    /\ vt = "off"
    /\ vtLeft = 0
    /\ quietFor = 0
    /\ firedEarly = FALSE
    /\ pc = [a \in OptionalActors |-> "idle"]
    /\ hist = <<[loc |-> "p1", del |-> FALSE, body |-> Text(Doc0), by |-> "init"]>>
    /\ everAlive = Alive(Doc0)
    /\ replaced = {}
    /\ explicitRevs = {}
    /\ replaceKilled = {}
    /\ lastRestore = [rev |-> -1, body |-> {}, killed |-> {}]

\* One committed write transaction. It sets every variable in dbVars and
\* the row. `doc` is the new document, `snap` what ydoc_state gets, and
\* `observed` the items the writer read before it removed any. A
\* structural write also writes its authorization event (rule 15).
\* `stores`: the write stores a snapshot built with its body, which clears
\* ydoc_ahead (rule 3a); a write that keeps the locked snapshot keeps it.
Commit(who, doc, snap, loc, del, observed, explicit, structural, stores) ==
    LET rev    == pgRev + 1
        body   == Text(doc)
        killed == Alive(bodyDoc) \ Alive(doc)
    IN /\ pgDoc' = snap
       /\ pgBody' = body
       /\ bodyDoc' = doc
       /\ pgRev' = rev
       /\ pgLoc' = loc
       /\ pgDel' = del
       /\ versions' = IF explicit /\ ExplicitVersionInTx
                      THEN versions \cup {[rev |-> rev, body |-> body]}
                      ELSE versions
       /\ verJobs' = IF explicit /\ ~ExplicitVersionInTx
                     THEN verJobs \cup {rev} ELSE verJobs
       /\ authzEvents' = IF structural /\ AuthzEventWritten /\ AuthzEventInTx
                         THEN authzEvents \cup {rev} ELSE authzEvents
       /\ authzLate' = IF structural /\ AuthzEventWritten /\ ~AuthzEventInTx
                       THEN authzLate \cup {rev} ELSE authzLate
       /\ hist' = Append(hist, [loc |-> loc, del |-> del, body |-> body, by |-> who])
       /\ everAlive' = everAlive \cup Alive(doc)
       /\ replaced' = replaced \cup (killed \cap observed)
       /\ explicitRevs' = IF explicit THEN explicitRevs \cup {rev} ELSE explicitRevs
       /\ ahead' = IF stores /\ SnapshotWriteClearsFlag THEN FALSE ELSE ahead
       /\ aheadWrites' = aheadWrites

\* Rule 4: the trash flag, read on the locked row.
RefusedDeleted == CheckDeletedUnderLock /\ pgDel
=============================================================================
