// Types of the EF01 flush-actor model (EF01.qnt).
module EF01Types {
  type Frame = { gen: int, kind: str, seq: int, clock: int, ds: Set[int] }
  type Reply = { gen: int, kind: str, clock: int, ds: Set[int] }
  type Checkpoint = { seq: int, ds: Set[int] }
  // kind: local | status | step1 | step2 | peer | settled | abort | giveup
  type Msg = { kind: str, gen: int, up: bool, clock: int, ds: Set[int], coalesce: bool }
  type State = {
    // World: the socket, the server, and the document as typed.
    epoch: int, connected: bool, role1: bool, role2: bool, downgraded: bool,
    seq: int, clock: int, ds: Set[int], serverClock: int, serverDs: Set[int], sentSeq: int,
    out: List[Frame], replies: List[Reply], pending: List[Reply], probeCount: int,
    unsolicited: bool, statusPending: bool, crashed: bool, settleSent: bool, abortSent: bool, giveUpSent: bool,
    editedDuringClear: bool,
    // The mailbox, and the actor state that only the actor changes.
    mailbox: List[Msg], busy: str, aConn: bool, aGen: int, aSettled: bool, aAborted: bool,
    gaveUp: bool, failed: bool, owed: bool,
    // Fiber loop (overflowFaults): `stage` 0 = at the top of the loop, 1 = finishing the message it took, 2 = the overflow step, 3 = the close step.
    aClosed: bool, ended: bool, stage: int, dropOver: bool, dropClose: bool, closeSent: bool,
    // Acknowledgement bookkeeping (the pure AckState).
    mine: int, inserts: List[int], deletes: List[Checkpoint], seenClock: int, seenDs: Set[int],
    probes: List[int], through: int, pClock: int, pDs: Set[int],
    // Storage: the copy on disk and the unsynced-documents record.
    retained: bool, dirty: bool, durClock: int, durDs: Set[int], snapClock: int, snapDs: Set[int]
  }
}
