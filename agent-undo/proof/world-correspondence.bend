import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./set-shape.bend as C
import ./world-projection.bend as V
import ./order-projection.bend as P
import ./order-local.bend as Local
import ./order-press.bend as Press
import ./order-origin.bend as Origin
import ./indexes.bend as I
import ./world-indexes.bend as WI
import ./world-clock.bend as Clock
import ./zero-stacks.bend as Zero

def got(+ss: List<&2, K.Screen>, +s: Nat, +ui: List<&2, K.Slot>, +st: K.Stack, +hg: {K.screen_get(ss, s) == Some{K.Screen{s, ui, st}} : Maybe<&2, K.Screen>}) -> {Maybe.is_some(&2, K.Screen, K.screen_get(ss, s)) == True{} : Bool}:
  Equal.cong(Maybe<&2, K.Screen>, Bool, z => Maybe.is_some(&2, K.Screen, z), K.screen_get(ss, s), Some{K.Screen{s, ui, st}}, hg)

def target(+ss: List<&2, K.Screen>, +order: K.Order, +c: Nat, +s: Nat, +ui: List<&2, K.Slot>, +st: K.Stack, +hg: {K.screen_get(ss, s) == Some{K.Screen{s, ui, st}} : Maybe<&2, K.Screen>}, +hs: V.Aligned(K.World{ss, order, c}, s)) -> {V.order(order, s) == V.stack(st) : V.Views}:
  Equal.trans(V.Views, V.order(order, s), V.queried(ss, s), V.stack(st), hs, Equal.cong(Maybe<&2, K.Screen>, V.Views, z => V.found(z), K.screen_get(ss, s), Some{K.Screen{s, ui, st}}, hg))

def found_pair(s: Maybe<&2, K.Screen>, +hi: {WI.found(s) == True{} : Bool}) -> {I.pair(V.done(V.found(s)), V.undone(V.found(s))) == True{} : Bool}:
  match s:
    case None{}: {==}
    case Some{K.Screen{k, ui, K.Stack{d, u}}}: hi

def act_known(+ss: List<&2, K.Screen>, +order: K.Order, +c: Nat, +s: Nat, +ui: List<&2, K.Slot>, st: K.Stack, +room: Nat, +o: K.Origin, +tag: Nat, +edits: List<&2, K.Slot>, +fx: List<&2, Nat>, +k: Nat, +hg: {K.screen_get(ss, s) == Some{K.Screen{s, ui, st}} : Maybe<&2, K.Screen>}, +hs: V.Aligned(K.World{ss, order, c}, s), +hq: V.Aligned(K.World{ss, order, c}, k), +hc: {Clock.good(K.World{ss, order, c}) == True{} : Bool}) -> V.Aligned(K.world_act(Some{K.Screen{s, ui, st}}, 1n+room, K.World{ss, order, c}, o, tag, edits, fx), k):
  match st:
    case K.Stack{+d, +u}:
      +after = K.apply(edits, ui)
      +st2 = K.observe_step(1n+room, K.Stack{d, u}, K.Step{c, o, tag, ui, after, fx})
      +next = K.record_step(1n+room, order, s, K.summarize(K.Stack{d, u}), K.summarize(st2))
      +hclock = L.subst(Maybe<&2, K.Screen>, K.screen_get(ss, s), Some{K.Screen{s, ui, K.Stack{d, u}}}, z => {Clock.found(z, c) == True{} : Bool}, hg, Clock.get_world(K.World{ss, order, c}, s, hc))
      V.host_local(ss, order, s, after, st2, next, 1n+c, k, got(ss, s, ui, K.Stack{d, u}, hg), hq, Local.observed(o, room, order, s, k, d, u, c, tag, ui, after, fx, target(ss, order, c, s, ui, K.Stack{d, u}, hg, hs), L.and_l(Clock.entries(d, c), Clock.entries(u, c), hclock)))

