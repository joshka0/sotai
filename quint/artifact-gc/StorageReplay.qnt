// These schedules specialize Lifecycle's transitions. They do not duplicate storage decisions.
module StorageScript {
  const case: str
  const plan: List[str]
  import Lifecycle(n=2,hashes=1,scenario=case,lockGc=true,lockWriter=true,keepVersions=true,
    gcHistory=true,overRetain=false,foreignKeys=true,allowCommit=true,skipGc=false,pageFirst=true) as Model from "./Lifecycle"
  val safe=Model::safe
  val collected=Model::collected
  val history=Model::history
  val noRefusedCommit=Model::noRefusedCommit
  val gcSound=Model::gcSound
  var turn: int
  def at(name: str): bool = turn < plan.length() and plan.nth(turn)==name
  action initStorage=all {Model::init,turn'=0}
  action BeginA=all {at("BeginA"),Model::BeginFor(1),turn'=turn+1}
  action BeginB=all {at("BeginB"),Model::BeginFor(2),turn'=turn+1}
  action RowA=all {at("RowA"),Model::RowFor(1),turn'=turn+1}
  action RowB=all {at("RowB"),Model::RowFor(2),turn'=turn+1}
  action UpsertB=all {at("UpsertB"),Model::UpsertFor(2),turn'=turn+1}
  action LinkA=all {at("LinkA"),Model::LinkFor(1),turn'=turn+1}
  action LinkB=all {at("LinkB"),Model::LinkFor(2),turn'=turn+1}
  action ChooseA=all {at("ChooseA"),Model::ChooseGcFor(1),turn'=turn+1}
  action ChooseB=all {at("ChooseB"),Model::ChooseGcFor(2),turn'=turn+1}
  action LockA=all {at("LockA"),Model::LockGcFor(1),turn'=turn+1}
  action LockB=all {at("LockB"),Model::LockGcFor(2),turn'=turn+1}
  action CheckA=all {at("CheckA"),Model::CheckGcFor(1),turn'=turn+1}
  action CheckB=all {at("CheckB"),Model::CheckGcFor(2),turn'=turn+1}
  action DeleteA=all {at("DeleteA"),Model::DeleteBlobFor(1),turn'=turn+1}
  action DeleteB=all {at("DeleteB"),Model::DeleteBlobFor(2),turn'=turn+1}
  action CommitA=all {at("CommitA"),Model::CommitFor(1),turn'=turn+1}
  action CommitB=all {at("CommitB"),Model::CommitFor(2),turn'=turn+1}
  action IdleStorage=all {turn>=plan.length(),Model::Idle,turn'=turn}
  action stepStorage=any {BeginA,BeginB,RowA,RowB,UpsertB,LinkA,LinkB,ChooseA,ChooseB,
    LockA,LockB,CheckA,CheckB,DeleteA,DeleteB,CommitA,CommitB,IdleStorage}
}
module StorageRemovers { import StorageScript(case="removers",plan=List("BeginA","RowA","LinkA","BeginB","RowB","LinkB",
  "ChooseA","LockA","CheckA","ChooseB","CommitA","LockB","CheckB","DeleteB","CommitB")).* from "./StorageReplay" }
module StorageWriter { import StorageScript(case="writer",plan=List("BeginA","RowA","LinkA","BeginB","UpsertB","ChooseA",
  "LinkB","CommitB","LockA","CheckA","CommitA")).* from "./StorageReplay" }
module StorageCopy { import StorageScript(case="copy",plan=List("BeginA","RowA","LinkA","BeginB","ChooseA","LockA","CheckA",
  "DeleteA","CommitA","RowB")).* from "./StorageReplay" }
