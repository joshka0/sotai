// Instances and scripted traces of the EF01 flush-actor model (EF01.qnt).
// Socket faults, no storage faults: the acknowledgement checks.
module EF01_safe { import EF01(legacy=false, guardGeneration=true, guardPeer=true, bypassMailbox=false, dropOwedEdits=false, protocolFaults=true, storageFaults=false, closing=false, overflowFaults=false, ignoreOverflow=false, capacity=2).* from "./EF01" }
module EF01_legacy { import EF01(legacy=true, guardGeneration=false, guardPeer=false, bypassMailbox=false, dropOwedEdits=false, protocolFaults=true, storageFaults=false, closing=false, overflowFaults=false, ignoreOverflow=false, capacity=2).* from "./EF01" }
module EF01_peer_plant { import EF01(legacy=false, guardGeneration=true, guardPeer=false, bypassMailbox=false, dropOwedEdits=false, protocolFaults=true, storageFaults=false, closing=false, overflowFaults=false, ignoreOverflow=false, capacity=2).* from "./EF01" }
// Storage faults, no socket faults: the copy-safety checks.
module EF01_storage { import EF01(legacy=false, guardGeneration=true, guardPeer=true, bypassMailbox=false, dropOwedEdits=false, protocolFaults=false, storageFaults=true, closing=false, overflowFaults=false, ignoreOverflow=false, capacity=4).* from "./EF01" }
module EF01_bypass_plant { import EF01(legacy=false, guardGeneration=true, guardPeer=true, bypassMailbox=true, dropOwedEdits=false, protocolFaults=false, storageFaults=true, closing=false, overflowFaults=false, ignoreOverflow=false, capacity=4).* from "./EF01" }
module EF01_drop_plant { import EF01(legacy=false, guardGeneration=true, guardPeer=true, bypassMailbox=false, dropOwedEdits=true, protocolFaults=false, storageFaults=true, closing=false, overflowFaults=false, ignoreOverflow=false, capacity=4).* from "./EF01" }

// A session that closes with the server holding everything its copy holds: the copy is cleared through the actor.
module EF01_close { import EF01(legacy=false, guardGeneration=true, guardPeer=true, bypassMailbox=false, dropOwedEdits=false, protocolFaults=false, storageFaults=true, closing=true, overflowFaults=false, ignoreOverflow=false, capacity=4).* from "./EF01" }
// Plants for the closing session: a local edit skips the mailbox (the old direct clear), or the actor never stores it.
module EF01_close_bypass_plant { import EF01(legacy=false, guardGeneration=true, guardPeer=true, bypassMailbox=true, dropOwedEdits=false, protocolFaults=false, storageFaults=true, closing=true, overflowFaults=false, ignoreOverflow=false, capacity=4).* from "./EF01" }
module EF01_close_drop_plant { import EF01(legacy=false, guardGeneration=true, guardPeer=true, bypassMailbox=false, dropOwedEdits=true, protocolFaults=false, storageFaults=true, closing=true, overflowFaults=false, ignoreOverflow=false, capacity=4).* from "./EF01" }

// Mailbox overflow and `close`: a full mailbox records a drop, and the fiber applies `overflow` and `close` after the message it took.
module EF01_overflow { import EF01(legacy=false, guardGeneration=true, guardPeer=true, bypassMailbox=false, dropOwedEdits=false, protocolFaults=false, storageFaults=true, closing=false, overflowFaults=true, ignoreOverflow=false, capacity=2).* from "./EF01" }
// Plant: a dropped message is forgotten, so the actor can clear a copy whose edit it never saw.
module EF01_overflow_plant { import EF01(legacy=false, guardGeneration=true, guardPeer=true, bypassMailbox=false, dropOwedEdits=false, protocolFaults=false, storageFaults=true, closing=false, overflowFaults=true, ignoreOverflow=true, capacity=2).* from "./EF01" }