def reset_known(+ss: List<&2, K.Screen>, +order: K.Order, +c: Nat, +s: Nat, +ui: List<&2, K.Slot>, +st: K.Stack, +cap: Nat, +k: Nat, +hg: {K.screen_get(ss, s) == Some{K.Screen{s, ui, st}} : Maybe<&2, K.Screen>}, +hs: V.Aligned(K.World{ss, order, c}, s), +hq: V.Aligned(K.World{ss, order, c}, k)) -> V.Aligned(K.world_reset(Some{K.Screen{s, ui, st}}, cap, K.World{ss, order, c}), k):
  +next = K.record_step(cap, order, s, K.summarize(st), K.summarize(K.empty_stack()))
  V.host_local(ss, order, s, ui, K.empty_stack(), next, c, k, got(ss, s, ui, st, hg), hq, Local.reset_stack(st, cap, order, s, k, target(ss, order, c, s, ui, st, hg, hs)))

def act_found(found: Maybe<&2, K.Screen>, +ss: List<&2, K.Screen>, +order: K.Order, +c: Nat, +s: Nat, +room: Nat, +o: K.Origin, +tag: Nat, +edits: List<&2, K.Slot>, +fx: List<&2, Nat>, +k: Nat, +hg: {K.screen_get(ss, s) == found : Maybe<&2, K.Screen>}, +hs: V.Aligned(K.World{ss, order, c}, s), +hq: V.Aligned(K.World{ss, order, c}, k), +hc: {Clock.good(K.World{ss, order, c}) == True{} : Bool}) -> V.Aligned(K.world_act(found, 1n+room, K.World{ss, order, c}, o, tag, edits, fx), k):
  match found:
    case None{}: hq
    case Some{K.Screen{+key, +ui, +st}}:
      +hk = N.eq_of_is_eq(key, s, L.subst(Maybe<&2, K.Screen>, K.screen_get(ss, s), Some{K.Screen{key, ui, st}}, z => {V.key_is(z, s) == True{} : Bool}, hg, V.get_key(ss, s)))
      +hg2 = Equal.trans(Maybe<&2, K.Screen>, K.screen_get(ss, s), Some{K.Screen{key, ui, st}}, Some{K.Screen{s, ui, st}}, hg, Equal.cong(Nat, Maybe<&2, K.Screen>, z => Some{K.Screen{z, ui, st}}, key, s, hk))
      %Equal.sym(Nat, key, s, hk) : V.Aligned(K.world_act(Some{K.Screen{_, ui, st}}, 1n+room, K.World{ss, order, c}, o, tag, edits, fx), k)
      act_known(ss, order, c, s, ui, st, room, o, tag, edits, fx, k, hg2, hs, hq, hc)

def reset_found(found: Maybe<&2, K.Screen>, +ss: List<&2, K.Screen>, +order: K.Order, +c: Nat, +s: Nat, +cap: Nat, +k: Nat, +hg: {K.screen_get(ss, s) == found : Maybe<&2, K.Screen>}, +hs: V.Aligned(K.World{ss, order, c}, s), +hq: V.Aligned(K.World{ss, order, c}, k)) -> V.Aligned(K.world_reset(found, cap, K.World{ss, order, c}), k):
  match found:
    case None{}: hq
    case Some{K.Screen{+key, +ui, +st}}:
      +hk = N.eq_of_is_eq(key, s, L.subst(Maybe<&2, K.Screen>, K.screen_get(ss, s), Some{K.Screen{key, ui, st}}, z => {V.key_is(z, s) == True{} : Bool}, hg, V.get_key(ss, s)))
      +hg2 = Equal.trans(Maybe<&2, K.Screen>, K.screen_get(ss, s), Some{K.Screen{key, ui, st}}, Some{K.Screen{s, ui, st}}, hg, Equal.cong(Nat, Maybe<&2, K.Screen>, z => Some{K.Screen{z, ui, st}}, key, s, hk))
      %Equal.sym(Nat, key, s, hk) : V.Aligned(K.world_reset(Some{K.Screen{_, ui, st}}, cap, K.World{ss, order, c}), k)
      reset_known(ss, order, c, s, ui, st, cap, k, hg2, hs, hq)

