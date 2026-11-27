import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./time-lists.bend as T
import ./world-projection.bend as V
import ./world-correspondence.bend as W
import ./order-projection.bend as P
import ./order-local.bend as Local
import ./world-commands.bend as Cmd
import ./indexes.bend as I
import ./world-indexes.bend as WI
import ./world-clock.bend as Clock
import ./world-zero.bend as Z
import ./logs.bend as Logs

def same(o: K.Order) -> T.Good(o, o):
  match o:
    case K.Order{+d, +u}: T.pack(K.Order{d, u}, K.Order{d, u}, T.same(d), T.same(u))

def reset_order(o: K.Order, +s: Nat) -> T.Good(o, K.reset_order(o, s)):
  match o:
    case K.Order{+d, +u}: T.pack(K.Order{d, u}, K.reset_order(K.Order{d, u}, s), T.keeps(d, K.drop_screen(d, s), T.dropped(d, s)), T.keeps(u, K.drop_screen(u, s), T.dropped(u, s)))

def idle(+cap: Nat, +o: K.Order, +s: Nat, +st: K.Stack) -> T.Good(o, K.record_step(cap, o, s, K.summarize(st), K.summarize(st))):
  %Equal.sym(K.Order, K.record_step(cap, o, s, K.summarize(st), K.summarize(st)), o, Local.record_idle(st, cap, o, s)) : T.Good(o, _)
  same(o)

def reset_stack(st: K.Stack, +cap: Nat, +o: K.Order, +s: Nat) -> T.Good(o, K.record_step(cap, o, s, K.summarize(st), K.summarize(K.empty_stack()))):
  match st:
    case K.Stack{Nil{}, Nil{}}: idle(cap, o, s, K.empty_stack())
    case K.Stack{Nil{}, Con{u, us}}: reset_order(o, s)
    case K.Stack{Con{d, ds}, u}: reset_order(o, s)

def push(o: K.Order, +room: Nat, +s: Nat, +i: Nat, +ha: {Laws.has_item(K.done_items(o), K.Item{s, i}) == False{} : Bool}) -> T.Good(o, K.record_push(Some{i}, 1n+room, o, s)):
  match o:
    case K.Order{+d, +u}: T.pack(K.Order{d, u}, K.record_push(Some{i}, 1n+room, K.Order{d, u}, s), T.fresh_bounded(d, room, s, i, ha), {==})

def pushed(+room: Nat, +o: K.Order, +s: Nat, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +c: Nat, +eo: K.Origin, +tag: Nat, +ek: K.EntryKind, +cs: List<&2, K.Change>, +hc: {Clock.entries(d, c) == True{} : Bool}, +ha: {Laws.has_item(K.done_items(o), K.Item{s, c}) == False{} : Bool}) -> T.Good(o, K.record_step(1n+room, o, s, K.summarize(K.Stack{d, u}), K.summarize(K.push(1n+room, K.Stack{d, u}, K.Entry{c, eo, tag, ek, cs})))):
  %Equal.sym(K.Order, K.record_step(1n+room, o, s, K.summarize(K.Stack{d, u}), K.summarize(K.push(1n+room, K.Stack{d, u}, K.Entry{c, eo, tag, ek, cs}))), K.record_push(Some{c}, 1n+room, o, s), Local.record_pushed(room, o, s, d, u, c, eo, tag, ek, cs, hc)) : T.Good(o, _)
  push(o, room, s, c, ha)

def actor(fx: List<&2, Nat>, cs: List<&2, K.Change>, +room: Nat, +o: K.Order, +s: Nat, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +c: Nat, +eo: K.Origin, +tag: Nat, +hc: {Clock.entries(d, c) == True{} : Bool}, +ha: {Laws.has_item(K.done_items(o), K.Item{s, c}) == False{} : Bool}) -> T.Good(o, K.record_step(1n+room, o, s, K.summarize(K.Stack{d, u}), K.summarize(K.observe_actor(fx, cs, 1n+room, K.Stack{d, u}, c, eo, tag)))):
  match fx cs:
    case Con{x, xs} cs2: pushed(room, o, s, d, u, c, eo, tag, K.BarrierStep{}, Nil{}, hc, ha)
    case Nil{} Nil{}: idle(1n+room, o, s, K.Stack{d, u})
    case Nil{} Con{+x, +xs}: pushed(room, o, s, d, u, c, eo, tag, K.LocalStep{}, x <> xs, hc, ha)

