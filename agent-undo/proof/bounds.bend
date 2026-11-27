import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N

def stack_length(st: K.Stack) -> Nat:
  match st:
    case K.Stack{d, u}: List.length(&2, K.Entry, d)

def take_bound(xs: List<&2, K.Entry>, +cap: Nat) -> {Nat.is_le(List.length(&2, K.Entry, List.take(&2, K.Entry, xs, cap)), cap) == True{} : Bool}:
  match xs cap:
    case Nil{} 0n: {==}
    case Nil{} 1n+p: {==}
    case Con{x, rest} 0n: {==}
    case Con{x, +rest} 1n+(+p): take_bound(rest, p)

def pick_length(c: Bool, +yes: List<&2, K.Entry>, +no: List<&2, K.Entry>, +cap: Nat, +hy: {Nat.is_le(List.length(&2, K.Entry, yes), cap) == True{} : Bool}, +hn: {Nat.is_le(List.length(&2, K.Entry, no), cap) == True{} : Bool}) -> {Nat.is_le(List.length(&2, K.Entry, Bool.pick(List<&2, K.Entry>, c, yes, no)), cap) == True{} : Bool}:
  match c:
    case True{}: hy
    case False{}: hn

def without_bound(done: List<&2, K.Entry>, +o: K.Origin) -> {Nat.is_le(List.length(&2, K.Entry, K.without_origin(done, o)), List.length(&2, K.Entry, done)) == True{} : Bool}:
  match done:
    case Nil{}: {==}
    case Con{K.Entry{+i, +eo, +t, +k, +cs}, +rest}:
      +tail = K.without_origin(rest, o)
      +ih = without_bound(rest, o)
      pick_length(K.origin_eq(eo, o), tail, K.Entry{i, eo, t, k, cs} <> tail, 1n+List.length(&2, K.Entry, rest), N.le_trans(List.length(&2, K.Entry, tail), List.length(&2, K.Entry, rest), 1n+List.length(&2, K.Entry, rest), ih, N.le_succ(List.length(&2, K.Entry, rest))), ih)

def observe_actor_bound(effects: List<&2, Nat>, cs: List<&2, K.Change>, +cap: Nat, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +i: Nat, +o: K.Origin, +t: Nat, +h: {Nat.is_le(List.length(&2, K.Entry, done), cap) == True{} : Bool}) -> {Nat.is_le(stack_length(K.observe_actor(effects, cs, cap, K.Stack{done, undone}, i, o, t)), cap) == True{} : Bool}:
  match effects cs:
    case Con{x, xs} cs2: take_bound(K.Entry{i, o, t, K.BarrierStep{}, Nil{}} <> done, cap)
    case Nil{} Nil{}: h
    case Nil{} Con{+c, +rest}: take_bound(K.Entry{i, o, t, K.LocalStep{}, c <> rest} <> done, cap)

def observe_bound(o: K.Origin, +cap: Nat, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +i: Nat, +t: Nat, +b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +fx: List<&2, Nat>, +h: {Nat.is_le(List.length(&2, K.Entry, done), cap) == True{} : Bool}) -> {Nat.is_le(stack_length(K.observe_step(cap, K.Stack{done, undone}, K.Step{i, o, t, b, a, fx})), cap) == True{} : Bool}:
  match o:
    case K.System{}: h
    case K.Person{}: observe_actor_bound(fx, K.diff(b, a), cap, done, undone, i, K.Person{}, t, h)
    case K.Agent{}: observe_actor_bound(fx, K.diff(b, a), cap, done, undone, i, K.Agent{}, t, h)

def undo_local_bound(bad: List<&2, Nat>, +e: K.Entry, +rest: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +patch: List<&2, K.Slot>, +cap: Nat, +h: {Nat.is_le(List.length(&2, K.Entry, rest), cap) == True{} : Bool}) -> {Nat.is_le(stack_length(Laws.stack_of(K.undo_local(bad, e, rest, undone, patch))), cap) == True{} : Bool}:
  match bad:
    case Nil{}: h
    case Con{f, fs}: h