def undo_known(+ss: List<&2, K.Screen>, +c: Nat, +s: Nat, +i: Nat, +di: List<&2, K.Item>, +ui: List<&2, K.Item>, +cur: List<&2, K.Slot>, st: K.Stack, +cap: Nat, +k: Nat, +hg: {K.screen_get(ss, s) == Some{K.Screen{s, cur, st}} : Maybe<&2, K.Screen>}, +hs: V.Aligned(K.World{ss, K.Order{K.Item{s, i} <> di, ui}, c}, s), +hq: V.Aligned(K.World{ss, K.Order{K.Item{s, i} <> di, ui}, c}, k), +hi: {I.stack(st) == True{} : Bool}) -> V.Aligned(K.world_press_on(Some{K.Screen{s, cur, st}}, cap, K.World{ss, K.Order{K.Item{s, i} <> di, ui}, c}, False{}), k):
  match st:
    case K.Stack{Nil{}, +u}:
      +hd = V.done_eq(V.order(K.Order{K.Item{s, i} <> di, ui}, s), V.stack(K.Stack{Nil{}, u}), target(ss, K.Order{K.Item{s, i} <> di, ui}, c, s, cur, K.Stack{Nil{}, u}, hg, hs))
      Press.nil_clash(V.Aligned(K.world_press_on(Some{K.Screen{s, cur, K.Stack{Nil{}, u}}}, cap, K.World{ss, K.Order{K.Item{s, i} <> di, ui}, c}, False{}), k), i, Laws.items_of(di, s), Equal.trans(List<&2, Nat>, i <> Laws.items_of(di, s), Laws.items_of(K.Item{s, i} <> di, s), Nil{}, Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> di, s), i <> Laws.items_of(di, s), P.self(di, s, i)), hd))
    case K.Stack{Con{K.Entry{+j, +eo, +tag, +ek, +cs}, +d}, +u}:
      +st0 = {K.Stack{K.Entry{j, eo, tag, ek, cs} <> d, u} : K.Stack}
      +old0 = {K.Order{K.Item{s, i} <> di, ui} : K.Order}
      +ht0 = target(ss, old0, c, s, cur, st0, hg, hs)
      +he = Press.projected_head(s, i, di, j, Laws.entry_indexes(d), V.done_eq(V.order(old0, s), V.stack(st0), ht0))
      +old = {K.Order{K.Item{s, j} <> di, ui} : K.Order}
      +ht = L.subst(Nat, i, j, z => {V.order(K.Order{K.Item{s, z} <> di, ui}, s) == V.stack(st0) : V.Views}, he, ht0)
      +hq2 = L.subst(Nat, i, j, z => V.Aligned(K.World{ss, K.Order{K.Item{s, z} <> di, ui}, c}, k), he, hq)
      +htail = Press.projected_tail(s, j, di, Laws.entry_indexes(d), V.done_eq(V.order(old, s), V.stack(st0), ht))
      +absent = L.not_true(K.mem(Laws.entry_indexes(d), j), L.and_l(Bool.not(K.mem(Laws.entry_indexes(d), j)), Laws.distinct(Laws.entry_indexes(d)), I.done_unique(j <> Laws.entry_indexes(d), Laws.entry_indexes(u), hi)))
      +ha = L.subst(List<&2, Nat>, Laws.entry_indexes(d), Laws.items_of(di, s), z => {K.mem(z, j) == False{} : Bool}, Equal.sym(List<&2, Nat>, Laws.items_of(di, s), Laws.entry_indexes(d), htail), absent)
      +p = K.undo(st0, cur)
      +next = K.after_undo(old, s, K.summarize(st0), K.summarize(Laws.stack_of(p)))
      %Equal.sym(Nat, i, j, he) : V.Aligned(K.world_press_on(Some{K.Screen{s, cur, st0}}, cap, K.World{ss, K.Order{K.Item{s, _} <> di, ui}, c}, False{}), k)
      %Equal.sym(K.Stack, K.screen_stack(K.pressed_screen(p, s, cur)), Laws.stack_of(p), V.pressed_stack(p, s, cur)) : V.Aligned(K.World{K.settle(K.screen_put(ss, K.pressed_screen(p, s, cur)), Some{s}, K.after_undo(old, s, K.summarize(st0), K.summarize(_))), K.after_undo(old, s, K.summarize(st0), K.summarize(_)), c}, k)
      V.host_pressed(p, ss, old, s, cur, next, c, k, got(ss, s, cur, st0, hg), hq2, Press.undo_actual(s, j, di, ui, eo, tag, ek, cs, d, u, cur, k, ht, ha))

