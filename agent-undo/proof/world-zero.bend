import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./set-shape.bend as C

# At cap zero no order item can ever be created, including a redo item.
def empty() -> K.Order:
  K.Order{Nil{}, Nil{}}

def push(last: Maybe<&2, Nat>, +k: Nat) -> {K.record_push(last, 0n, empty(), k) == empty() : K.Order}:
  match last:
    case None{}: {==}
    case Some{+i}:
      %Equal.sym(Bool, Nat.is_eq(k, k), True{}, N.is_eq_refl(k)) : {K.Order{Bool.pick(Unit -> List<&2, K.Item>, _, u => Nil{}, u => [K.Item{k, i}])(Unit{}), Nil{}} == empty() : K.Order}
      {==}

def record(before: K.Summary, after: K.Summary, +k: Nat) -> {K.record_step(0n, empty(), k, before, after) == empty() : K.Order}:
  match before after:
    case K.Summary{+bd, +bu, +bl} K.Summary{+ad, +au, +al}:
      +pushed = Maybe.is_some(&2, Nat, al) && Bool.not(K.maybe_nat_eq(al, bl)) && Nat.is_eq(au, 0n)
      C.thunk(K.Order, z => {z == empty() : K.Order}, Nat.is_eq(ad, 0n) && (Nat.is_gt(bd, 0n) || Nat.is_gt(bu, au)), empty(), Bool.pick(Unit -> K.Order, pushed, u => K.record_push(al, 0n, empty(), k), u => empty())(Unit{}), {==}, C.thunk(K.Order, z => {z == empty() : K.Order}, pushed, K.record_push(al, 0n, empty(), k), empty(), push(al, k), {==}))

def act(s: Maybe<&2, K.Screen>, w: K.World, +o: K.Origin, +t: Nat, +edits: List<&2, K.Slot>, +fx: List<&2, Nat>, +h: {K.order_of(w) == empty() : K.Order}) -> {K.order_of(K.world_act(s, 0n, w, o, t, edits, fx)) == empty() : K.Order}:
  match s w:
    case None{} w2: h
    case Some{K.Screen{+k, +ui, +st}} K.World{ss, +order, +c}:
      %Equal.sym(K.Order, order, empty(), h) : {K.record_step(0n, _, k, K.summarize(st), K.summarize(K.observe_step(0n, st, K.Step{c, o, t, ui, K.apply(edits, ui), fx}))) == empty() : K.Order}
      record(K.summarize(st), K.summarize(K.observe_step(0n, st, K.Step{c, o, t, ui, K.apply(edits, ui), fx})), k)

def reset(s: Maybe<&2, K.Screen>, w: K.World, +h: {K.order_of(w) == empty() : K.Order}) -> {K.order_of(K.world_reset(s, 0n, w)) == empty() : K.Order}:
  match s w:
    case None{} w2: h
    case Some{K.Screen{+k, ui, +st}} K.World{ss, +order, c}:
      %Equal.sym(K.Order, order, empty(), h) : {K.record_step(0n, _, k, K.summarize(st), K.summarize(K.empty_stack())) == empty() : K.Order}
      record(K.summarize(st), K.summarize(K.empty_stack()), k)

def swept(r: K.Swept, +order: K.Order, +c: Nat, +h: {order == empty() : K.Order}) -> {K.order_of(K.swept_world(r, order, c)) == empty() : K.Order}:
  match r:
    case K.Swept{ss, +rs}:
      %Equal.sym(K.Order, order, empty(), h) : {K.after_origin_undo(_, rs) == empty() : K.Order}
      {==}

def undo_by(w: K.World, +o: K.Origin, +sets: List<&2, Nat>, +h: {K.order_of(w) == empty() : K.Order}) -> {K.order_of(K.world_undo_by(w, o, sets)) == empty() : K.Order}:
  match w:
    case K.World{+ss, +order, +c}: swept(K.sweep(ss, o, sets), order, c, h)

def press(+w: K.World, +forward: Bool, +h: {K.order_of(w) == empty() : K.Order}) -> {K.order_of(K.world_press(K.next_screen(K.order_of(w), forward), 0n, w, forward)) == empty() : K.Order}:
  %Equal.sym(K.Order, K.order_of(w), empty(), h) : {K.order_of(K.world_press(K.next_screen(_, forward), 0n, w, forward)) == empty() : K.Order}
  %Equal.sym(Maybe<&2, Nat>, K.next_screen(empty(), forward), None{}, C.choose(List<&2, K.Item>, z => {K.head_screen(z) == None{} : Maybe<&2, Nat>}, forward, Nil{}, Nil{}, {==}, {==})) : {K.order_of(K.world_press(_, 0n, w, forward)) == empty() : K.Order}
  h

def step(ev: K.WOp, +w: K.World, +h: {K.order_of(w) == empty() : K.Order}) -> {K.order_of(K.step_world(ev, 0n, w)) == empty() : K.Order}:
  match ev:
    case K.WAct{+k, +o, +t, +edits, +fx}: act(K.screen_get(K.screens_of(w), k), w, o, t, edits, fx, h)
    case K.WReset{+k}: reset(K.screen_get(K.screens_of(w), k), w, h)
    case K.WUndo{}: press(w, False{}, h)
    case K.WRedo{}: press(w, True{}, h)
    case K.WUndoBy{+o, +sets}: undo_by(w, o, sets, h)

def play(events: List<&2, K.WOp>, +w: K.World, +h: {K.order_of(w) == empty() : K.Order}) -> {K.order_of(K.play_world(events, 0n, w)) == empty() : K.Order}:
  match events:
    case Nil{}: h
    case Con{+ev, +rest}: play(rest, K.step_world(ev, 0n, w), step(ev, w, h))

def reachable(+ss: List<&2, K.Screen>, +events: List<&2, K.WOp>) -> {K.order_of(Laws.wrun(0n, ss, events)) == empty() : K.Order}:
  play(events, K.fresh_world(ss), {==})