def undo_bound(done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +cur: List<&2, K.Slot>, +cap: Nat, +h: {Nat.is_le(List.length(&2, K.Entry, done), cap) == True{} : Bool}) -> {Nat.is_le(stack_length(Laws.stack_of(K.undo(K.Stack{done, undone}, cur))), cap) == True{} : Bool}:
  match done:
    case Nil{}: N.le_zero(cap)
    case Con{K.Entry{+i, +o, +t, k, +cs}, +rest}:
      match k:
        case K.BarrierStep{}: N.le_trans(List.length(&2, K.Entry, rest), 1n+List.length(&2, K.Entry, rest), cap, N.le_succ(List.length(&2, K.Entry, rest)), h)
        case K.LocalStep{}: undo_local_bound(K.mismatches(cs, cur, True{}), K.Entry{i, o, t, K.LocalStep{}, cs}, rest, undone, K.patch_of(cs, True{}), cap, N.le_trans(List.length(&2, K.Entry, rest), 1n+List.length(&2, K.Entry, rest), cap, N.le_succ(List.length(&2, K.Entry, rest)), h))

def redo_local_bound(bad: List<&2, Nat>, +cap: Nat, +e: K.Entry, +done: List<&2, K.Entry>, +rest: List<&2, K.Entry>, +patch: List<&2, K.Slot>, +h: {Nat.is_le(List.length(&2, K.Entry, done), cap) == True{} : Bool}) -> {Nat.is_le(stack_length(Laws.stack_of(K.redo_local(bad, cap, e, done, rest, patch))), cap) == True{} : Bool}:
  match bad:
    case Nil{}: take_bound(e <> done, cap)
    case Con{f, fs}: h

def redo_bound(undone: List<&2, K.Entry>, +cap: Nat, +done: List<&2, K.Entry>, +cur: List<&2, K.Slot>, +h: {Nat.is_le(List.length(&2, K.Entry, done), cap) == True{} : Bool}) -> {Nat.is_le(stack_length(Laws.stack_of(K.redo(cap, K.Stack{done, undone}, cur))), cap) == True{} : Bool}:
  match undone:
    case Nil{}: h
    case Con{K.Entry{+i, +o, +t, k, +cs}, +rest}:
      match k:
        case K.BarrierStep{}: h
        case K.LocalStep{}: redo_local_bound(K.mismatches(cs, cur, False{}), cap, K.Entry{i, o, t, K.LocalStep{}, cs}, done, rest, K.patch_of(cs, False{}), h)

def origin_result_bound(acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>, +cap: Nat, +h: {Nat.is_le(List.length(&2, K.Entry, done), cap) == True{} : Bool}) -> {Nat.is_le(stack_length(Laws.origin_stack(K.origin_result(acc, o, done))), cap) == True{} : Bool}:
  match acc:
    case K.FieldAcc{patch, skipped}: N.le_trans(List.length(&2, K.Entry, K.without_origin(done, o)), List.length(&2, K.Entry, done), cap, without_bound(done, o), h)

def origin_pick_bound(c: Bool, +acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +cap: Nat, +h: {Nat.is_le(List.length(&2, K.Entry, done), cap) == True{} : Bool}) -> {Nat.is_le(stack_length(Laws.origin_stack(Bool.pick(Unit -> K.OriginUndo, c, u => K.origin_result(acc, o, done), u => K.OriginUndo{K.Stack{done, undone}, None{}, 0n, 0n, Nil{}})(Unit{}))), cap) == True{} : Bool}:
  match c:
    case True{}: origin_result_bound(acc, o, done, cap, h)
    case False{}: h

def origin_bound(+done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +o: K.Origin, +cur: List<&2, K.Slot>, +sets: List<&2, Nat>, +cap: Nat, +h: {Nat.is_le(List.length(&2, K.Entry, done), cap) == True{} : Bool}) -> {Nat.is_le(stack_length(Laws.origin_stack(K.undo_origin(K.Stack{done, undone}, o, cur, sets))), cap) == True{} : Bool}:
  origin_pick_bound(K.has_origin(done, o), K.field_go(K.origin_fields(List.reverse(&2, K.Entry, done), o, Nil{}), o, done, List.reverse(&2, K.Entry, done), cur, sets, K.FieldAcc{Nil{}, Nil{}}), o, done, undone, cap, h)

