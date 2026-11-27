// Review draft. Transactions and page identities are separate. Upsert, row lock,
// reference mutation, GC lock, GC predicate, DELETE lock, and COMMIT are separate steps.
module Lifecycle {
  const n: int
  const hashes: int
  const scenario: str
  const lockGc: bool
  const lockWriter: bool
  const keepVersions: bool
  const gcHistory: bool
  const overRetain: bool
  const foreignKeys: bool
  const allowCommit: bool
  const skipGc: bool
  // The writer's lock order on an existing page (ADR 0045, amended 2026-11-17): true = the page row first, then the
  // blob upsert; false = the upsert first, as before the fix (the deadlock witness of jos-artifact-deadlock-sfq).
  const pageFirst: bool
  type Ref = {owner: int, rev: int, hash: int}
  type Tx = {phase: str, op: str, source: int, dest: int, hash: int, wanted: int,
    row: int, exclusive: Set[int], shared: Set[int], add: Set[Ref], rem: Set[Ref],
    made: Set[int], gone: Set[int], todo: Set[int], saved: Set[Ref]}
  var refs: Set[Ref]
  var blobs: Set[int]
  var tx: int -> Tx
  var restored: Set[Ref]
  var refused: bool
  pure val ids = 1.to(n)
  pure val hs = 1.to(hashes)
  pure val empty: Tx = {phase:"idle",op:"",source:0,dest:0,hash:1,wanted:0,row:0,
    exclusive:Set(),shared:Set(),add:Set(),rem:Set(),made:Set(),gone:Set(),todo:Set(),saved:Set()}
  pure def pair(p: int, a: int, b: int): Set[Ref] = Set({owner:p,rev:0,hash:a},{owner:p,rev:1,hash:b})
  pure val initial = if (scenario == "birth" or scenario == "orphan" or scenario == "rollback") Set()
    else if (scenario == "removers") pair(1,1,1).union(pair(2,1,1))
    else if (scenario == "scale" or scenario == "deadlock") pair(1,1,2).union(pair(2,1,2))
    else if (scenario == "history" or scenario == "historyRace") pair(1,2,1)
    else pair(1,1,1)
  action init = all {refs'=initial,blobs'=initial.map(r=>r.hash),tx'=ids.mapBy(_=>empty),restored'=Set(),refused'=false}
  def own(p: int): Set[Ref] = refs.filter(r=>r.owner==p)
  def view(i: int): Set[Ref] = refs.exclude(tx.get(i).rem).union(tx.get(i).add)
  def bytes(i: int): Set[int] = blobs.union(tx.get(i).made).exclude(tx.get(i).gone)
  def canExclusive(i: int,h: int): bool = ids.exclude(Set(i)).forall(j=>
    not(tx.get(j).exclusive.contains(h)) and not(tx.get(j).shared.contains(h)))
  def canShare(i: int,h: int): bool = ids.exclude(Set(i)).forall(j=>not(tx.get(j).exclusive.contains(h)))
  def canRow(i: int,p: int): bool = ids.exclude(Set(i)).forall(j=>tx.get(j).row!=p)
  pure def operation(i: int): str =
    if (scenario=="removers" or scenario=="deadlock") "remove"
    // An ordinary page write (properties or body) keeps its artifact reference, but the collector still fires on the
    // UPDATE (migration 078 line 46) and locks the old blob at COMMIT while it holds the page row.
    else if (scenario=="touchReplace") (if(i==1) "touch" else "rewrite")
    else if (scenario=="scale") (if(i==3) "upload" else "remove")
    else if (scenario=="writer" or scenario=="copy") (if(i==1) "remove" else if(scenario=="writer") "upload" else "copy")
    else if (scenario=="history" or scenario=="historyRace") (if(i==1) "restore" else "rewrite")
    else if (scenario=="rewrite") "rewrite"
    else if (scenario=="orphan") "orphan"
    else if (scenario=="rollback") "rollback"
    else "upload"
  pure def sourceOf(i: int): int = if(scenario=="copy" or scenario=="historyRace" or scenario=="touchReplace") 1 else if(scenario=="history" and i==2) 2 else i
  pure def destOf(i: int): int = if(scenario=="history" or (scenario=="historyRace" and i==1)) 2 else if(scenario=="historyRace" or scenario=="touchReplace") 1 else i
  pure def writer(op: str): bool = Set("upload","rewrite","orphan","rollback").contains(op)
  // A writer of an existing page that takes the page row before it upserts the blob.
  pure def rowBeforeUpsert(op: str): bool = op=="rewrite" and pageFirst
  // Operations that add no reference, so Link needs no FK share lock.
  pure val noShare = Set("remove","orphan","rollback","touch")
  action BeginFor(i: int): bool = {
    nondet h = hs.oneOf()
    val op=operation(i)
    all {tx.get(i).phase=="idle",
      // A later transaction edits the restored page, not a second isolated identity.
      scenario!="history" or i==1 or own(2).exists(r=>r.rev==0),
      tx'=tx.set(i,empty.with("phase",if(writer(op) and not(rowBeforeUpsert(op))) "upsert" else "row").with("op",op)
        .with("source",sourceOf(i)).with("dest",destOf(i)).with("hash",h)),
      refs'=refs,blobs'=blobs,restored'=restored,refused'=refused}
  }
  action Begin = { nondet i=ids.oneOf(); BeginFor(i) }

