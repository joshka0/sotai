import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./set-shape.bend as C
import ./world-zero.bend as Z
import ./world-projection.bend as V

def empty(st: K.Stack) -> Bool:
  match st:
    case K.Stack{d, u}: List.is_empty(&2, K.Entry, d) && List.is_empty(&2, K.Entry, u)

def as_empty(st: K.Stack, +h: {empty(st) == True{} : Bool}) -> {st == K.empty_stack() : K.Stack}:
  match st:
    case K.Stack{Nil{}, Nil{}}: {==}
    case K.Stack{Nil{}, Con{u, us}}: L.absurd_ft({K.Stack{Nil{}, u <> us} == K.empty_stack() : K.Stack}, h)
    case K.Stack{Con{d, ds}, u}: L.absurd_ft({K.Stack{d <> ds, u} == K.empty_stack() : K.Stack}, h)

def screen(s: K.Screen) -> Bool:
  match s:
    case K.Screen{k, ui, st}: empty(st)

def screens(ss: List<&2, K.Screen>) -> Bool:
  match ss:
    case Nil{}: True{}
    case Con{s, rest}: screen(s) && screens(rest)

def found(s: Maybe<&2, K.Screen>) -> Bool:
  match s:
    case None{}: True{}
    case Some{s}: screen(s)

def get(ss: List<&2, K.Screen>, +k: Nat, +h: {screens(ss) == True{} : Bool}) -> {found(K.screen_get(ss, k)) == True{} : Bool}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{+s, +ui, +st}, +rest}: C.thunk(Maybe<&2, K.Screen>, z => {found(z) == True{} : Bool}, Nat.is_eq(s, k), Some{K.Screen{s, ui, st}}, K.screen_get(rest, k), L.and_l(empty(st), screens(rest), h), get(rest, k, L.and_r(empty(st), screens(rest), h)))

def put(ss: List<&2, K.Screen>, +s: K.Screen, +h: {screens(ss) == True{} : Bool}, +hs: {screen(s) == True{} : Bool}) -> {screens(K.screen_put(ss, s)) == True{} : Bool}:
  match ss s:
    case Nil{} s2: {==}
    case Con{K.Screen{+key, +ui, +st}, +rest} K.Screen{+k, +u, +stk}:
      C.thunk(List<&2, K.Screen>, z => {screens(z) == True{} : Bool}, Nat.is_eq(key, k), K.Screen{k, u, stk} <> rest, K.Screen{key, ui, st} <> K.screen_put(rest, K.Screen{k, u, stk}), L.and_i(empty(stk), screens(rest), hs, L.and_r(empty(st), screens(rest), h)), L.and_i(empty(st), screens(K.screen_put(rest, K.Screen{k, u, stk})), L.and_l(empty(st), screens(rest), h), put(rest, K.Screen{k, u, stk}, L.and_r(empty(st), screens(rest), h), hs)))

def clear(ss: List<&2, K.Screen>, +keep: Maybe<&2, Nat>, +h: {screens(ss) == True{} : Bool}) -> {screens(K.clear_except(ss, keep)) == True{} : Bool}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{+k, +ui, +st}, +rest}:
      +ht = L.and_r(empty(st), screens(rest), h)
      %Equal.sym(K.Stack, st, K.empty_stack(), as_empty(st, L.and_l(empty(st), screens(rest), h))) : {screens(K.clear_except(K.Screen{k, ui, _} <> rest, keep)) == True{} : Bool}
      C.choose(List<&2, K.Entry>, z => {empty(K.Stack{Nil{}, z}) && screens(K.clear_except(rest, keep)) == True{} : Bool}, K.maybe_nat_eq(Some{k}, keep), Nil{}, Nil{}, clear(rest, keep, ht), clear(rest, keep, ht))

def settle(+ss: List<&2, K.Screen>, +keep: Maybe<&2, Nat>, +o: K.Order, +h: {screens(ss) == True{} : Bool}) -> {screens(K.settle(ss, keep, o)) == True{} : Bool}:
  C.choose(List<&2, K.Screen>, z => {screens(z) == True{} : Bool}, List.is_empty(&2, K.Item, K.undone_items(o)), K.clear_except(ss, keep), ss, clear(ss, keep, h), h)