def redo_known(+ss: List<&2, K.Screen>, +c: Nat, +s: Nat, +i: Nat, +di: List<&2, K.Item>, +ui: List<&2, K.Item>, +cur: List<&2, K.Slot>, st: K.Stack, +room: Nat, +k: Nat, +hg: {K.screen_get(ss, s) == Some{K.Screen{s, cur, st}} : Maybe<&2, K.Screen>}, +hs: V.Aligned(K.World{ss, K.Order{di, K.Item{s, i} <> ui}, c}, s), +hq: V.Aligned(K.World{ss, K.Order{di, K.Item{s, i} <> ui}, c}, k), +hi: {I.stack(st) == True{} : Bool}) -> V.Aligned(K.world_press_on(Some{K.Screen{s, cur, st}}, 1n+room, K.World{ss, K.Order{di, K.Item{s, i} <> ui}, c}, True{}), k):
  match st:
    case K.Stack{+d, Nil{}}:
      +hu = V.undone_eq(V.order(K.Order{di, K.Item{s, i} <> ui}, s), V.stack(K.Stack{d, Nil{}}), target(ss, K.Order{di, K.Item{s, i} <> ui}, c, s, cur, K.Stack{d, Nil{}}, hg, hs))
      Press.nil_clash(V.Aligned(K.world_press_on(Some{K.Screen{s, cur, K.Stack{d, Nil{}}}}, 1n+room, K.World{ss, K.Order{di, K.Item{s, i} <> ui}, c}, True{}), k), i, Laws.items_of(ui, s), Equal.trans(List<&2, Nat>, i <> Laws.items_of(ui, s), Laws.items_of(K.Item{s, i} <> ui, s), Nil{}, Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> ui, s), i <> Laws.items_of(ui, s), P.self(ui, s, i)), hu))
    case K.Stack{+d, Con{K.Entry{+j, +eo, +tag, +ek, +cs}, +u}}:
      +st0 = {K.Stack{d, K.Entry{j, eo, tag, ek, cs} <> u} : K.Stack}
      +old0 = {K.Order{di, K.Item{s, i} <> ui} : K.Order}
      +ht0 = target(ss, old0, c, s, cur, st0, hg, hs)
      +he = Press.projected_head(s, i, ui, j, Laws.entry_indexes(u), V.undone_eq(V.order(old0, s), V.stack(st0), ht0))
      +old = {K.Order{di, K.Item{s, j} <> ui} : K.Order}
      +ht = L.subst(Nat, i, j, z => {V.order(K.Order{di, K.Item{s, z} <> ui}, s) == V.stack(st0) : V.Views}, he, ht0)
      +hq2 = L.subst(Nat, i, j, z => V.Aligned(K.World{ss, K.Order{di, K.Item{s, z} <> ui}, c}, k), he, hq)
      +htail = Press.projected_tail(s, j, ui, Laws.entry_indexes(u), V.undone_eq(V.order(old, s), V.stack(st0), ht))
      +absent = L.not_true(K.mem(Laws.entry_indexes(u), j), L.and_l(Bool.not(K.mem(Laws.entry_indexes(u), j)), Laws.distinct(Laws.entry_indexes(u)), I.undone_unique(Laws.entry_indexes(d), j <> Laws.entry_indexes(u), hi)))
      +ha = L.subst(List<&2, Nat>, Laws.entry_indexes(u), Laws.items_of(ui, s), z => {K.mem(z, j) == False{} : Bool}, Equal.sym(List<&2, Nat>, Laws.items_of(ui, s), Laws.entry_indexes(u), htail), absent)
      +hd = I.apart_absent(Laws.entry_indexes(d), j <> Laws.entry_indexes(u), j, L.or_true_l(Nat.is_eq(j, j), K.mem(Laws.entry_indexes(u), j), N.is_eq_refl(j)), I.separated(Laws.entry_indexes(d), j <> Laws.entry_indexes(u), hi))
      +p = K.redo(1n+room, st0, cur)
      +next = K.after_redo(1n+room, old, s, K.summarize(st0), K.summarize(Laws.stack_of(p)))
      %Equal.sym(Nat, i, j, he) : V.Aligned(K.world_press_on(Some{K.Screen{s, cur, st0}}, 1n+room, K.World{ss, K.Order{di, K.Item{s, _} <> ui}, c}, True{}), k)
      %Equal.sym(K.Stack, K.screen_stack(K.pressed_screen(p, s, cur)), Laws.stack_of(p), V.pressed_stack(p, s, cur)) : V.Aligned(K.World{K.settle(K.screen_put(ss, K.pressed_screen(p, s, cur)), Some{s}, K.after_redo(1n+room, old, s, K.summarize(st0), K.summarize(_))), K.after_redo(1n+room, old, s, K.summarize(st0), K.summarize(_)), c}, k)
      V.host_pressed(p, ss, old, s, cur, next, c, k, got(ss, s, cur, st0, hg), hq2, Press.redo_actual(room, s, j, di, ui, eo, tag, ek, cs, d, u, cur, k, ht, ha, hd))