def session_length(st: K.Stack, +ui: List<&2, K.Slot>, +clock: Nat) -> {List.length(&2, K.Entry, Laws.done_of(K.Session{ui, st, clock})) == stack_length(st) : Nat}:
  match st:
    case K.Stack{d, u}: {==}

def pressed_length(p: K.Pressed, +ui: List<&2, K.Slot>, +clock: Nat) -> {List.length(&2, K.Entry, Laws.done_of(K.pressed_session(p, ui, clock))) == stack_length(Laws.stack_of(p)) : Nat}:
  match p:
    case K.Pressed{K.Stack{d, u}, outcome}: {==}

def origin_length(r: K.OriginUndo, +ui: List<&2, K.Slot>, +clock: Nat) -> {List.length(&2, K.Entry, Laws.done_of(K.origin_session(r, ui, clock))) == stack_length(Laws.origin_stack(r)) : Nat}:
  match r:
    case K.OriginUndo{K.Stack{d, u}, patch, n, k, skipped}: {==}

def step_bound(s: K.Session, +ev: K.Op, +cap: Nat, +h: {Nat.is_le(List.length(&2, K.Entry, Laws.done_of(s)), cap) == True{} : Bool}) -> {Nat.is_le(List.length(&2, K.Entry, Laws.done_of(K.step_session(s, ev, cap))), cap) == True{} : Bool}:
  match s:
    case K.Session{+ui, K.Stack{+done, +undone}, +clock}:
      match ev:
        case K.Act{+o, +t, +edits, +fx}:
          +after = K.apply(edits, ui)
          +st2 = K.observe_step(cap, K.Stack{done, undone}, K.Step{clock, o, t, ui, after, fx})
          %Equal.sym(Nat, List.length(&2, K.Entry, Laws.done_of(K.Session{after, st2, 1n+clock})), stack_length(st2), session_length(st2, after, 1n+clock)) : {Nat.is_le(_, cap) == True{} : Bool}
          observe_bound(o, cap, done, undone, clock, t, ui, after, fx, h)
        case K.PressUndo{}:
          +p = K.undo(K.Stack{done, undone}, ui)
          %Equal.sym(Nat, List.length(&2, K.Entry, Laws.done_of(K.pressed_session(p, ui, clock))), stack_length(Laws.stack_of(p)), pressed_length(p, ui, clock)) : {Nat.is_le(_, cap) == True{} : Bool}
          undo_bound(done, undone, ui, cap, h)
        case K.PressRedo{}:
          +p = K.redo(cap, K.Stack{done, undone}, ui)
          %Equal.sym(Nat, List.length(&2, K.Entry, Laws.done_of(K.pressed_session(p, ui, clock))), stack_length(Laws.stack_of(p)), pressed_length(p, ui, clock)) : {Nat.is_le(_, cap) == True{} : Bool}
          redo_bound(undone, cap, done, ui, h)
        case K.UndoBy{+o, +sets}:
          +r = K.undo_origin(K.Stack{done, undone}, o, ui, sets)
          %Equal.sym(Nat, List.length(&2, K.Entry, Laws.done_of(K.origin_session(r, ui, clock))), stack_length(Laws.origin_stack(r)), origin_length(r, ui, clock)) : {Nat.is_le(_, cap) == True{} : Bool}
          origin_bound(done, undone, o, ui, sets, cap, h)
        case K.Reset{}: N.le_zero(cap)

def play_bound(events: List<&2, K.Op>, +cap: Nat, +s: K.Session, +h: {Nat.is_le(List.length(&2, K.Entry, Laws.done_of(s)), cap) == True{} : Bool}) -> {Nat.is_le(List.length(&2, K.Entry, Laws.done_of(K.play(events, cap, s))), cap) == True{} : Bool}:
  match events:
    case Nil{}: h
    case Con{+ev, +rest}: play_bound(rest, cap, K.step_session(s, ev, cap), step_bound(s, ev, cap, h))
