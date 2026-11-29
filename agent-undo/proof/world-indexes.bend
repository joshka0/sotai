import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./indexes.bend as I
import ./world-clock.bend as Clock
import ./set-shape.bend as C

def screen(s: K.Screen) -> Bool:
  match s:
    case K.Screen{k, ui, st}: I.stack(st)

def screens(ss: List<&2, K.Screen>) -> Bool:
  match ss:
    case Nil{}: True{}
    case Con{s, rest}: screen(s) && screens(rest)

def good(+w: K.World) -> Bool:
  screens(K.screens_of(w))

def found(s: Maybe<&2, K.Screen>) -> Bool:
  match s:
    case None{}: True{}
    case Some{x}: screen(x)

def get(ss: List<&2, K.Screen>, +k: Nat, +h: {screens(ss) == True{} : Bool}) -> {found(K.screen_get(ss, k)) == True{} : Bool}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{+key, +ui, +st}, +rest}: C.thunk(Maybe<&2, K.Screen>, z => {found(z) == True{} : Bool}, Nat.is_eq(key, k), Some{K.Screen{key, ui, st}}, K.screen_get(rest, k), L.and_l(I.stack(st), screens(rest), h), get(rest, k, L.and_r(I.stack(st), screens(rest), h)))

def put(ss: List<&2, K.Screen>, +s: K.Screen, +h: {screens(ss) == True{} : Bool}, +hs: {screen(s) == True{} : Bool}) -> {screens(K.screen_put(ss, s)) == True{} : Bool}:
  match ss s:
    case Nil{} s2: {==}
    case Con{K.Screen{+key, +ui, +st}, +rest} K.Screen{+k, +u, +stk}:
      C.thunk(List<&2, K.Screen>, z => {screens(z) == True{} : Bool}, Nat.is_eq(key, k), K.Screen{k, u, stk} <> rest, K.Screen{key, ui, st} <> K.screen_put(rest, K.Screen{k, u, stk}), L.and_i(I.stack(stk), screens(rest), hs, L.and_r(I.stack(st), screens(rest), h)), L.and_i(I.stack(st), screens(K.screen_put(rest, K.Screen{k, u, stk})), L.and_l(I.stack(st), screens(rest), h), put(rest, K.Screen{k, u, stk}, L.and_r(I.stack(st), screens(rest), h), hs)))

def clear_stack(+d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +keep: Bool, +h: {I.stack(K.Stack{d, u}) == True{} : Bool}) -> {I.stack(K.Stack{d, Bool.pick(List<&2, K.Entry>, keep, u, Nil{})}) == True{} : Bool}:
  +hn = I.pack(I.ix(d), Nil{}, I.done_unique(I.ix(d), I.ix(u), h), {==}, I.apart_empty(I.ix(d)))
  C.choose(List<&2, K.Entry>, z => {I.stack(K.Stack{d, z}) == True{} : Bool}, keep, u, Nil{}, h, hn)

def clear(ss: List<&2, K.Screen>, +keep: Maybe<&2, Nat>, +h: {screens(ss) == True{} : Bool}) -> {screens(K.clear_except(ss, keep)) == True{} : Bool}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{+k, ui, K.Stack{+d, +u}}, +rest}:
      L.and_i(I.stack(K.Stack{d, Bool.pick(List<&2, K.Entry>, K.maybe_nat_eq(Some{k}, keep), u, Nil{})}), screens(K.clear_except(rest, keep)), clear_stack(d, u, K.maybe_nat_eq(Some{k}, keep), L.and_l(I.stack(K.Stack{d, u}), screens(rest), h)), clear(rest, keep, L.and_r(I.stack(K.Stack{d, u}), screens(rest), h)))

def settle(+ss: List<&2, K.Screen>, +keep: Maybe<&2, Nat>, +order: K.Order, +h: {screens(ss) == True{} : Bool}) -> {screens(K.settle(ss, keep, order)) == True{} : Bool}:
  C.choose(List<&2, K.Screen>, z => {screens(z) == True{} : Bool}, List.is_empty(&2, K.Item, K.undone_items(order)), K.clear_except(ss, keep), ss, clear(ss, keep, h), h)