def undo_found(found: Maybe<&2, K.Screen>, +ss: List<&2, K.Screen>, +c: Nat, +s: Nat, +i: Nat, +di: List<&2, K.Item>, +ui: List<&2, K.Item>, +cap: Nat, +k: Nat, +hg: {K.screen_get(ss, s) == found : Maybe<&2, K.Screen>}, +hs: V.Aligned(K.World{ss, K.Order{K.Item{s, i} <> di, ui}, c}, s), +hq: V.Aligned(K.World{ss, K.Order{K.Item{s, i} <> di, ui}, c}, k), +hi: {WI.screens(ss) == True{} : Bool}) -> V.Aligned(K.world_press_on(found, cap, K.World{ss, K.Order{K.Item{s, i} <> di, ui}, c}, False{}), k):
  match found:
    case None{}:
      +h = Equal.trans(V.Views, V.order(K.Order{K.Item{s, i} <> di, ui}, s), V.queried(ss, s), V.Views{Nil{}, Nil{}}, hs, Equal.cong(Maybe<&2, K.Screen>, V.Views, z => V.found(z), K.screen_get(ss, s), None{}, hg))
      Press.nil_clash(V.Aligned(K.world_press_on(None{}, cap, K.World{ss, K.Order{K.Item{s, i} <> di, ui}, c}, False{}), k), i, Laws.items_of(di, s), Equal.trans(List<&2, Nat>, i <> Laws.items_of(di, s), Laws.items_of(K.Item{s, i} <> di, s), Nil{}, Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> di, s), i <> Laws.items_of(di, s), P.self(di, s, i)), V.done_eq(V.order(K.Order{K.Item{s, i} <> di, ui}, s), V.Views{Nil{}, Nil{}}, h)))
    case Some{K.Screen{+key, +cur, +st}}:
      +hk = N.eq_of_is_eq(key, s, L.subst(Maybe<&2, K.Screen>, K.screen_get(ss, s), Some{K.Screen{key, cur, st}}, z => {V.key_is(z, s) == True{} : Bool}, hg, V.get_key(ss, s)))
      +hg2 = Equal.trans(Maybe<&2, K.Screen>, K.screen_get(ss, s), Some{K.Screen{key, cur, st}}, Some{K.Screen{s, cur, st}}, hg, Equal.cong(Nat, Maybe<&2, K.Screen>, z => Some{K.Screen{z, cur, st}}, key, s, hk))
      +hst = L.subst(Maybe<&2, K.Screen>, K.screen_get(ss, s), Some{K.Screen{key, cur, st}}, z => {WI.found(z) == True{} : Bool}, hg, WI.get(ss, s, hi))
      %Equal.sym(Nat, key, s, hk) : V.Aligned(K.world_press_on(Some{K.Screen{_, cur, st}}, cap, K.World{ss, K.Order{K.Item{s, i} <> di, ui}, c}, False{}), k)
      undo_known(ss, c, s, i, di, ui, cur, st, cap, k, hg2, hs, hq, hst)