def observed(eo: K.Origin, +room: Nat, +o: K.Order, +s: Nat, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +c: Nat, +tag: Nat, +before: List<&2, K.Slot>, +after: List<&2, K.Slot>, +fx: List<&2, Nat>, +hc: {Clock.entries(d, c) == True{} : Bool}, +ha: {Laws.has_item(K.done_items(o), K.Item{s, c}) == False{} : Bool}) -> T.Good(o, K.record_step(1n+room, o, s, K.summarize(K.Stack{d, u}), K.summarize(K.observe_step(1n+room, K.Stack{d, u}, K.Step{c, eo, tag, before, after, fx})))):
  match eo:
    case K.System{}: idle(1n+room, o, s, K.Stack{d, u})
    case K.Person{}: actor(fx, K.diff(before, after), room, o, s, d, u, c, K.Person{}, tag, hc, ha)
    case K.Agent{}: actor(fx, K.diff(before, after), room, o, s, d, u, c, K.Agent{}, tag, hc, ha)

def act_known(+ss: List<&2, K.Screen>, +order: K.Order, +c: Nat, +s: Nat, +ui: List<&2, K.Slot>, st: K.Stack, +room: Nat, +o: K.Origin, +tag: Nat, +edits: List<&2, K.Slot>, +fx: List<&2, Nat>, +hg: {K.screen_get(ss, s) == Some{K.Screen{s, ui, st}} : Maybe<&2, K.Screen>}, +hs: V.Aligned(K.World{ss, order, c}, s), +hc: {Clock.good(K.World{ss, order, c}) == True{} : Bool}) -> T.Good(order, K.order_of(K.world_act(Some{K.Screen{s, ui, st}}, 1n+room, K.World{ss, order, c}, o, tag, edits, fx))):
  match st:
    case K.Stack{+d, +u}:
      +hclock = L.subst(Maybe<&2, K.Screen>, K.screen_get(ss, s), Some{K.Screen{s, ui, K.Stack{d, u}}}, z => {Clock.found(z, c) == True{} : Bool}, hg, Clock.get_world(K.World{ss, order, c}, s, hc))
      +hd = L.and_l(Clock.entries(d, c), Clock.entries(u, c), hclock)
      +proj = V.done_eq(V.order(order, s), V.stack(K.Stack{d, u}), W.target(ss, order, c, s, ui, K.Stack{d, u}, hg, hs))
      +hmem = L.subst(List<&2, Nat>, Laws.entry_indexes(d), Laws.items_of(K.done_items(order), s), z => {K.mem(z, c) == False{} : Bool}, Equal.sym(List<&2, Nat>, Laws.items_of(K.done_items(order), s), Laws.entry_indexes(d), proj), I.fresh(d, c, hd))
      +ha = Equal.trans(Bool, Laws.has_item(K.done_items(order), K.Item{s, c}), K.mem(Laws.items_of(K.done_items(order), s), c), False{}, P.has_projection(K.done_items(order), s, c), hmem)
      observed(o, room, order, s, d, u, c, tag, ui, K.apply(edits, ui), fx, hd, ha)