def act(s: Maybe<&2, K.Screen>, +cap: Nat, w: K.World, +o: K.Origin, +tag: Nat, +edits: List<&2, K.Slot>, +fx: List<&2, Nat>, +hs: {found(s) == True{} : Bool}, +hc: {Clock.found(s, Clock.clock(w)) == True{} : Bool}, +hw: {good(w) == True{} : Bool}) -> {good(K.world_act(s, cap, w, o, tag, edits, fx)) == True{} : Bool}:
  match s w:
    case None{} w2: hw
    case Some{K.Screen{+k, +ui, K.Stack{+d, +u}}} K.World{+ss, +order, +c}:
      +st = {K.Stack{d, u} : K.Stack}
      +after = K.apply(edits, ui)
      +st2 = K.observe_step(cap, st, K.Step{c, o, tag, ui, after, fx})
      +next = K.record_step(cap, order, k, K.summarize(st), K.summarize(st2))
      +h2 = I.observed(o, cap, d, u, c, tag, ui, after, fx, hs, L.and_l(Clock.entries(d, c), Clock.entries(u, c), hc))
      settle(K.screen_put(ss, K.Screen{k, after, st2}), Some{k}, next, put(ss, K.Screen{k, after, st2}, hw, h2))

def reset(s: Maybe<&2, K.Screen>, +cap: Nat, w: K.World, +hw: {good(w) == True{} : Bool}) -> {good(K.world_reset(s, cap, w)) == True{} : Bool}:
  match s w:
    case None{} w2: hw
    case Some{K.Screen{+k, +ui, +st}} K.World{+ss, +order, c}:
      +next = K.record_step(cap, order, k, K.summarize(st), K.summarize(K.empty_stack()))
      settle(K.screen_put(ss, K.Screen{k, ui, K.empty_stack()}), Some{k}, next, put(ss, K.Screen{k, ui, K.empty_stack()}, hw, {==}))

def pressed(p: K.Pressed, +k: Nat, +ui: List<&2, K.Slot>, +h: {I.stack(Laws.stack_of(p)) == True{} : Bool}) -> {screen(K.pressed_screen(p, k, ui)) == True{} : Bool}:
  match p:
    case K.Pressed{st, out}: h

def press_on(s: Maybe<&2, K.Screen>, +cap: Nat, w: K.World, +forward: Bool, +hs: {found(s) == True{} : Bool}, +hw: {good(w) == True{} : Bool}) -> {good(K.world_press_on(s, cap, w, forward)) == True{} : Bool}:
  match s w:
    case None{} w2: hw
    case Some{K.Screen{+k, +ui, K.Stack{+d, +u}}} K.World{+ss, +order, c}:
      +st = {K.Stack{d, u} : K.Stack}
      +p = Bool.pick(Unit -> K.Pressed, forward, v => K.redo(cap, st, ui), v => K.undo(st, ui))(Unit{})
      +hp = C.thunk(K.Pressed, z => {I.stack(Laws.stack_of(z)) == True{} : Bool}, forward, K.redo(cap, st, ui), K.undo(st, ui), I.redo(u, cap, d, ui, hs), I.undo(d, u, ui, hs))
      +next = K.pressed_screen(p, k, ui)
      +moved = K.after_press(cap, order, k, forward, K.summarize(st), K.summarize(K.screen_stack(next)))
      settle(K.screen_put(ss, next), Some{k}, moved, put(ss, next, hw, pressed(p, k, ui, hp)))

def press(target: Maybe<&2, Nat>, +cap: Nat, +w: K.World, +forward: Bool, +h: {good(w) == True{} : Bool}) -> {good(K.world_press(target, cap, w, forward)) == True{} : Bool}:
  match target:
    case None{}: h
    case Some{+k}: press_on(K.screen_get(K.screens_of(w), k), cap, w, forward, get(K.screens_of(w), k, h), h)

def swept(r: K.Swept) -> Bool:
  match r:
    case K.Swept{ss, rs}: screens(ss)

def sweep_one(r: K.OriginUndo, tail: K.Swept, +k: Nat, +ui: List<&2, K.Slot>, +hr: {I.stack(Laws.origin_stack(r)) == True{} : Bool}, +ht: {swept(tail) == True{} : Bool}) -> {swept(K.sweep_one(r, tail, k, ui)) == True{} : Bool}:
  match r tail:
    case K.OriginUndo{K.Stack{d, u}, p, n, kept, sk} K.Swept{+ss, rs}: L.and_i(I.stack(K.Stack{d, u}), screens(ss), hr, ht)