def redo_found(found: Maybe<&2, K.Screen>, +ss: List<&2, K.Screen>, +c: Nat, +s: Nat, +i: Nat, +di: List<&2, K.Item>, +ui: List<&2, K.Item>, +room: Nat, +k: Nat, +hg: {K.screen_get(ss, s) == found : Maybe<&2, K.Screen>}, +hs: V.Aligned(K.World{ss, K.Order{di, K.Item{s, i} <> ui}, c}, s), +hq: V.Aligned(K.World{ss, K.Order{di, K.Item{s, i} <> ui}, c}, k), +hi: {WI.screens(ss) == True{} : Bool}) -> V.Aligned(K.world_press_on(found, 1n+room, K.World{ss, K.Order{di, K.Item{s, i} <> ui}, c}, True{}), k):
  match found:
    case None{}:
      +h = Equal.trans(V.Views, V.order(K.Order{di, K.Item{s, i} <> ui}, s), V.queried(ss, s), V.Views{Nil{}, Nil{}}, hs, Equal.cong(Maybe<&2, K.Screen>, V.Views, z => V.found(z), K.screen_get(ss, s), None{}, hg))
      Press.nil_clash(V.Aligned(K.world_press_on(None{}, 1n+room, K.World{ss, K.Order{di, K.Item{s, i} <> ui}, c}, True{}), k), i, Laws.items_of(ui, s), Equal.trans(List<&2, Nat>, i <> Laws.items_of(ui, s), Laws.items_of(K.Item{s, i} <> ui, s), Nil{}, Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> ui, s), i <> Laws.items_of(ui, s), P.self(ui, s, i)), V.undone_eq(V.order(K.Order{di, K.Item{s, i} <> ui}, s), V.Views{Nil{}, Nil{}}, h)))
    case Some{K.Screen{+key, +cur, +st}}:
      +hk = N.eq_of_is_eq(key, s, L.subst(Maybe<&2, K.Screen>, K.screen_get(ss, s), Some{K.Screen{key, cur, st}}, z => {V.key_is(z, s) == True{} : Bool}, hg, V.get_key(ss, s)))
      +hg2 = Equal.trans(Maybe<&2, K.Screen>, K.screen_get(ss, s), Some{K.Screen{key, cur, st}}, Some{K.Screen{s, cur, st}}, hg, Equal.cong(Nat, Maybe<&2, K.Screen>, z => Some{K.Screen{z, cur, st}}, key, s, hk))
      +hst = L.subst(Maybe<&2, K.Screen>, K.screen_get(ss, s), Some{K.Screen{key, cur, st}}, z => {WI.found(z) == True{} : Bool}, hg, WI.get(ss, s, hi))
      %Equal.sym(Nat, key, s, hk) : V.Aligned(K.world_press_on(Some{K.Screen{_, cur, st}}, 1n+room, K.World{ss, K.Order{di, K.Item{s, i} <> ui}, c}, True{}), k)
      redo_known(ss, c, s, i, di, ui, cur, st, room, k, hg2, hs, hq, hst)