def act_found(found: Maybe<&2, K.Screen>, +ss: List<&2, K.Screen>, +order: K.Order, +c: Nat, +s: Nat, +room: Nat, +o: K.Origin, +tag: Nat, +edits: List<&2, K.Slot>, +fx: List<&2, Nat>, +hg: {K.screen_get(ss, s) == found : Maybe<&2, K.Screen>}, +hs: V.Aligned(K.World{ss, order, c}, s), +hc: {Clock.good(K.World{ss, order, c}) == True{} : Bool}) -> T.Good(order, K.order_of(K.world_act(found, 1n+room, K.World{ss, order, c}, o, tag, edits, fx))):
  match found:
    case None{}: same(order)
    case Some{K.Screen{+key, +ui, +st}}:
      +hk = N.eq_of_is_eq(key, s, L.subst(Maybe<&2, K.Screen>, K.screen_get(ss, s), Some{K.Screen{key, ui, st}}, z => {V.key_is(z, s) == True{} : Bool}, hg, V.get_key(ss, s)))
      +hg2 = Equal.trans(Maybe<&2, K.Screen>, K.screen_get(ss, s), Some{K.Screen{key, ui, st}}, Some{K.Screen{s, ui, st}}, hg, Equal.cong(Nat, Maybe<&2, K.Screen>, z => Some{K.Screen{z, ui, st}}, key, s, hk))
      %Equal.sym(Nat, key, s, hk) : T.Good(order, K.order_of(K.world_act(Some{K.Screen{_, ui, st}}, 1n+room, K.World{ss, order, c}, o, tag, edits, fx)))
      act_known(ss, order, c, s, ui, st, room, o, tag, edits, fx, hg2, hs, hc)

def reset(found: Maybe<&2, K.Screen>, +cap: Nat, w: K.World) -> T.Good(K.order_of(w), K.order_of(K.world_reset(found, cap, w))):
  match found w:
    case None{} K.World{ss, +order, c}: same(order)
    case Some{K.Screen{+s, ui, +st}} K.World{ss, +order, c}: reset_stack(st, cap, order, s)

def origin_order(order: K.Order, +rs: List<&2, K.Remaining>) -> T.Good(order, K.after_origin_undo(order, rs)):
  match order:
    case K.Order{+d, +u}: T.pack(K.Order{d, u}, K.after_origin_undo(K.Order{d, u}, rs), T.keeps(d, K.keep_surviving(d, rs), T.surviving(d, rs)), {==})

def swept(r: K.Swept, +order: K.Order, +c: Nat) -> T.Good(order, K.order_of(K.swept_world(r, order, c))):
  match r:
    case K.Swept{ss, +rs}: origin_order(order, rs)

def origin(w: K.World, +o: K.Origin, +sets: List<&2, Nat>) -> T.Good(K.order_of(w), K.order_of(K.world_undo_by(w, o, sets))):
  match w:
    case K.World{+ss, +order, +c}: swept(K.sweep(ss, o, sets), order, c)

def pair_good(+w: K.World, +s: Nat, +hs: V.Aligned(w, s), +hi: {WI.good(w) == True{} : Bool}) -> {I.pair(V.done(V.order(K.order_of(w), s)), V.undone(V.order(K.order_of(w), s))) == True{} : Bool}:
  L.subst(V.Views, V.queried(K.screens_of(w), s), V.order(K.order_of(w), s), z => {I.pair(V.done(z), V.undone(z)) == True{} : Bool}, Equal.sym(V.Views, V.order(K.order_of(w), s), V.queried(K.screens_of(w), s), hs), W.found_pair(K.screen_get(K.screens_of(w), s), WI.get(K.screens_of(w), s, hi)))

def head_member(+s: Nat, +i: Nat, +rest: List<&2, K.Item>) -> {K.mem(Laws.items_of(K.Item{s, i} <> rest, s), i) == True{} : Bool}:
  %Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> rest, s), i <> Laws.items_of(rest, s), P.self(rest, s, i)) : {K.mem(_, i) == True{} : Bool}
  L.or_true_l(Nat.is_eq(i, i), K.mem(Laws.items_of(rest, s), i), N.is_eq_refl(i))