  action UpsertFor(i: int): bool = {
    val t=tx.get(i)
    all {t.phase=="upsert",not(lockWriter) or canExclusive(i,t.hash),
      tx'=tx.set(i,t.with("exclusive",if(lockWriter) Set(t.hash) else Set())
        .with("made",if(blobs.contains(t.hash)) Set() else Set(t.hash))
        .with("phase",if(t.op=="rewrite" and not(pageFirst)) "row" else "link")),
      refs'=refs,blobs'=blobs,restored'=restored,refused'=refused}
  }
  action Upsert = { nondet i=ids.oneOf(); UpsertFor(i) }

  action RowFor(i: int): bool = {
    val t=tx.get(i)
    val found=own(t.source).exists(r=>r.rev==0)
    all {t.phase=="row",canRow(i,t.source),
      tx'=tx.set(i,if(found) t.with("row",t.source).with("phase",if(rowBeforeUpsert(t.op)) "upsert" else "link") else empty.with("phase","done")),
      refs'=refs,blobs'=blobs,restored'=restored,refused'=refused}
  }
  action Row = { nondet i=ids.oneOf(); RowFor(i) }

  action LinkFor(i: int): bool = {
    val t=tx.get(i)
    val old=own(t.source)
    val cur=old.filter(r=>r.rev==0)
    val h=if(writer(t.op)) t.hash else if(cur==Set()) 1 else cur.map(r=>r.hash).fold(1,(_,a)=>a)
    val rev=if(old==Set()) 1 else old.map(r=>r.rev).fold(0,(a,b)=>if(a>b) a else b)+1
    val saved=old.filter(r=>r.rev>0).map(r=>r.with("owner",t.dest))
    val adds=if(t.op=="remove" or t.op=="orphan" or t.op=="rollback" or t.op=="touch") Set()
      else if(t.op=="upload" or t.op=="copy") pair(t.dest,h,h)
      else if(t.op=="restore") cur.map(r=>r.with("owner",t.dest)).union(if(keepVersions) saved else Set())
        .union(Set({owner:t.dest,rev:rev,hash:h}))
      else Set({owner:t.source,rev:0,hash:h},{owner:t.source,rev:rev,hash:h})
    val removes=if(t.op=="remove" or t.op=="restore") old else if(t.op=="rewrite") cur else Set()
    // The collector of a touch targets the page's current hash: the trigger reads OLD.artifact_sha256.
    val fired=if(t.op=="touch") cur.map(r=>r.hash) else Set()
    all {t.phase=="link", noShare.contains(t.op) or canShare(i,h),
      tx'=tx.set(i,t.with("phase",if(t.op=="rollback") "rollback" else "gc")
        .with("shared",if(foreignKeys and adds!=Set()) Set(h) else Set())
        .with("add",adds).with("rem",removes).with("saved",if(t.op=="restore") saved else Set())
        .with("todo",removes.map(r=>r.hash).union(t.made).union(fired))),
      refs'=refs,blobs'=blobs,restored'=restored,refused'=(refused or not(adds.forall(r=>bytes(i).contains(r.hash))))}
  }
  action Link = { nondet i=ids.oneOf(); LinkFor(i) }

  action ChooseGcFor(i: int): bool = {
    nondet h=hs.oneOf()
    val t=tx.get(i)
    all {t.phase=="gc",t.todo.contains(h),tx'=tx.set(i,t.with("phase","lockgc").with("wanted",h)),
      refs'=refs,blobs'=blobs,restored'=restored,refused'=refused}
  }
  action ChooseGc = { nondet i=ids.oneOf(); ChooseGcFor(i) }

  action LockGcFor(i: int): bool = {
    val t=tx.get(i)
    all {t.phase=="lockgc",not(lockGc) or canExclusive(i,t.wanted),
      tx'=tx.set(i,t.with("phase","checkgc").with("exclusive",if(lockGc) t.exclusive.union(Set(t.wanted)) else t.exclusive)),
      refs'=refs,blobs'=blobs,restored'=restored,refused'=refused}
  }
  action LockGc = { nondet i=ids.oneOf(); LockGcFor(i) }

  action CheckGcFor(i: int): bool = {
    val t=tx.get(i)
    // An unrelated, non-artifact page version always exists in the over-retention witness.
    val unused=not(overRetain) and not(view(i).exists(r=>r.hash==t.wanted and (gcHistory or r.rev==0)))
    all {t.phase=="checkgc",
      tx'=tx.set(i,t.with("phase",if(unused and not(skipGc)) "delete" else "gc")
        .with("todo",t.todo.exclude(Set(t.wanted)))),
      refs'=refs,blobs'=blobs,restored'=restored,refused'=refused}
  }
  action CheckGc = { nondet i=ids.oneOf(); CheckGcFor(i) }

  action DeleteBlobFor(i: int): bool = {
    val t=tx.get(i)
    // DELETE itself locks the row, even when the earlier explicit lock is planted out.
    all {t.phase=="delete",canExclusive(i,t.wanted),
      tx'=tx.set(i,t.with("phase","gc").with("gone",t.gone.union(Set(t.wanted)))
        .with("exclusive",t.exclusive.union(Set(t.wanted)))),
      refs'=refs,blobs'=blobs,restored'=restored,refused'=refused}
  }
  action DeleteBlob = { nondet i=ids.oneOf(); DeleteBlobFor(i) }

  action CommitFor(i: int): bool = {
    val t=tx.get(i)
    val after=refs.exclude(t.rem).union(t.add)
    val bs=blobs.union(t.made).exclude(t.gone)
    val valid=after.forall(r=>bs.contains(r.hash))
    all {t.phase=="gc",t.todo==Set(),allowCommit,
      refs'=if(foreignKeys and not(valid)) refs else after,
      blobs'=if(foreignKeys and not(valid)) blobs else bs,
      restored'=if(foreignKeys and not(valid)) restored else restored.union(t.saved),
      refused'=(refused or not(valid)),tx'=tx.set(i,empty.with("phase","done"))}
  }
  action Commit = { nondet i=ids.oneOf(); CommitFor(i) }

  // Wait-for edges include the content-row guard, writer upsert, FK share, collector lock and DELETE lock.
  def waitsFor(i: int,j: int): bool = {
    val a=tx.get(i)
    val b=tx.get(j)
    val exclusiveWanted=if(a.phase=="upsert" and lockWriter) Set(a.hash)
      else if((a.phase=="lockgc" and lockGc) or a.phase=="delete") Set(a.wanted) else Set()
    val sharedWanted=if(a.phase=="link" and not(noShare.contains(a.op)))
      (if(writer(a.op)) Set(a.hash) else own(a.source).filter(r=>r.rev==0).map(r=>r.hash)) else Set()
    i!=j and ((a.phase=="row" and a.source==b.row) or
      exclusiveWanted.intersect(b.exclusive.union(b.shared))!=Set() or sharedWanted.intersect(b.exclusive)!=Set())
  }
  def inCycle(i: int): bool = ids.exists(j=>waitsFor(i,j) and (waitsFor(j,i) or ids.exists(k=>waitsFor(j,k) and waitsFor(k,i))))
  action AbortFor(i: int): bool = {
    all {tx.get(i).phase=="rollback" or inCycle(i),tx'=tx.set(i,empty.with("phase","done")),
      refs'=refs,blobs'=blobs,restored'=restored,refused'=refused}
  }
  action Abort = { nondet i=ids.oneOf(); AbortFor(i) }

  action Idle = all {tx'=tx,refs'=refs,blobs'=blobs,restored'=restored,refused'=refused}
  action step=any {Begin,Upsert,Row,Link,ChooseGc,LockGc,CheckGc,DeleteBlob,Commit,Abort,Idle}
  val ended=ids.forall(i=>tx.get(i).phase=="done")
  val safe=refs.forall(r=>blobs.contains(r.hash))
  val collected=not(ended) or blobs.forall(h=>refs.exists(r=>r.hash==h))
  val history=restored.subseteq(refs)
  val noRefusedCommit=not(refused) and ids.forall(i=>view(i).forall(r=>bytes(i).contains(r.hash)))
  val gcSound=ids.forall(i=>tx.get(i).gone.forall(h=>not(view(i).exists(r=>r.hash==h))) and
    (tx.get(i).phase!="delete" or not(view(i).exists(r=>r.hash==tx.get(i).wanted))))
  val noWriterRace=not(ids.exists(i=>ids.exists(j=>i!=j and tx.get(j).phase=="link" and writer(tx.get(j).op) and
    tx.get(i).phase=="lockgc" and tx.get(i).wanted==tx.get(j).hash and not(view(i).exists(r=>r.hash==tx.get(i).wanted)))))
  val noCopyRace=not(ids.exists(i=>ids.exists(j=>i!=j and tx.get(j).phase=="row" and tx.get(j).op=="copy" and
    tx.get(i).phase=="lockgc" and tx.get(i).source==tx.get(j).source)))
  val noDeadlock=ids.forall(i=>not(inCycle(i)))
  val noHistoryRace=not(ids.exists(i=>ids.exists(j=>i!=j and tx.get(i).row==1 and
    tx.get(j).phase=="row" and tx.get(j).source==1)))
  temporal progress=true.leadsTo(ended)
  temporal eventualGc=hs.forall(h=>(blobs.contains(h) or ids.exists(i=>tx.get(i).made.contains(h)))
    .leadsTo(refs.exists(r=>r.hash==h) or (not(blobs.contains(h)) and ids.forall(i=>not(tx.get(i).made.contains(h))))))
  temporal fair=ids.forall(i=>all {
    BeginFor(i).weakFair((refs,blobs,tx,restored,refused)),
    UpsertFor(i).weakFair((refs,blobs,tx,restored,refused)),
    RowFor(i).weakFair((refs,blobs,tx,restored,refused)),
    LinkFor(i).weakFair((refs,blobs,tx,restored,refused)),
    ChooseGcFor(i).weakFair((refs,blobs,tx,restored,refused)),
    LockGcFor(i).weakFair((refs,blobs,tx,restored,refused)),
    CheckGcFor(i).weakFair((refs,blobs,tx,restored,refused)),
    DeleteBlobFor(i).weakFair((refs,blobs,tx,restored,refused)),
    CommitFor(i).weakFair((refs,blobs,tx,restored,refused)),
    AbortFor(i).weakFair((refs,blobs,tx,restored,refused))})
  temporal live=fair implies (progress and eventualGc)
}