def selected(ev: K.WOp, +w: K.World) -> Nat:
  match ev:
    case K.WAct{s, o, tag, edits, fx}: s
    case K.WReset{s}: s
    case K.WUndo{}: Maybe.default(&2, Nat, K.next_screen(K.order_of(w), False{}), 0n)
    case K.WRedo{}: Maybe.default(&2, Nat, K.next_screen(K.order_of(w), True{}), 0n)
    case K.WUndoBy{o, sets}: 0n

def step(ev: K.WOp, +room: Nat, w: K.World, +k: Nat, +hs: V.Aligned(w, selected(ev, w)), +hq: V.Aligned(w, k), +hi: {WI.good(w) == True{} : Bool}, +hc: {Clock.good(w) == True{} : Bool}) -> V.Aligned(K.step_world(ev, 1n+room, w), k):
  match ev w:
    case K.WAct{+s, +o, +tag, +edits, +fx} K.World{+ss, +order, +c}: act_found(K.screen_get(ss, s), ss, order, c, s, room, o, tag, edits, fx, k, {==}, hs, hq, hc)
    case K.WReset{+s} K.World{+ss, +order, +c}: reset_found(K.screen_get(ss, s), ss, order, c, s, 1n+room, k, {==}, hs, hq)
    case K.WUndo{} K.World{ss, K.Order{Nil{}, ui}, c}: hq
    case K.WUndo{} K.World{+ss, K.Order{Con{K.Item{+s, +i}, +di}, +ui}, +c}: undo_found(K.screen_get(ss, s), ss, c, s, i, di, ui, 1n+room, k, {==}, hs, hq, hi)
    case K.WRedo{} K.World{ss, K.Order{di, Nil{}}, c}: hq
    case K.WRedo{} K.World{+ss, K.Order{+di, Con{K.Item{+s, +i}, +ui}}, +c}: redo_found(K.screen_get(ss, s), ss, c, s, i, di, ui, room, k, {==}, hs, hq, hi)
    case K.WUndoBy{+o, +sets} K.World{+ss, +order, +c}: Origin.world(ss, order, c, o, sets, k, hq, found_pair(K.screen_get(ss, k), WI.get(ss, k, hi)))

def back(events: List<&2, K.WOp>, +cap: Nat, +w: K.World) -> K.World:
  match events:
    case Nil{}: w
    case Con{ev, rest}: K.step_world(ev, cap, back(rest, cap, w))

def back_reverse(events: List<&2, K.WOp>, +acc: List<&2, K.WOp>, +cap: Nat, +w: K.World) -> {back(List.reverse.go(&2, K.WOp, events, acc), cap, w) == K.play_world(events, cap, back(acc, cap, w)) : K.World}:
  match events:
    case Nil{}: {==}
    case Con{+ev, +rest}: back_reverse(rest, ev <> acc, cap, w)

def back_clock(events: List<&2, K.WOp>, +cap: Nat, +ss: List<&2, K.Screen>) -> {Clock.good(back(events, cap, K.fresh_world(ss))) == True{} : Bool}:
  match events:
    case Nil{}: Clock.fresh(ss)
    case Con{+ev, +rest}: Clock.step(ev, cap, back(rest, cap, K.fresh_world(ss)), back_clock(rest, cap, ss))

def back_indexes(events: List<&2, K.WOp>, +cap: Nat, +ss: List<&2, K.Screen>) -> {WI.good(back(events, cap, K.fresh_world(ss))) == True{} : Bool}:
  match events:
    case Nil{}: WI.fresh(ss)
    case Con{+ev, +rest}: WI.step(ev, cap, back(rest, cap, K.fresh_world(ss)), back_indexes(rest, cap, ss), back_clock(rest, cap, ss))

def fresh_query(ss: List<&2, K.Screen>, +k: Nat) -> {V.queried(K.fresh_screens(ss), k) == V.Views{Nil{}, Nil{}} : V.Views}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{+s, +ui, st}, +rest}:
      C.thunk(Maybe<&2, K.Screen>, z => {V.found(z) == V.Views{Nil{}, Nil{}} : V.Views}, Nat.is_eq(s, k), Some{K.Screen{s, ui, K.empty_stack()}}, K.screen_get(K.fresh_screens(rest), k), {==}, fresh_query(rest, k))