def destination_absent(forward: Bool, +ss: List<&2, K.Screen>, +c: Nat, +s: Nat, +i: Nat, +rest: List<&2, K.Item>, +other: List<&2, K.Item>, +hs: V.Aligned(K.World{ss, Cmd.source_order(forward, s, i, rest, other), c}, s), +hi: {WI.screens(ss) == True{} : Bool}) -> {Laws.has_item(other, K.Item{s, i}) == False{} : Bool}:
  match forward:
    case True{}:
      +hp = pair_good(K.World{ss, K.Order{other, K.Item{s, i} <> rest}, c}, s, hs, hi)
      +ha = I.apart_absent(Laws.items_of(other, s), Laws.items_of(K.Item{s, i} <> rest, s), i, head_member(s, i, rest), I.separated(Laws.items_of(other, s), Laws.items_of(K.Item{s, i} <> rest, s), hp))
      Equal.trans(Bool, Laws.has_item(other, K.Item{s, i}), K.mem(Laws.items_of(other, s), i), False{}, P.has_projection(other, s, i), ha)
    case False{}:
      +hp = pair_good(K.World{ss, K.Order{K.Item{s, i} <> rest, other}, c}, s, hs, hi)
      +ha = I.apart_member(Laws.items_of(K.Item{s, i} <> rest, s), Laws.items_of(other, s), i, head_member(s, i, rest), I.separated(Laws.items_of(K.Item{s, i} <> rest, s), Laws.items_of(other, s), hp))
      Equal.trans(Bool, Laws.has_item(other, K.Item{s, i}), K.mem(Laws.items_of(other, s), i), False{}, P.has_projection(other, s, i), ha)

def canonical(forward: Bool, restore: Bool, +room: Nat, +s: Nat, +i: Nat, +rest: List<&2, K.Item>, +other: List<&2, K.Item>, +ha: {Laws.has_item(other, K.Item{s, i}) == False{} : Bool}) -> T.Good(Cmd.source_order(forward, s, i, rest, other), Cmd.result_order(forward, 1n+room, s, i, rest, other, restore)):
  match forward restore:
    case True{} True{}: T.pack(K.Order{other, K.Item{s, i} <> rest}, K.Order{K.bounded(1n+room, s, K.Item{s, i} <> other), rest}, T.fresh_bounded(other, room, s, i, ha), T.keeps(K.Item{s, i} <> rest, rest, T.weaken(rest, rest, K.Item{s, i}, T.refl(rest))))
    case True{} False{}: T.pack(K.Order{other, K.Item{s, i} <> rest}, K.Order{other, rest}, T.same(other), T.keeps(K.Item{s, i} <> rest, rest, T.weaken(rest, rest, K.Item{s, i}, T.refl(rest))))
    case False{} True{}: T.pack(K.Order{K.Item{s, i} <> rest, other}, K.Order{rest, K.Item{s, i} <> other}, T.keeps(K.Item{s, i} <> rest, rest, T.weaken(rest, rest, K.Item{s, i}, T.refl(rest))), T.fresh(other, s, i, other, ha, T.refl(other)))
    case False{} False{}: T.pack(K.Order{K.Item{s, i} <> rest, other}, K.Order{rest, other}, T.keeps(K.Item{s, i} <> rest, rest, T.weaken(rest, rest, K.Item{s, i}, T.refl(rest))), T.same(other))

