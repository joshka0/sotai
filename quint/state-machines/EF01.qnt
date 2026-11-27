// Review draft. One flush actor owns the offline copy. Every input reaches it through its mailbox.
// Two edits, two probes, two socket generations, two tombstones, a mailbox of at most `capacity` messages (at most four).
// The fiber takes the next message as soon as it is idle, so a message waits only while a storage effect runs:
// every delivery and every storage result ends with `drain`, which runs the fiber until it blocks or the mailbox is empty,
// and then takes the idle step.
module EF01 {
  import EF01Types.* from "./EF01_types"
  const legacy: bool
  const guardGeneration: bool
  const guardPeer: bool
  // Plant: a local edit skips the mailbox and writes the actor state and the disk copy directly.
  const bypassMailbox: bool
  // Plant: the actor never stores an edit that arrived while it cleared the copy.
  const dropOwedEdits: bool
  // Scope: socket faults (viewer, downgrade, stray frames, reconnect) and storage faults (crash, failure, abort, timeout).
  // Each instance checks one group; the other group multiplies the state space without adding a fault to that check.
  const protocolFaults: bool
  const storageFaults: bool
  // Scope: a session that closes with the server holding everything its copy holds (collabOffline.ts). The actor
  // starts after its first step (`settled`: the clear runs), the socket is up, and the provider is gone from then
  // on: no frame is sent. `local` and `settled` are the only messages the closing session sends. Edits typed after
  // the actor is done (the copy is cleaned, a storage effect failed, or an edit made the acknowledgement pending
  // for good) arrive on a document that is destroyed right after.
  const closing: bool
  // Scope: mailbox overflow and `close`. A full mailbox does not disable the input: the shell accepts the call and records a drop
  // (`dropOver`, or `dropClose` for a `close`). After the fiber finished the message it took, it applies `overflow`; it applies a
  // dropped `close` only when the mailbox is empty (flushActor.ts, `loop`). `close` comes from the environment once, and nothing else is delivered after it
  // (flushDirtyDoc stops its listeners before it sends `close`). The fiber ends at the top of its loop when it is closed, idle and owes nothing.
  const overflowFaults: bool
  // Plant: a dropped message is forgotten instead of recorded.
  const ignoreOverflow: bool
  // Mailbox size. The fiber is eager, so the mailbox fills only while a storage effect runs.
  const capacity: int
  var s: State