def actor(fx: List<&2, Nat>, cs: List<&2, K.Change>, +i: Nat, +o: K.Origin, +tag: Nat) -> {K.observe_actor(fx, cs, 0n, K.empty_stack(), i, o, tag) == K.empty_stack() : K.Stack}:
  match fx cs:
    case Con{x, xs} cs2: {==}
    case Nil{} Nil{}: {==}
    case Nil{} Con{x, xs}: {==}

def observe(o: K.Origin, +i: Nat, +tag: Nat, +before: List<&2, K.Slot>, +after: List<&2, K.Slot>, +fx: List<&2, Nat>) -> {K.observe_step(0n, K.empty_stack(), K.Step{i, o, tag, before, after, fx}) == K.empty_stack() : K.Stack}:
  match o:
    case K.System{}: {==}
    case K.Person{}: actor(fx, K.diff(before, after), i, K.Person{}, tag)
    case K.Agent{}: actor(fx, K.diff(before, after), i, K.Agent{}, tag)

def act(found0: Maybe<&2, K.Screen>, +ss: List<&2, K.Screen>, +order: K.Order, +c: Nat, +o: K.Origin, +tag: Nat, +edits: List<&2, K.Slot>, +fx: List<&2, Nat>, +hf: {found(found0) == True{} : Bool}, +h: {screens(ss) == True{} : Bool}) -> {screens(K.screens_of(K.world_act(found0, 0n, K.World{ss, order, c}, o, tag, edits, fx))) == True{} : Bool}:
  match found0:
    case None{}: h
    case Some{K.Screen{+k, +ui, +st}}:
      %Equal.sym(K.Stack, st, K.empty_stack(), as_empty(st, hf)) : {screens(K.screens_of(K.world_act(Some{K.Screen{k, ui, _}}, 0n, K.World{ss, order, c}, o, tag, edits, fx))) == True{} : Bool}
      +after = K.apply(edits, ui)
      %Equal.sym(K.Stack, K.observe_step(0n, K.empty_stack(), K.Step{c, o, tag, ui, after, fx}), K.empty_stack(), observe(o, c, tag, ui, after, fx)) : {screens(K.settle(K.screen_put(ss, K.Screen{k, after, _}), Some{k}, K.record_step(0n, order, k, K.summarize(K.empty_stack()), K.summarize(_)))) == True{} : Bool}
      settle(K.screen_put(ss, K.Screen{k, after, K.empty_stack()}), Some{k}, K.record_step(0n, order, k, K.summarize(K.empty_stack()), K.summarize(K.empty_stack())), put(ss, K.Screen{k, after, K.empty_stack()}, h, {==}))

def reset(found0: Maybe<&2, K.Screen>, +ss: List<&2, K.Screen>, +order: K.Order, +c: Nat, +h: {screens(ss) == True{} : Bool}) -> {screens(K.screens_of(K.world_reset(found0, 0n, K.World{ss, order, c}))) == True{} : Bool}:
  match found0:
    case None{}: h
    case Some{K.Screen{+k, +ui, +st}}: settle(K.screen_put(ss, K.Screen{k, ui, K.empty_stack()}), Some{k}, K.record_step(0n, order, k, K.summarize(st), K.summarize(K.empty_stack())), put(ss, K.Screen{k, ui, K.empty_stack()}, h, {==}))

def swept(r: K.Swept) -> Bool:
  match r:
    case K.Swept{ss, rs}: screens(ss)

def sweep_cons(tail: K.Swept, +k: Nat, +ui: List<&2, K.Slot>, +ht: {swept(tail) == True{} : Bool}) -> {swept(K.sweep_one(K.OriginUndo{K.empty_stack(), None{}, 0n, 0n, Nil{}}, tail, k, ui)) == True{} : Bool}:
  match tail:
    case K.Swept{ss, rs}: ht