def press(forward: Bool, +room: Nat, w: K.World, +hs: V.Aligned(w, Maybe.default(&2, Nat, K.next_screen(K.order_of(w), forward), 0n)), +hi: {WI.good(w) == True{} : Bool}) -> T.Good(K.order_of(w), K.order_of(K.world_press(K.next_screen(K.order_of(w), forward), 1n+room, w, forward))):
  match forward w:
    case True{} K.World{ss, K.Order{+other, Nil{}}, c}: same(K.Order{other, Nil{}})
    case False{} K.World{ss, K.Order{Nil{}, +other}, c}: same(K.Order{Nil{}, other})
    case True{} K.World{+ss, K.Order{+other, Con{K.Item{+s, +i}, +rest}}, +c}:
      +old = {K.Order{other, K.Item{s, i} <> rest} : K.Order}
      +r = Cmd.flag(True{}, 1n+room, K.screen_get(ss, s))
      %Equal.sym(K.Order, K.order_of(K.world_press(K.next_screen(old, True{}), 1n+room, K.World{ss, old, c}, True{})), Cmd.result_order(True{}, 1n+room, s, i, rest, other, r), Cmd.world_result(True{}, room, ss, c, s, i, rest, other, hs, hi)) : T.Good(old, _)
      canonical(True{}, r, room, s, i, rest, other, destination_absent(True{}, ss, c, s, i, rest, other, hs, hi))
    case False{} K.World{+ss, K.Order{Con{K.Item{+s, +i}, +rest}, +other}, +c}:
      +old = {K.Order{K.Item{s, i} <> rest, other} : K.Order}
      +r = Cmd.flag(False{}, 1n+room, K.screen_get(ss, s))
      %Equal.sym(K.Order, K.order_of(K.world_press(K.next_screen(old, False{}), 1n+room, K.World{ss, old, c}, False{})), Cmd.result_order(False{}, 1n+room, s, i, rest, other, r), Cmd.world_result(False{}, room, ss, c, s, i, rest, other, hs, hi)) : T.Good(old, _)
      canonical(False{}, r, room, s, i, rest, other, destination_absent(False{}, ss, c, s, i, rest, other, hs, hi))

def step(ev: K.WOp, +room: Nat, w: K.World, +hs: V.Aligned(w, W.selected(ev, w)), +hi: {WI.good(w) == True{} : Bool}, +hc: {Clock.good(w) == True{} : Bool}) -> T.Good(K.order_of(w), K.order_of(K.step_world(ev, 1n+room, w))):
  match ev w:
    case K.WAct{+s, +o, +tag, +edits, +fx} K.World{+ss, +order, +c}: act_found(K.screen_get(ss, s), ss, order, c, s, room, o, tag, edits, fx, {==}, hs, hc)
    case K.WReset{+s} K.World{+ss, +order, +c}: reset(K.screen_get(ss, s), 1n+room, K.World{ss, order, c})
    case K.WUndo{} K.World{+ss, +order, +c}: press(False{}, room, K.World{ss, order, c}, hs, hi)
    case K.WRedo{} K.World{+ss, +order, +c}: press(True{}, room, K.World{ss, order, c}, hs, hi)
    case K.WUndoBy{+o, +sets} K.World{+ss, +order, +c}: origin(K.World{ss, order, c}, o, sets)

def run(cap: Nat, +ss: List<&2, K.Screen>, +events: List<&2, K.WOp>, +ev: K.WOp) -> T.Good(K.order_of(Laws.wrun(cap, ss, events)), K.order_of(Laws.wrun_then(cap, ss, events, [ev]))):
  match cap:
    case 0n:
      %Equal.sym(K.Order, K.order_of(Laws.wrun(0n, ss, events)), Z.empty(), Z.reachable(ss, events)) : T.Good(_, K.order_of(Laws.wrun_then(0n, ss, events, [ev])))
      %Equal.sym(K.Order, K.order_of(Laws.wrun_then(0n, ss, events, [ev])), Z.empty(), Z.reachable(ss, List.append(&2, K.WOp, events, [ev]))) : T.Good(Z.empty(), _)
      {==}
    case 1n+(+room):
      +w = Laws.wrun(1n+room, ss, events)
      %Equal.sym(K.World, Laws.wrun_then(1n+room, ss, events, [ev]), K.step_world(ev, 1n+room, w), Logs.world_append(events, [ev], 1n+room, K.fresh_world(ss))) : T.Good(K.order_of(w), K.order_of(_))
      step(ev, room, w, W.reachable(1n+room, ss, events, W.selected(ev, w)), WI.reachable(1n+room, ss, events), Clock.reachable(1n+room, ss, events))