def back_aligned(events: List<&2, K.WOp>, +room: Nat, +ss: List<&2, K.Screen>, +k: Nat) -> V.Aligned(back(events, 1n+room, K.fresh_world(ss)), k):
  match events:
    case Nil{}: Equal.sym(V.Views, V.queried(K.fresh_screens(ss), k), V.Views{Nil{}, Nil{}}, fresh_query(ss, k))
    case Con{+ev, +rest}:
      +w = back(rest, 1n+room, K.fresh_world(ss))
      step(ev, room, w, k, back_aligned(rest, room, ss, selected(ev, w)), back_aligned(rest, room, ss, k), back_indexes(rest, 1n+room, ss), back_clock(rest, 1n+room, ss))

def positive(+room: Nat, +ss: List<&2, K.Screen>, +events: List<&2, K.WOp>, +k: Nat) -> V.Aligned(Laws.wrun(1n+room, ss, events), k):
  L.subst(K.World, back(List.reverse(&2, K.WOp, events), 1n+room, K.fresh_world(ss)), Laws.wrun(1n+room, ss, events), w => V.Aligned(w, k), back_reverse(events, Nil{}, 1n+room, K.fresh_world(ss)), back_aligned(List.reverse(&2, K.WOp, events), room, ss, k))


def reachable(cap: Nat, +ss: List<&2, K.Screen>, +events: List<&2, K.WOp>, +k: Nat) -> V.Aligned(Laws.wrun(cap, ss, events), k):
  match cap:
    case 0n: Zero.aligned(ss, events, k)
    case 1n+room: positive(room, ss, events, k)

def found_done(s: Maybe<&2, K.Screen>) -> {V.done(V.found(s)) == Laws.found_indexes(s, True{}) : List<&2, Nat>}:
  match s:
    case None{}: {==}
    case Some{K.Screen{k, ui, K.Stack{d, u}}}: {==}

def found_undone(s: Maybe<&2, K.Screen>) -> {V.undone(V.found(s)) == Laws.found_indexes(s, False{}) : List<&2, Nat>}:
  match s:
    case None{}: {==}
    case Some{K.Screen{k, ui, K.Stack{d, u}}}: {==}

def done(+cap: Nat, +ss: List<&2, K.Screen>, +events: List<&2, K.WOp>, +k: Nat) -> {Laws.items_of(K.done_items(K.order_of(Laws.wrun(cap, ss, events))), k) == Laws.stack_indexes(Laws.wrun(cap, ss, events), k, True{}) : List<&2, Nat>}:
  +w = Laws.wrun(cap, ss, events)
  Equal.trans(List<&2, Nat>, Laws.items_of(K.done_items(K.order_of(w)), k), V.done(V.queried(K.screens_of(w), k)), Laws.stack_indexes(w, k, True{}), V.done_eq(V.order(K.order_of(w), k), V.queried(K.screens_of(w), k), reachable(cap, ss, events, k)), found_done(K.screen_get(K.screens_of(w), k)))

def undone(+cap: Nat, +ss: List<&2, K.Screen>, +events: List<&2, K.WOp>, +k: Nat) -> {Laws.items_of(K.undone_items(K.order_of(Laws.wrun(cap, ss, events))), k) == Laws.stack_indexes(Laws.wrun(cap, ss, events), k, False{}) : List<&2, Nat>}:
  +w = Laws.wrun(cap, ss, events)
  Equal.trans(List<&2, Nat>, Laws.items_of(K.undone_items(K.order_of(w)), k), V.undone(V.queried(K.screens_of(w), k)), Laws.stack_indexes(w, k, False{}), V.undone_eq(V.order(K.order_of(w), k), V.queried(K.screens_of(w), k), reachable(cap, ss, events, k)), found_undone(K.screen_get(K.screens_of(w), k)))
