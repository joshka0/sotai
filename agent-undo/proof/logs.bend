import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws

def play_append(events: List<&2, K.Op>, +more: List<&2, K.Op>, +cap: Nat, +s: K.Session) -> {K.play(List.append(&2, K.Op, events, more), cap, s) == K.play(more, cap, K.play(events, cap, s)) : K.Session}:
  match events:
    case Nil{}: {==}
    case Con{+ev, +rest}: play_append(rest, more, cap, K.step_session(s, ev, cap))

def world_append(events: List<&2, K.WOp>, +more: List<&2, K.WOp>, +cap: Nat, +w: K.World) -> {K.play_world(List.append(&2, K.WOp, events, more), cap, w) == K.play_world(more, cap, K.play_world(events, cap, w)) : K.World}:
  match events:
    case Nil{}: {==}
    case Con{+ev, +rest}: world_append(rest, more, cap, K.step_world(ev, cap, w))

def swept_redo(swept: K.Swept, order: K.Order, +clock: Nat) -> {K.next_screen(K.order_of(K.swept_world(swept, order, clock)), True{}) == None{} : Maybe<&2, Nat>}:
  match swept order:
    case K.Swept{ss, rs} K.Order{done, undone}: {==}

def origin_clears(w: K.World, +o: K.Origin, +sets: List<&2, Nat>) -> {K.next_screen(K.order_of(K.world_undo_by(w, o, sets)), True{}) == None{} : Maybe<&2, Nat>}:
  match w:
    case K.World{+screens, +order, +clock}: swept_redo(K.sweep(screens, o, sets), order, clock)