  action init = s' = {
    epoch: if (closing) 1 else 0, connected: closing, role1: true, role2: true, downgraded: false,
    seq: 1, clock: 1, ds: Set(1), serverClock: 1, serverDs: if (closing) Set(1) else Set(), sentSeq: if (closing) 1 else 0,
    out: List(), replies: List(), pending: List(), probeCount: 0,
    unsolicited: false, statusPending: false, crashed: false, settleSent: closing, abortSent: false, giveUpSent: false,
    editedDuringClear: false,
    mailbox: List(), busy: if (closing) "clear" else "none", aConn: closing, aGen: if (closing) 1 else 0,
    aSettled: closing, aAborted: false,
    gaveUp: false, failed: false, owed: false,
    aClosed: false, ended: false, stage: 0, dropOver: false, dropClose: false, closeSent: false,
    mine: 1, inserts: List(1), deletes: List({ seq: 1, ds: Set(1) }),
    seenClock: if (closing) 1 else 0, seenDs: if (closing) Set(1) else Set(),
    probes: List(), through: 0, pClock: 1, pDs: Set(1),
    retained: true, dirty: true, durClock: 1, durDs: Set(1), snapClock: 0, snapDs: Set()
  }

  def msg(kind: str): Msg = { kind: kind, gen: 0, up: false, clock: 0, ds: Set(), coalesce: false }
  def enqueue(t: State, m: Msg): State = t.with("mailbox", t.mailbox.append(m))
  def canEnqueue(t: State): bool = overflowFaults or t.mailbox.length() < capacity

  def confirmedOf(t: State): bool =
    t.inserts.indices().forall(i => t.inserts.nth(i) <= t.seenClock) and t.mine <= t.seenClock and
    t.deletes.indices().forall(i => if (legacy) t.deletes.nth(i).seq <= t.through else t.deletes.nth(i).ds.subseteq(t.seenDs))
  def serverCovers(t: State, clock: int, ds: Set[int]): bool = clock <= t.serverClock and ds.subseteq(t.serverDs)
  def diskCovers(t: State, clock: int, ds: Set[int]): bool = t.retained and clock <= t.durClock and ds.subseteq(t.durDs)
  def hasLocalMessage(t: State): bool = t.mailbox.indices().exists(i => t.mailbox.nth(i).kind == "local")
  // A message left in the mailbox of a fiber that ended is lost; the overflow repair write must already hold its edit.
  def quiescent(t: State): bool = t.busy == "none" and (t.ended or not(hasLocalMessage(t)))

  // What the pure step does with one message (absorb in flushActor.pure.ts).
  def absorb(t: State, m: Msg): State = {
    val acceptFrame = not(guardGeneration) or (t.aConn and m.gen == t.aGen)
    if (m.kind == "local") t
      .with("mine", if (legacy) t.mine else m.clock).with("pClock", m.clock).with("pDs", m.ds).with("owed", true)
      .with("inserts", if (legacy) t.inserts else if (m.coalesce) List(m.clock) else t.inserts.append(m.clock))
      .with("deletes", if (m.coalesce) List({ seq: m.clock, ds: m.ds }) else t.deletes.append({ seq: m.clock, ds: Set(m.clock) }))
    else if (m.kind == "status") (if (m.up) t.with("aConn", true).with("aGen", m.gen)
      else t.with("aConn", false).with("probes", List())
        .with("seenClock", if (guardGeneration) 0 else t.seenClock)
        .with("seenDs", if (guardGeneration) Set() else t.seenDs))
    else if (m.kind == "step1") t
      .with("seenClock", if (acceptFrame) m.clock else t.seenClock)
      .with("through", if (legacy and acceptFrame and t.probes.length() > 0) t.probes.head() else t.through)
      .with("probes", if (legacy and acceptFrame and t.probes.length() > 0) t.probes.tail() else t.probes)
    else if (m.kind == "step2") t.with("seenDs", if (not(legacy) and acceptFrame) t.seenDs.union(m.ds) else t.seenDs)
    else if (m.kind == "peer") t
      .with("seenClock", if (guardPeer) t.seenClock else t.pClock)
      .with("seenDs", if (guardPeer) t.seenDs else t.pDs)
    else if (m.kind == "settled") t.with("aSettled", true)
    else if (m.kind == "abort") t.with("aAborted", true)
    else if (m.kind == "giveup") t.with("gaveUp", true)
    else if (m.kind == "overflow") t.with("gaveUp", true).with("owed", true)
    else if (m.kind == "close") t.with("aClosed", true)
    else t
  }

  // What the pure step does next (schedule in flushActor.pure.ts): at most one storage effect runs.
  // The unsynced record is removed only at idle: a message still in the mailbox may be an edit to write first.
  def schedule(t: State, atIdle: bool): State =
    if (t.busy != "none") t
    else if (t.owed and not(t.failed) and not(dropOwedEdits))
      t.with("busy", "write").with("owed", false).with("snapClock", t.clock).with("snapDs", t.ds)
    else if (not(t.gaveUp) and not(t.aAborted) and t.aSettled and t.aConn and confirmedOf(t) and t.retained)
      t.with("busy", "clear")
    else if (atIdle and not(t.retained) and t.dirty and not(t.failed)) t.with("busy", "clean")
    else t

  // The fiber takes one message when no storage effect runs. Four takes empty a mailbox of four.
  def pop(t: State): State =
    if (t.busy == "none" and t.mailbox.length() > 0) schedule(absorb(t.with("mailbox", t.mailbox.tail()), t.mailbox.head()), false)
    else t
  def idleStep(t: State): State = if (t.busy == "none" and t.mailbox.length() == 0) schedule(t, true) else t
  def drainOld(t: State): State = idleStep(pop(pop(pop(pop(t)))))

  // The loop of the fiber (flushActor.ts), one transition at a time. `finished` is isFinished, checked at the top only.
  def finished(t: State): bool = t.aClosed and t.busy == "none" and (not(t.owed) or t.failed)
  // The end of the handle of one message: the idle step when the mailbox is empty, then the overflow step after a message
  // taken from the mailbox. A dropped `close` waits for an empty mailbox (the top of the loop): it must not overtake a queued edit.
  def afterHandle(t: State): State =
    if (t.stage == 1 and t.dropOver) schedule(absorb(t.with("dropOver", false), msg("overflow")), false).with("stage", 2)
    else t.with("stage", 0)
  def endHandle(t: State): State =
    if (t.mailbox.length() == 0 and schedule(t, true) != t) schedule(t, true) else afterHandle(t)
  def advanceOnce(t: State): State =
    if (t.busy != "none" or t.ended) t
    else if (t.stage != 0) endHandle(t)
    else if (finished(t)) t.with("ended", true)
    else if (t.dropClose and t.mailbox.length() == 0) schedule(absorb(t.with("dropClose", false), msg("close")), false).with("stage", 3)
    else if (t.mailbox.length() > 0) schedule(absorb(t.with("mailbox", t.mailbox.tail()), t.mailbox.head()), false).with("stage", 1)
    else t
  def advance2(t: State): State = advanceOnce(advanceOnce(t))
  def advance4(t: State): State = advance2(advance2(t))
  def drainLoop(t: State): State = advance4(advance4(advance4(t)))
  def drain(t: State): State = if (overflowFaults) drainLoop(t) else drainOld(t)

  // Full mailbox: the shell accepts the call and records the drop. After `close` nothing is delivered but `close` itself.
  def deliver(t: State, m: Msg): State =
    if (not(overflowFaults)) drain(enqueue(t, m))
    else if (t.ended or (t.closeSent and m.kind != "close")) t
    else if (t.mailbox.length() < capacity) drain(enqueue(t, m))
    else if (ignoreOverflow) t
    else if (m.kind == "close") t.with("dropClose", true)
    else t.with("dropOver", true)

  // The closing session's actor is done (isClosingDone in flushActor.pure.ts): the shell sends `close` and nothing more reaches it.
  def closingDone(t: State): bool =
    closing and not(t.crashed) and t.busy == "none" and not(t.owed) and
    ((not(t.retained) and not(t.dirty)) or t.failed or not(confirmedOf(t)))
  // After a crash the next flush is the headless one: the socket exists again.
  def socketOpen(t: State): bool = not(closing) or t.crashed

  val confirmed = confirmedOf(s)
  val ackSound = not(confirmed) or serverCovers(s, s.pClock, s.pDs)
  val copySafe = not(quiescent(s)) or s.failed or diskCovers(s, s.clock, s.ds) or serverCovers(s, s.clock, s.ds)
  // The edit typed while the copy was being cleared is on disk, on the server, or its holder has failed or died.
  val editKept = not(s.editedDuringClear) or not(quiescent(s)) or s.failed or s.crashed or
    diskCovers(s, 2, Set(1, 2)) or serverCovers(s, 2, Set(1, 2))
  val safe = ackSound

  action ConnectWritable = all {
    not(s.connected), s.epoch < 2, canEnqueue(s),
    s' = deliver(s.with("epoch", s.epoch + 1).with("connected", true).with("sentSeq", 0)
      .with("role1", if (s.epoch == 0) true else s.role1).with("role2", true),
      msg("status").with("up", true).with("gen", s.epoch + 1))
  }
  action ConnectViewer = all {
    protocolFaults, not(s.connected), s.epoch < 2, canEnqueue(s),
    s' = deliver(s.with("epoch", s.epoch + 1).with("connected", true).with("sentSeq", 0)
      .with("role1", if (s.epoch == 0) false else s.role1).with("role2", false),
      msg("status").with("up", true).with("gen", s.epoch + 1))
  }
  action Downgrade = all {
    protocolFaults, s.connected, not(s.downgraded),
    s' = s.with("role1", if (s.epoch == 1) false else s.role1)
      .with("role2", if (s.epoch == 2) false else s.role2).with("downgraded", true)
  }
  // The user types. The document changes at once; the actor learns of it through the mailbox.
  action LocalMixed = {
    nondet coalesce = Set(true, false).oneOf()
    val typed = msg("local").with("clock", 2).with("ds", Set(1, 2)).with("coalesce", coalesce)
    all {
      s.seq == 1, not(closingDone(s)), not(s.closeSent),
      if (bypassMailbox) {
        val t = absorb(s.with("seq", 2).with("clock", 2).with("ds", Set(1, 2)), typed).with("owed", false)
        s' = t.with("editedDuringClear", s.editedDuringClear or s.busy == "clear")
          .with("durClock", if (s.retained) 2 else s.durClock).with("durDs", if (s.retained) Set(1, 2) else s.durDs)
      } else all {
        canEnqueue(s),
        s' = deliver(s.with("seq", 2).with("clock", 2).with("ds", Set(1, 2))
          .with("editedDuringClear", s.editedDuringClear or s.busy == "clear"), typed)
      }
    }
  }
  action SendUpdate = all {
    socketOpen(s), s.connected, s.sentSeq < s.seq, s.out.length() < 4,
    s' = s.with("out", s.out.append({gen: s.epoch, kind: "update", seq: s.seq, clock: s.clock, ds: s.ds})).with("sentSeq", s.seq)
  }
  action SendProbe = all {
    socketOpen(s), s.connected, s.probeCount < 2, s.out.length() < 4,
    s' = s.with("out", s.out.append({gen: s.epoch, kind: "probe", seq: s.seq, clock: s.clock, ds: s.ds}))
      .with("probes", if (legacy) s.probes.append(s.seq) else s.probes).with("probeCount", s.probeCount + 1)
  }
  action ProcessUpdate = {
    val frame = if (s.out.length() > 0) s.out.head() else {gen: 0, kind: "none", seq: 0, clock: 0, ds: Set()}
    val writable = if (frame.gen == 1) s.role1 else s.role2
    all {
    s.out.length() > 0, s.out.head().kind == "update",
    s' = s.with("out", s.out.tail())
      .with("serverClock", if (writable and frame.clock > s.serverClock) frame.clock else s.serverClock)
      .with("serverDs", if (writable) s.serverDs.union(frame.ds) else s.serverDs)
    }
  }
  action ProcessProbe = {
    val frame = if (s.out.length() > 0) s.out.head() else {gen: 0, kind: "none", seq: 0, clock: 0, ds: Set()}
    all {
    s.out.length() > 0, s.out.head().kind == "probe", s.replies.length() < 4,
    s' = s.with("out", s.out.tail()).with("replies", s.replies
      .append({gen: frame.gen, kind: "step2", clock: s.serverClock, ds: s.serverDs})
      .append({gen: frame.gen, kind: "step1", clock: s.serverClock, ds: s.serverDs}))
    }
  }
  action Unsolicited = all {
    protocolFaults, s.connected, not(s.unsolicited), s.replies.length() < 4,
    s' = s.with("unsolicited", true).with("replies", s.replies.append({gen: s.epoch, kind: "step1", clock: s.serverClock, ds: s.serverDs}))
  }
  action ReceiveStep1 = all {
    s.replies.length() > 0, s.replies.head().kind == "step1", s.pending.length() < 4,
    s' = s.with("replies", s.replies.tail()).with("pending", s.pending.append(s.replies.head()))
  }
  action ReceiveStep2 = all {
    s.replies.length() > 0, s.replies.head().kind == "step2", s.pending.length() < 4,
    s' = s.with("replies", s.replies.tail()).with("pending", s.pending.append(s.replies.head()))
  }
  // The microtask that reports a frame to the actor: the frame joins the mailbox tagged with its socket generation.
  action DeliverStep1 = all {
    s.pending.length() > 0, s.pending.head().kind == "step1", canEnqueue(s),
    s' = deliver(s.with("pending", s.pending.tail()),
      msg("step1").with("gen", s.pending.head().gen).with("clock", s.pending.head().clock))
  }
  action DeliverStep2 = all {
    s.pending.length() > 0, s.pending.head().kind == "step2", canEnqueue(s),
    s' = deliver(s.with("pending", s.pending.tail()),
      msg("step2").with("gen", s.pending.head().gen).with("ds", s.pending.head().ds))
  }
  // Plant: a BroadcastChannel frame counted as server evidence.
  action PeerFrames = all { protocolFaults, s.connected, canEnqueue(s), s' = deliver(s, msg("peer")) }
  action Disconnect = all {
    protocolFaults, s.connected, s.epoch == 1,
    s' = s.with("connected", false).with("statusPending", true)
  }
  action StatusCallback = all {
    s.statusPending, canEnqueue(s),
    s' = deliver(s.with("statusPending", false), msg("status").with("up", false).with("gen", s.epoch))
  }
  action Settle = all { s.connected, not(s.settleSent), canEnqueue(s), s' = deliver(s.with("settleSent", true), msg("settled")) }
  // The caller closes the actor once, after it stopped its listeners.
  action Close = all { overflowFaults, not(s.closeSent), canEnqueue(s), s' = deliver(s.with("closeSent", true), msg("close")) }
  action Abort = all { storageFaults, not(closing), not(s.abortSent), canEnqueue(s), s' = deliver(s.with("abortSent", true), msg("abort")) }
  action GiveUp = all { storageFaults, not(closing), not(s.giveUpSent), canEnqueue(s), s' = deliver(s.with("giveUpSent", true), msg("giveup")) }

  // Results of the storage effect. The step for each result runs before the fiber takes the next message.
  action ClearDone = all {
    s.busy == "clear",
    s' = drain(schedule(s.with("busy", "none").with("retained", false).with("durClock", 0).with("durDs", Set()), false))
  }
  action ClearFailure = all {
    storageFaults, s.busy == "clear", s' = drain(s.with("busy", "none").with("gaveUp", true).with("failed", true))
  }
  action WriteDone = all {
    s.busy == "write",
    s' = drain(schedule(s.with("busy", "none").with("retained", true).with("dirty", true)
      .with("durClock", s.snapClock).with("durDs", s.snapDs), false))
  }
  action WriteFailure = all {
    storageFaults, s.busy == "write", s' = drain(s.with("busy", "none").with("gaveUp", true).with("failed", true))
  }
  action CleanDone = all { s.busy == "clean", s' = drain(schedule(s.with("busy", "none").with("dirty", false), false)) }
  action CleanFailure = all {
    storageFaults, s.busy == "clean", s' = drain(s.with("busy", "none").with("gaveUp", true).with("failed", true))
  }
  // The process dies once. Memory is lost; the disk copy stays. The document returns to what the disk holds.
  action Crash = {
    val clock = if (s.retained) s.durClock else 0
    val ds = if (s.retained) s.durDs else Set()
    all {
      storageFaults, not(s.crashed), s.dirty,
      s' = s.with("crashed", true).with("retained", true).with("durClock", clock).with("durDs", ds).with("connected", false).with("statusPending", false)
        .with("out", List()).with("replies", List()).with("pending", List()).with("mailbox", List())
        .with("settleSent", false).with("abortSent", false).with("giveUpSent", false)
        .with("busy", "none").with("aConn", false).with("aGen", 0).with("aSettled", false).with("aAborted", false)
        .with("gaveUp", false).with("failed", false).with("owed", false)
        .with("aClosed", false).with("ended", false).with("stage", 0).with("dropOver", false).with("dropClose", false).with("closeSent", false)
        .with("clock", clock).with("ds", ds).with("seq", clock).with("sentSeq", 0)
        .with("mine", clock).with("pClock", clock).with("pDs", ds)
        .with("inserts", if (clock > 0) List(clock) else List())
        .with("deletes", if (ds.size() > 0) List({ seq: clock, ds: ds }) else List())
        .with("seenClock", 0).with("seenDs", Set()).with("probes", List()).with("through", 0)
    }
  }
  action Idle = s' = s
  action step = any { ConnectWritable, ConnectViewer, Downgrade, LocalMixed, SendUpdate, SendProbe, ProcessUpdate,
    ProcessProbe, Unsolicited, ReceiveStep1, ReceiveStep2, DeliverStep1, DeliverStep2, PeerFrames, Disconnect, StatusCallback,
    Settle, Abort, GiveUp, Close, Crash, ClearDone, ClearFailure, WriteDone, WriteFailure, CleanDone, CleanFailure, Idle }
  action HealthyProbe = all { s.sentSeq == s.seq, s.out.length() == 0, SendProbe }
  action stepHealthy = any { ConnectWritable, Settle, SendUpdate, HealthyProbe, ProcessUpdate, ProcessProbe,
    ReceiveStep1, ReceiveStep2, DeliverStep1, DeliverStep2, ClearDone, WriteDone, CleanDone, Idle }
  temporal happyLiveness = and {
    ConnectWritable.weakFair(s), Settle.weakFair(s), SendUpdate.weakFair(s), HealthyProbe.weakFair(s), ProcessUpdate.weakFair(s),
    ProcessProbe.weakFair(s), ReceiveStep1.weakFair(s), ReceiveStep2.weakFair(s),
    DeliverStep1.weakFair(s), DeliverStep2.weakFair(s),
    ClearDone.weakFair(s), WriteDone.weakFair(s), CleanDone.weakFair(s)
  } implies eventually(not(s.retained) and not(s.dirty))
}