module Small { import Lifecycle(n=2,hashes=1,scenario="removers",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module Scale { import Lifecycle(n=3,hashes=2,scenario="scale",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module Writer { import Lifecycle(n=2,hashes=1,scenario="writer",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module Copy { import Lifecycle(n=2,hashes=1,scenario="copy",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module History { import Lifecycle(n=2,hashes=2,scenario="history",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module Rewrite { import Lifecycle(n=1,hashes=2,scenario="rewrite",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module Birth { import Lifecycle(n=1,hashes=1,scenario="birth",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module Orphan { import Lifecycle(n=1,hashes=1,scenario="orphan",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module Rollback { import Lifecycle(n=1,hashes=1,scenario="rollback",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module Deadlock { import Lifecycle(n=2,hashes=2,scenario="deadlock",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module NoLock { import Lifecycle(n=2,hashes=1,scenario="removers",lockGc=false,lockWriter=true,keepVersions=true,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module LostHistory { import Lifecycle(n=2,hashes=2,scenario="history",lockGc=true,lockWriter=true,keepVersions=false,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module NoGc { import Lifecycle(n=2,hashes=1,scenario="removers",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=true,pageFirst=true).* from "./Lifecycle" }

module UnsafeWitness { import Lifecycle(n=1,hashes=2,scenario="rewrite",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=false,overRetain=false,foreignKeys=false,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module NoCommit { import Lifecycle(n=2,hashes=1,scenario="writer",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=false,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module FkMasksGc { import Lifecycle(n=1,hashes=2,scenario="rewrite",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=false,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module OverRetain { import Lifecycle(n=2,hashes=1,scenario="removers",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=true,overRetain=true,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module WriterNoLock { import Lifecycle(n=2,hashes=1,scenario="writer",lockGc=true,lockWriter=false,keepVersions=true,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module HistoryRace { import Lifecycle(n=2,hashes=2,scenario="historyRace",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module TouchReplace { import Lifecycle(n=2,hashes=1,scenario="touchReplace",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true).* from "./Lifecycle" }

module TouchReplaceOldOrder { import Lifecycle(n=2,hashes=1,scenario="touchReplace",lockGc=true,lockWriter=true,keepVersions=true,gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=false).* from "./Lifecycle" }