def sweep(ss: List<&2, K.Screen>, +o: K.Origin, +sets: List<&2, Nat>, +h: {screens(ss) == True{} : Bool}) -> {swept(K.sweep(ss, o, sets)) == True{} : Bool}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{+k, +ui, K.Stack{+d, +u}}, +rest}: sweep_one(K.undo_origin(K.Stack{d, u}, o, ui, sets), K.sweep(rest, o, sets), k, ui, I.origin(d, u, o, ui, sets, L.and_l(I.stack(K.Stack{d, u}), screens(rest), h)), sweep(rest, o, sets, L.and_r(I.stack(K.Stack{d, u}), screens(rest), h)))

def swept_world(r: K.Swept, +order: K.Order, +c: Nat, +h: {swept(r) == True{} : Bool}) -> {good(K.swept_world(r, order, c)) == True{} : Bool}:
  match r:
    case K.Swept{+ss, rs}: clear(ss, None{}, h)

def undo_by(w: K.World, +o: K.Origin, +sets: List<&2, Nat>, +h: {good(w) == True{} : Bool}) -> {good(K.world_undo_by(w, o, sets)) == True{} : Bool}:
  match w:
    case K.World{+ss, +order, +c}: swept_world(K.sweep(ss, o, sets), order, c, sweep(ss, o, sets, h))

def step(ev: K.WOp, +cap: Nat, +w: K.World, +h: {good(w) == True{} : Bool}, +hc: {Clock.good(w) == True{} : Bool}) -> {good(K.step_world(ev, cap, w)) == True{} : Bool}:
  match ev:
    case K.WAct{+k, +o, +t, +edits, +fx}: act(K.screen_get(K.screens_of(w), k), cap, w, o, t, edits, fx, get(K.screens_of(w), k, h), Clock.get_world(w, k, hc), h)
    case K.WReset{+k}: reset(K.screen_get(K.screens_of(w), k), cap, w, h)
    case K.WUndo{}: press(K.next_screen(K.order_of(w), False{}), cap, w, False{}, h)
    case K.WRedo{}: press(K.next_screen(K.order_of(w), True{}), cap, w, True{}, h)
    case K.WUndoBy{+o, +sets}: undo_by(w, o, sets, h)

def play(events: List<&2, K.WOp>, +cap: Nat, +w: K.World, +h: {good(w) == True{} : Bool}, +hc: {Clock.good(w) == True{} : Bool}) -> {good(K.play_world(events, cap, w)) == True{} : Bool}:
  match events:
    case Nil{}: h
    case Con{+ev, +rest}: play(rest, cap, K.step_world(ev, cap, w), step(ev, cap, w, h, hc), Clock.step(ev, cap, w, hc))

def fresh(ss: List<&2, K.Screen>) -> {screens(K.fresh_screens(ss)) == True{} : Bool}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{k, ui, st}, +rest}: L.and_i(True{}, screens(K.fresh_screens(rest)), {==}, fresh(rest))

def reachable(+cap: Nat, +ss: List<&2, K.Screen>, +events: List<&2, K.WOp>) -> {good(Laws.wrun(cap, ss, events)) == True{} : Bool}:
  play(events, cap, K.fresh_world(ss), fresh(ss), Clock.fresh(ss))

def queried(s: Maybe<&2, K.Screen>, +h: {found(s) == True{} : Bool}) -> {Laws.distinct(List.append(&2, Nat, Laws.found_indexes(s, True{}), Laws.found_indexes(s, False{}))) == True{} : Bool}:
  match s:
    case None{}: {==}
    case Some{K.Screen{k, ui, K.Stack{+d, +u}}}: I.append_distinct(I.ix(d), I.ix(u), I.done_unique(I.ix(d), I.ix(u), h), I.undone_unique(I.ix(d), I.ix(u), h), I.separated(I.ix(d), I.ix(u), h))

def query(+w: K.World, +k: Nat, +h: {good(w) == True{} : Bool}) -> {Laws.distinct(List.append(&2, Nat, Laws.stack_indexes(w, k, True{}), Laws.stack_indexes(w, k, False{}))) == True{} : Bool}:
  queried(K.screen_get(K.screens_of(w), k), get(K.screens_of(w), k, h))