// Scripted traces for the replay. A script names the actions in order.
module EF01_witness_base {
  import EF01(legacy=false, guardGeneration=true, guardPeer=true, bypassMailbox=false, dropOwedEdits=false, protocolFaults=false, storageFaults=false, closing=closingSession, overflowFaults=overflowSession, ignoreOverflow=false, capacity=2 + (if (overflowSession) 0 else 2)).* from "./EF01"
  const script: List[str]
  const closingSession: bool
  const overflowSession: bool
  var turn: int
  def at(name: str): bool = turn < script.length() and script.nth(turn) == name
  action initWitness = all { init, turn' = 0 }
  action WConnectWritable = all { at("ConnectWritable"), ConnectWritable, turn' = turn + 1 }
  action WSettle = all { at("Settle"), Settle, turn' = turn + 1 }
  action WSendUpdate = all { at("SendUpdate"), SendUpdate, turn' = turn + 1 }
  action WProcessUpdate = all { at("ProcessUpdate"), ProcessUpdate, turn' = turn + 1 }
  action WSendProbe = all { at("SendProbe"), SendProbe, turn' = turn + 1 }
  action WProcessProbe = all { at("ProcessProbe"), ProcessProbe, turn' = turn + 1 }
  action WReceiveStep2 = all { at("ReceiveStep2"), ReceiveStep2, turn' = turn + 1 }
  action WDeliverStep2 = all { at("DeliverStep2"), DeliverStep2, turn' = turn + 1 }
  action WReceiveStep1 = all { at("ReceiveStep1"), ReceiveStep1, turn' = turn + 1 }
  action WDeliverStep1 = all { at("DeliverStep1"), DeliverStep1, turn' = turn + 1 }
  action WLocalMixed = all { at("LocalMixed"), LocalMixed, turn' = turn + 1 }
  action WClearDone = all { at("ClearDone"), ClearDone, turn' = turn + 1 }
  action WWriteDone = all { at("WriteDone"), WriteDone, turn' = turn + 1 }
  action WCleanDone = all { at("CleanDone"), CleanDone, turn' = turn + 1 }
  action WClose = all { at("Close"), Close, turn' = turn + 1 }
  action WIdle = all { turn >= script.length(), s' = s, turn' = turn }
  action stepWitness = any { WConnectWritable, WSettle, WSendUpdate, WProcessUpdate, WSendProbe, WProcessProbe, WReceiveStep2,
    WDeliverStep2, WReceiveStep1, WDeliverStep1, WLocalMixed, WClearDone, WWriteDone, WCleanDone, WClose, WIdle }
}
// The edit is typed while the clear runs.
module EF01_witness { import EF01_witness_base(overflowSession = false, closingSession = false, script = List("ConnectWritable", "Settle", "SendUpdate", "ProcessUpdate", "SendProbe", "ProcessProbe", "ReceiveStep2",
    "DeliverStep2", "ReceiveStep1", "DeliverStep1",
    "LocalMixed", "ClearDone", "WriteDone", "SendUpdate", "ProcessUpdate", "SendProbe",
    "ProcessProbe", "ReceiveStep2", "DeliverStep2", "ReceiveStep1", "DeliverStep1",
    "ClearDone", "CleanDone")).* from "./EF01" }
// The server covers the document before the first sync is settled: the clear still waits for `Settle`.
module EF01_witness_late { import EF01_witness_base(overflowSession = false, closingSession = false, script = List("ConnectWritable", "SendUpdate", "ProcessUpdate", "SendProbe", "ProcessProbe",
  "ReceiveStep2", "DeliverStep2", "ReceiveStep1", "DeliverStep1", "Settle", "ClearDone", "CleanDone")).* from "./EF01" }
// The edit is typed while the record is being removed: the copy is written again and the page is listed again.
module EF01_witness_clean { import EF01_witness_base(overflowSession = false, closingSession = false, script = List("ConnectWritable", "Settle", "SendUpdate", "ProcessUpdate", "SendProbe", "ProcessProbe",
  "ReceiveStep2", "DeliverStep2", "ReceiveStep1", "DeliverStep1", "ClearDone", "LocalMixed", "CleanDone", "WriteDone")).* from "./EF01" }
// The user's last write lands while the closing session's copy is being deleted: it is stored again and the page is listed.
module EF01_witness_close { import EF01_witness_base(overflowSession = false, closingSession = true, script = List("LocalMixed", "ClearDone", "WriteDone")).* from "./EF01" }
// Mailbox of two: while the clear runs, an edit, a step 2 and a step 1 arrive (the step 1 is dropped), then `close` (dropped too).
// The clear ends, the edit is taken, the overflow step stores the document, the rest of the mailbox is taken, then the dropped close ends the fiber.
module EF01_witness_overflow { import EF01_witness_base(overflowSession = true, closingSession = false, script = List("ConnectWritable", "Settle", "SendUpdate", "ProcessUpdate", "SendProbe", "ProcessProbe", "ReceiveStep2",
    "DeliverStep2", "ReceiveStep1", "DeliverStep1",
    "LocalMixed", "SendUpdate", "ProcessUpdate", "SendProbe", "ProcessProbe", "ReceiveStep2", "DeliverStep2", "ReceiveStep1", "DeliverStep1",
    "Close", "ClearDone", "WriteDone", "WriteDone")).* from "./EF01" }

// Scripted runs, executed by `quint test` (check.py).
module EF01_runs {
  import EF01(legacy=false, guardGeneration=true, guardPeer=true, bypassMailbox=false, dropOwedEdits=false, protocolFaults=true, storageFaults=false, closing=false, overflowFaults=false, ignoreOverflow=false, capacity=2).* from "./EF01"
  // A first flush without an edit in flight.
  run writableClears = init.then(ConnectWritable).then(Settle).then(SendUpdate).then(ProcessUpdate).then(SendProbe)
    .then(ProcessProbe).then(ReceiveStep2).then(DeliverStep2).then(ReceiveStep1).then(DeliverStep1)
    .then(ClearDone).then(CleanDone)
    .expect(not(s.retained) and not(s.dirty))
  // The user types while the clear runs. The edit is stored again, confirmed again, and the copy is cleared again.
  run editDuringClear = init.then(ConnectWritable).then(Settle).then(SendUpdate).then(ProcessUpdate).then(SendProbe)
    .then(ProcessProbe).then(ReceiveStep2).then(DeliverStep2).then(ReceiveStep1).then(DeliverStep1)
    .then(LocalMixed).then(ClearDone).then(WriteDone)
    .then(SendUpdate).then(ProcessUpdate).then(SendProbe)
    .then(ProcessProbe).then(ReceiveStep2).then(DeliverStep2).then(ReceiveStep1).then(DeliverStep1)
    .then(ClearDone).then(CleanDone)
    .expect(not(s.retained) and not(s.dirty) and s.serverClock == 2)
}
module EF01_close_runs {
  import EF01(legacy=false, guardGeneration=true, guardPeer=true, bypassMailbox=false, dropOwedEdits=false, protocolFaults=false, storageFaults=true, closing=true, overflowFaults=false, ignoreOverflow=false, capacity=4).* from "./EF01"
  // A closing session with nothing typed: the clear ends, then the record is removed.
  run closeClears = init.then(ClearDone).then(CleanDone)
    .expect(not(s.retained) and not(s.dirty) and closingDone(s))
  // The last write lands while the closing session deletes its copy: the copy is written again and the page stays listed.
  run closeEditDuringClear = init.then(LocalMixed).then(ClearDone).then(WriteDone)
    .expect(s.retained and s.dirty and s.durClock == 2 and s.serverClock == 1 and closingDone(s))
}
