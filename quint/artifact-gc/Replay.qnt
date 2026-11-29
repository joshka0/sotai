// Scripted storage-boundary traces. Lifecycle.qnt separately explores all modeled transaction interleavings.
module ReplayBase {
  type Ref = { owner: int, rev: int, hash: int }
  const script: List[str]
  const concurrent: bool
  var refs: Set[Ref]
  var blobs: Set[int]
  var turn: int
  pure def pair(owner: int, hash: int): Set[Ref] = Set({owner:owner, rev:0, hash:hash}, {owner:owner, rev:1, hash:hash})
  action init = all { refs' = if (concurrent) pair(1,1).union(pair(2,1)) else Set(),
    blobs' = if (concurrent) Set(1) else Set(), turn' = 0 }
  def at(name: str): bool = turn < script.length() and script.nth(turn) == name
  action advance(name: str, rs: Set[Ref], bs: Set[int]): bool = all { at(name), refs'=rs, blobs'=bs, turn'=turn+1 }
  action Upload = advance("Upload",pair(1,1),Set(1))
  action Rewrite = advance("Rewrite",refs.filter(r => not(r.owner==1 and r.rev==0)).union(Set({owner:1,rev:0,hash:2},{owner:1,rev:2,hash:2})),Set(1,2))
  action Copy = advance("Copy",refs.union(pair(2,2)),blobs)
  action Trash = advance("Trash",refs.union(Set({owner:1,rev:3,hash:2})),blobs)
  action Restore = advance("Restore",refs.map(r => if (r.owner==1) r.with("owner",3) else r).union(Set({owner:3,rev:4,hash:2})),blobs)
  action PurgeCopy = advance("PurgeCopy",refs.filter(r => r.owner!=2),blobs)
  action PurgeRestored = advance("PurgeRestored",Set(),Set())
  action OrphanUpload = advance("OrphanUpload",refs,blobs)
  action Rollback = advance("Rollback",refs,blobs)
  action SpaceUpload = advance("SpaceUpload",pair(4,1),Set(1))
  action SpaceTrash = advance("SpaceTrash",refs.union(Set({owner:4,rev:2,hash:1})),blobs)
  action SpacePurge = advance("SpacePurge",Set(),Set())
  action RemoveA = advance("RemoveA",refs,blobs)
  action RemoveB = advance("RemoveB",refs,blobs)
  action FlushA = advance("FlushA",refs,blobs)
  action StartFlushB = advance("StartFlushB",refs,blobs)
  action CommitA = advance("CommitA",refs.filter(r => r.owner!=1),blobs)
  action FinishFlushB = advance("FinishFlushB",refs,blobs)
  action CommitB = advance("CommitB",Set(),Set())
  action StartWriter = advance("StartWriter",refs,blobs)
  action CommitWriter = advance("CommitWriter",refs.union(pair(3,1)),blobs)
  action CommitDelete = advance("CommitDelete",refs.filter(r => r.owner!=2),blobs)
  action CancelB = advance("CancelB",refs,blobs)
  action TouchA = advance("TouchA",refs,blobs)
  action StartReplace = advance("StartReplace",refs,blobs)
  action CommitTouchA = advance("CommitTouchA",refs,blobs)
  action FinishReplace = advance("FinishReplace",refs.filter(r => not(r.owner==1 and r.rev==0)).union(Set({owner:1,rev:0,hash:1},{owner:1,rev:2,hash:1})),blobs)
  action TouchB = advance("TouchB",refs,blobs)
  action StartWriteBytes = advance("StartWriteBytes",refs,blobs)
  action CommitTouchB = advance("CommitTouchB",refs,blobs)
  action FinishWriteBytes = advance("FinishWriteBytes",refs.filter(r => not(r.owner==2 and r.rev==0)).union(Set({owner:2,rev:0,hash:1},{owner:2,rev:2,hash:1})),blobs)
  action Idle = all { turn >= script.length(), refs'=refs, blobs'=blobs, turn'=turn }
  action step = any { Upload,Rewrite,Copy,Trash,Restore,PurgeCopy,PurgeRestored,OrphanUpload,Rollback,
    SpaceUpload,SpaceTrash,SpacePurge,RemoveA,RemoveB,FlushA,StartFlushB,CommitA,FinishFlushB,CommitB,
    StartWriter,CommitWriter,CommitDelete,CancelB,
    TouchA,StartReplace,CommitTouchA,FinishReplace,TouchB,StartWriteBytes,CommitTouchB,FinishWriteBytes,Idle }
  val safe = refs.forall(r => blobs.contains(r.hash))
  val collected = blobs.forall(h => refs.exists(r => r.hash==h))
  temporal finished = (turn < script.length()).leadsTo(turn == script.length())
  temporal live = step.weakFair((turn,refs,blobs)) implies finished
}
module LifecycleReplay { import ReplayBase(concurrent=false, script=List("Upload","Rewrite","Copy","Trash","Restore","PurgeCopy","PurgeRestored","OrphanUpload","Rollback","SpaceUpload","SpaceTrash","SpacePurge")).* from "./Replay" }
module ConcurrentReplay { import ReplayBase(concurrent=true, script=List("RemoveA","RemoveB","FlushA","StartFlushB","CommitA","FinishFlushB","CommitB")).* from "./Replay" }
module WriterReplay { import ReplayBase(concurrent=true, script=List("RemoveA","FlushA","CommitA","StartWriter","RemoveB","StartFlushB","CommitWriter","FinishFlushB","CommitDelete")).* from "./Replay" }
module CancelReplay { import ReplayBase(concurrent=true, script=List("RemoveA","RemoveB","FlushA","StartFlushB","CommitA","FinishFlushB","CancelB")).* from "./Replay" }
module TouchReplaceReplay { import ReplayBase(concurrent=true, script=List("TouchA","StartReplace","CommitTouchA","FinishReplace","TouchB","StartWriteBytes","CommitTouchB","FinishWriteBytes")).* from "./Replay" }