def sweep(ss: List<&2, K.Screen>, +o: K.Origin, +sets: List<&2, Nat>, +h: {screens(ss) == True{} : Bool}) -> {swept(K.sweep(ss, o, sets)) == True{} : Bool}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{+k, +ui, +st}, +rest}:
      +ht = L.and_r(empty(st), screens(rest), h)
      %Equal.sym(K.Stack, st, K.empty_stack(), as_empty(st, L.and_l(empty(st), screens(rest), h))) : {swept(K.sweep(K.Screen{k, ui, _} <> rest, o, sets)) == True{} : Bool}
      sweep_cons(K.sweep(rest, o, sets), k, ui, sweep(rest, o, sets, ht))

def swept_world(r: K.Swept, +o: K.Order, +c: Nat, +h: {swept(r) == True{} : Bool}) -> {screens(K.screens_of(K.swept_world(r, o, c))) == True{} : Bool}:
  match r:
    case K.Swept{+ss, rs}: clear(ss, None{}, h)

def step(ev: K.WOp, w: K.World, +h: {screens(K.screens_of(w)) == True{} : Bool}, +hz: {K.order_of(w) == Z.empty() : K.Order}) -> {screens(K.screens_of(K.step_world(ev, 0n, w))) == True{} : Bool}:
  match ev w:
    case K.WAct{+k, +o, +tag, +edits, +fx} K.World{+ss, +order, +c}: act(K.screen_get(ss, k), ss, order, c, o, tag, edits, fx, get(ss, k, h), h)
    case K.WReset{+k} K.World{+ss, +order, +c}: reset(K.screen_get(ss, k), ss, order, c, h)
    case K.WUndo{} K.World{+ss, +order, +c}:
      %Equal.sym(K.Order, order, Z.empty(), hz) : {screens(K.screens_of(K.step_world(K.WUndo{}, 0n, K.World{ss, _, c}))) == True{} : Bool}
      h
    case K.WRedo{} K.World{+ss, +order, +c}:
      %Equal.sym(K.Order, order, Z.empty(), hz) : {screens(K.screens_of(K.step_world(K.WRedo{}, 0n, K.World{ss, _, c}))) == True{} : Bool}
      h
    case K.WUndoBy{+o, +sets} K.World{+ss, +order, +c}: swept_world(K.sweep(ss, o, sets), order, c, sweep(ss, o, sets, h))

def play(events: List<&2, K.WOp>, +w: K.World, +h: {screens(K.screens_of(w)) == True{} : Bool}, +hz: {K.order_of(w) == Z.empty() : K.Order}) -> {screens(K.screens_of(K.play_world(events, 0n, w))) == True{} : Bool}:
  match events:
    case Nil{}: h
    case Con{+ev, +rest}: play(rest, K.step_world(ev, 0n, w), step(ev, w, h, hz), Z.step(ev, w, hz))

def fresh(ss: List<&2, K.Screen>) -> {screens(K.fresh_screens(ss)) == True{} : Bool}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{k, ui, st}, +rest}: fresh(rest)

def query_found(s: Maybe<&2, K.Screen>, +h: {found(s) == True{} : Bool}) -> {V.found(s) == V.Views{Nil{}, Nil{}} : V.Views}:
  match s:
    case None{}: {==}
    case Some{K.Screen{k, ui, +st}}: Equal.cong(K.Stack, V.Views, z => V.stack(z), st, K.empty_stack(), as_empty(st, h))

def aligned(+ss: List<&2, K.Screen>, +events: List<&2, K.WOp>, +k: Nat) -> V.Aligned(Laws.wrun(0n, ss, events), k):
  +w = Laws.wrun(0n, ss, events)
  %Equal.sym(K.Order, K.order_of(w), Z.empty(), Z.reachable(ss, events)) : {V.order(_, k) == V.queried(K.screens_of(w), k) : V.Views}
  Equal.sym(V.Views, V.queried(K.screens_of(w), k), V.Views{Nil{}, Nil{}}, query_found(K.screen_get(K.screens_of(w), k), get(K.screens_of(w), k, play(events, K.fresh_world(ss), fresh(ss), {==}))))
