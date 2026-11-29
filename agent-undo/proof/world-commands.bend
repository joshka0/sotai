import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./world-projection.bend as V
import ./world-correspondence.bend as W
import ./order-projection.bend as P
import ./order-press.bend as Press
import ./indexes.bend as I
import ./world-indexes.bend as WI
import ./world-zero.bend as Z
import ./logs.bend as Logs
import ./set-shape.bend as C

def undo_flag(found: Maybe<&2, K.Screen>) -> Bool:
  match found:
    case None{}: False{}
    case Some{K.Screen{k, ui, st}}: Laws.is_restore(Laws.outcome_of(K.undo(st, ui)))

def redo_flag(+cap: Nat, found: Maybe<&2, K.Screen>) -> Bool:
  match found:
    case None{}: False{}
    case Some{K.Screen{k, ui, st}}: Laws.is_restore(Laws.outcome_of(K.redo(cap, st, ui)))

def undo_known(+s: Nat, +i: Nat, +di: List<&2, K.Item>, +ui: List<&2, K.Item>, +cur: List<&2, K.Slot>, st: K.Stack, +hs: {V.order(K.Order{K.Item{s, i} <> di, ui}, s) == V.stack(st) : V.Views}, +hi: {I.stack(st) == True{} : Bool}) -> {K.after_undo(K.Order{K.Item{s, i} <> di, ui}, s, K.summarize(st), K.summarize(Laws.stack_of(K.undo(st, cur)))) == K.Order{di, Bool.pick(List<&2, K.Item>, Laws.is_restore(Laws.outcome_of(K.undo(st, cur))), K.Item{s, i} <> ui, ui)} : K.Order}:
  match st:
    case K.Stack{Nil{}, +u}:
      Press.nil_clash({K.after_undo(K.Order{K.Item{s, i} <> di, ui}, s, K.summarize(K.Stack{Nil{}, u}), K.summarize(K.Stack{Nil{}, u})) == K.Order{di, ui} : K.Order}, i, Laws.items_of(di, s), Equal.trans(List<&2, Nat>, i <> Laws.items_of(di, s), Laws.items_of(K.Item{s, i} <> di, s), Nil{}, Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> di, s), i <> Laws.items_of(di, s), P.self(di, s, i)), V.done_eq(V.order(K.Order{K.Item{s, i} <> di, ui}, s), V.stack(K.Stack{Nil{}, u}), hs)))
    case K.Stack{Con{K.Entry{+j, +eo, +tag, +ek, +cs}, +d}, +u}:
      +st0 = {K.Stack{K.Entry{j, eo, tag, ek, cs} <> d, u} : K.Stack}
      +he = Press.projected_head(s, i, di, j, Laws.entry_indexes(d), V.done_eq(V.order(K.Order{K.Item{s, i} <> di, ui}, s), V.stack(st0), hs))
      +hs2 = L.subst(Nat, i, j, z => {V.order(K.Order{K.Item{s, z} <> di, ui}, s) == V.stack(st0) : V.Views}, he, hs)
      +ht = Press.projected_tail(s, j, di, Laws.entry_indexes(d), V.done_eq(V.order(K.Order{K.Item{s, j} <> di, ui}, s), V.stack(st0), hs2))
      +ha = L.subst(List<&2, Nat>, Laws.entry_indexes(d), Laws.items_of(di, s), z => {K.mem(z, j) == False{} : Bool}, Equal.sym(List<&2, Nat>, Laws.items_of(di, s), Laws.entry_indexes(d), ht), L.not_true(K.mem(Laws.entry_indexes(d), j), L.and_l(Bool.not(K.mem(Laws.entry_indexes(d), j)), Laws.distinct(Laws.entry_indexes(d)), I.done_unique(j <> Laws.entry_indexes(d), Laws.entry_indexes(u), hi))))
      +p = K.undo(st0, cur)
      +r = Laws.is_restore(Laws.outcome_of(p))
      +st2 = {K.Stack{d, Bool.pick(List<&2, K.Entry>, r, K.Entry{j, eo, tag, ek, cs} <> u, u)} : K.Stack}
      %Equal.sym(Nat, i, j, he) : {K.after_undo(K.Order{K.Item{s, _} <> di, ui}, s, K.summarize(st0), K.summarize(Laws.stack_of(p))) == K.Order{di, Bool.pick(List<&2, K.Item>, r, K.Item{s, _} <> ui, ui)} : K.Order}
      %Equal.sym(K.Stack, Laws.stack_of(p), st2, Press.undo_shape(ek, s, j, eo, tag, cs, d, u, cur)) : {K.after_undo(K.Order{K.Item{s, j} <> di, ui}, s, K.summarize(st0), K.summarize(_)) == K.Order{di, Bool.pick(List<&2, K.Item>, r, K.Item{s, j} <> ui, ui)} : K.Order}
      Press.undo_order(r, s, j, di, ui, eo, tag, ek, cs, d, u, ha)

def redo_known(+room: Nat, +s: Nat, +i: Nat, +di: List<&2, K.Item>, +ui: List<&2, K.Item>, +cur: List<&2, K.Slot>, st: K.Stack, +hs: {V.order(K.Order{di, K.Item{s, i} <> ui}, s) == V.stack(st) : V.Views}, +hi: {I.stack(st) == True{} : Bool}) -> {K.after_redo(1n+room, K.Order{di, K.Item{s, i} <> ui}, s, K.summarize(st), K.summarize(Laws.stack_of(K.redo(1n+room, st, cur)))) == K.Order{Bool.pick(List<&2, K.Item>, Laws.is_restore(Laws.outcome_of(K.redo(1n+room, st, cur))), K.bounded(1n+room, s, K.Item{s, i} <> di), di), ui} : K.Order}:
  match st:
    case K.Stack{+d, Nil{}}:
      Press.nil_clash({K.after_redo(1n+room, K.Order{di, K.Item{s, i} <> ui}, s, K.summarize(K.Stack{d, Nil{}}), K.summarize(K.Stack{d, Nil{}})) == K.Order{di, ui} : K.Order}, i, Laws.items_of(ui, s), Equal.trans(List<&2, Nat>, i <> Laws.items_of(ui, s), Laws.items_of(K.Item{s, i} <> ui, s), Nil{}, Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> ui, s), i <> Laws.items_of(ui, s), P.self(ui, s, i)), V.undone_eq(V.order(K.Order{di, K.Item{s, i} <> ui}, s), V.stack(K.Stack{d, Nil{}}), hs)))
    case K.Stack{+d, Con{K.Entry{+j, +eo, +tag, +ek, +cs}, +u}}:
      +st0 = {K.Stack{d, K.Entry{j, eo, tag, ek, cs} <> u} : K.Stack}
      +he = Press.projected_head(s, i, ui, j, Laws.entry_indexes(u), V.undone_eq(V.order(K.Order{di, K.Item{s, i} <> ui}, s), V.stack(st0), hs))
      +hs2 = L.subst(Nat, i, j, z => {V.order(K.Order{di, K.Item{s, z} <> ui}, s) == V.stack(st0) : V.Views}, he, hs)
      +ht = Press.projected_tail(s, j, ui, Laws.entry_indexes(u), V.undone_eq(V.order(K.Order{di, K.Item{s, j} <> ui}, s), V.stack(st0), hs2))
      +ha = L.subst(List<&2, Nat>, Laws.entry_indexes(u), Laws.items_of(ui, s), z => {K.mem(z, j) == False{} : Bool}, Equal.sym(List<&2, Nat>, Laws.items_of(ui, s), Laws.entry_indexes(u), ht), L.not_true(K.mem(Laws.entry_indexes(u), j), L.and_l(Bool.not(K.mem(Laws.entry_indexes(u), j)), Laws.distinct(Laws.entry_indexes(u)), I.undone_unique(Laws.entry_indexes(d), j <> Laws.entry_indexes(u), hi))))
      +hd = I.apart_absent(Laws.entry_indexes(d), j <> Laws.entry_indexes(u), j, L.or_true_l(Nat.is_eq(j, j), K.mem(Laws.entry_indexes(u), j), N.is_eq_refl(j)), I.separated(Laws.entry_indexes(d), j <> Laws.entry_indexes(u), hi))
      +p = K.redo(1n+room, st0, cur)
      +r = Laws.is_restore(Laws.outcome_of(p))
      +st2 = {K.Stack{Bool.pick(List<&2, K.Entry>, r, List.take(&2, K.Entry, K.Entry{j, eo, tag, ek, cs} <> d, 1n+room), d), u} : K.Stack}
      %Equal.sym(Nat, i, j, he) : {K.after_redo(1n+room, K.Order{di, K.Item{s, _} <> ui}, s, K.summarize(st0), K.summarize(Laws.stack_of(p))) == K.Order{Bool.pick(List<&2, K.Item>, r, K.bounded(1n+room, s, K.Item{s, _} <> di), di), ui} : K.Order}
      %Equal.sym(K.Stack, Laws.stack_of(p), st2, Press.redo_shape(ek, 1n+room, j, eo, tag, cs, d, u, cur)) : {K.after_redo(1n+room, K.Order{di, K.Item{s, j} <> ui}, s, K.summarize(st0), K.summarize(_)) == K.Order{Bool.pick(List<&2, K.Item>, r, K.bounded(1n+room, s, K.Item{s, j} <> di), di), ui} : K.Order}
      Press.redo_order(r, room, s, j, di, ui, eo, tag, ek, cs, d, u, ha, hd)

def source_order(forward: Bool, +s: Nat, +i: Nat, +rest: List<&2, K.Item>, +other: List<&2, K.Item>) -> K.Order:
  match forward:
    case True{}: K.Order{other, K.Item{s, i} <> rest}
    case False{}: K.Order{K.Item{s, i} <> rest, other}

def pressed(+forward: Bool, +cap: Nat, +st: K.Stack, +cur: List<&2, K.Slot>) -> K.Pressed:
  Bool.pick(Unit -> K.Pressed, forward, v => K.redo(cap, st, cur), v => K.undo(st, cur))(Unit{})

def flag(+forward: Bool, +cap: Nat, found: Maybe<&2, K.Screen>) -> Bool:
  match found:
    case None{}: False{}
    case Some{K.Screen{k, cur, st}}: Laws.is_restore(Laws.outcome_of(pressed(forward, cap, st, cur)))

def result_order(forward: Bool, +cap: Nat, +s: Nat, +i: Nat, +rest: List<&2, K.Item>, +other: List<&2, K.Item>, +restore: Bool) -> K.Order:
  match forward:
    case True{}: K.Order{Bool.pick(List<&2, K.Item>, restore, K.bounded(cap, s, K.Item{s, i} <> other), other), rest}
    case False{}: K.Order{rest, Bool.pick(List<&2, K.Item>, restore, K.Item{s, i} <> other, other)}

def after_known(forward: Bool, +room: Nat, +s: Nat, +i: Nat, +rest: List<&2, K.Item>, +other: List<&2, K.Item>, +cur: List<&2, K.Slot>, +st: K.Stack, +hs: {V.order(source_order(forward, s, i, rest, other), s) == V.stack(st) : V.Views}, +hi: {I.stack(st) == True{} : Bool}) -> {K.after_press(1n+room, source_order(forward, s, i, rest, other), s, forward, K.summarize(st), K.summarize(Laws.stack_of(pressed(forward, 1n+room, st, cur)))) == result_order(forward, 1n+room, s, i, rest, other, Laws.is_restore(Laws.outcome_of(pressed(forward, 1n+room, st, cur)))) : K.Order}:
  match forward:
    case True{}: redo_known(room, s, i, other, rest, cur, st, hs, hi)
    case False{}: undo_known(s, i, rest, other, cur, st, hs, hi)

def missing(-G: Type, forward: Bool, +ss: List<&2, K.Screen>, +c: Nat, +s: Nat, +i: Nat, +rest: List<&2, K.Item>, +other: List<&2, K.Item>, +hg: {K.screen_get(ss, s) == None{} : Maybe<&2, K.Screen>}, +hs: V.Aligned(K.World{ss, source_order(forward, s, i, rest, other), c}, s)) -> G:
  match forward:
    case True{}:
      +h = Equal.trans(V.Views, V.order(K.Order{other, K.Item{s, i} <> rest}, s), V.queried(ss, s), V.Views{Nil{}, Nil{}}, hs, Equal.cong(Maybe<&2, K.Screen>, V.Views, z => V.found(z), K.screen_get(ss, s), None{}, hg))
      Press.nil_clash(G, i, Laws.items_of(rest, s), Equal.trans(List<&2, Nat>, i <> Laws.items_of(rest, s), Laws.items_of(K.Item{s, i} <> rest, s), Nil{}, Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> rest, s), i <> Laws.items_of(rest, s), P.self(rest, s, i)), V.undone_eq(V.order(K.Order{other, K.Item{s, i} <> rest}, s), V.Views{Nil{}, Nil{}}, h)))
    case False{}:
      +h = Equal.trans(V.Views, V.order(K.Order{K.Item{s, i} <> rest, other}, s), V.queried(ss, s), V.Views{Nil{}, Nil{}}, hs, Equal.cong(Maybe<&2, K.Screen>, V.Views, z => V.found(z), K.screen_get(ss, s), None{}, hg))
      Press.nil_clash(G, i, Laws.items_of(rest, s), Equal.trans(List<&2, Nat>, i <> Laws.items_of(rest, s), Laws.items_of(K.Item{s, i} <> rest, s), Nil{}, Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> rest, s), i <> Laws.items_of(rest, s), P.self(rest, s, i)), V.done_eq(V.order(K.Order{K.Item{s, i} <> rest, other}, s), V.Views{Nil{}, Nil{}}, h)))

def found_result(found: Maybe<&2, K.Screen>, +forward: Bool, +room: Nat, +ss: List<&2, K.Screen>, +c: Nat, +s: Nat, +i: Nat, +rest: List<&2, K.Item>, +other: List<&2, K.Item>, +hg: {K.screen_get(ss, s) == found : Maybe<&2, K.Screen>}, +hs: V.Aligned(K.World{ss, source_order(forward, s, i, rest, other), c}, s), +hi: {WI.screens(ss) == True{} : Bool}) -> {K.order_of(K.world_press_on(found, 1n+room, K.World{ss, source_order(forward, s, i, rest, other), c}, forward)) == result_order(forward, 1n+room, s, i, rest, other, flag(forward, 1n+room, found)) : K.Order}:
  match found:
    case None{}: missing({K.order_of(K.world_press_on(None{}, 1n+room, K.World{ss, source_order(forward, s, i, rest, other), c}, forward)) == result_order(forward, 1n+room, s, i, rest, other, False{}) : K.Order}, forward, ss, c, s, i, rest, other, hg, hs)
    case Some{K.Screen{+key, +cur, +st}}:
      +hk = N.eq_of_is_eq(key, s, L.subst(Maybe<&2, K.Screen>, K.screen_get(ss, s), Some{K.Screen{key, cur, st}}, z => {V.key_is(z, s) == True{} : Bool}, hg, V.get_key(ss, s)))
      +hg2 = Equal.trans(Maybe<&2, K.Screen>, K.screen_get(ss, s), Some{K.Screen{key, cur, st}}, Some{K.Screen{s, cur, st}}, hg, Equal.cong(Nat, Maybe<&2, K.Screen>, z => Some{K.Screen{z, cur, st}}, key, s, hk))
      +hst = L.subst(Maybe<&2, K.Screen>, K.screen_get(ss, s), Some{K.Screen{key, cur, st}}, z => {WI.found(z) == True{} : Bool}, hg, WI.get(ss, s, hi))
      +p = pressed(forward, 1n+room, st, cur)
      %Equal.sym(Nat, key, s, hk) : {K.order_of(K.world_press_on(Some{K.Screen{_, cur, st}}, 1n+room, K.World{ss, source_order(forward, s, i, rest, other), c}, forward)) == result_order(forward, 1n+room, s, i, rest, other, Laws.is_restore(Laws.outcome_of(p))) : K.Order}
      %Equal.sym(K.Stack, K.screen_stack(K.pressed_screen(p, s, cur)), Laws.stack_of(p), V.pressed_stack(p, s, cur)) : {K.after_press(1n+room, source_order(forward, s, i, rest, other), s, forward, K.summarize(st), K.summarize(_)) == result_order(forward, 1n+room, s, i, rest, other, Laws.is_restore(Laws.outcome_of(p))) : K.Order}
      after_known(forward, room, s, i, rest, other, cur, st, W.target(ss, source_order(forward, s, i, rest, other), c, s, cur, st, hg2, hs), hst)

def world_result(forward: Bool, +room: Nat, +ss: List<&2, K.Screen>, +c: Nat, +s: Nat, +i: Nat, +rest: List<&2, K.Item>, +other: List<&2, K.Item>, +hs: V.Aligned(K.World{ss, source_order(forward, s, i, rest, other), c}, s), +hi: {WI.screens(ss) == True{} : Bool}) -> {K.order_of(K.world_press(K.next_screen(source_order(forward, s, i, rest, other), forward), 1n+room, K.World{ss, source_order(forward, s, i, rest, other), c}, forward)) == result_order(forward, 1n+room, s, i, rest, other, flag(forward, 1n+room, K.screen_get(ss, s))) : K.Order}:
  match forward:
    case True{}: found_result(K.screen_get(ss, s), True{}, room, ss, c, s, i, rest, other, {==}, hs, hi)
    case False{}: found_result(K.screen_get(ss, s), False{}, room, ss, c, s, i, rest, other, {==}, hs, hi)

def chosen_items(+o: K.Order, +forward: Bool) -> List<&2, K.Item>:
  Bool.pick(List<&2, K.Item>, forward, K.undone_items(o), K.done_items(o))

def consumes(forward: Bool, +room: Nat, w: K.World, +s: Nat, +i: Nat, +rest: List<&2, K.Item>, +newest: {chosen_items(K.order_of(w), forward) == K.Item{s, i} <> rest : List<&2, K.Item>}, +hs: V.Aligned(w, s), +hi: {WI.good(w) == True{} : Bool}) -> {chosen_items(K.order_of(K.world_press(K.next_screen(K.order_of(w), forward), 1n+room, w, forward)), forward) == rest : List<&2, K.Item>}:
  match forward w:
    case True{} K.World{+ss, K.Order{+di, +ui}, +c}:
      +hs2 = L.subst(List<&2, K.Item>, ui, K.Item{s, i} <> rest, z => V.Aligned(K.World{ss, K.Order{di, z}, c}, s), newest, hs)
      %Equal.sym(List<&2, K.Item>, ui, K.Item{s, i} <> rest, newest) : {chosen_items(K.order_of(K.world_press(K.next_screen(K.Order{di, _}, True{}), 1n+room, K.World{ss, K.Order{di, _}, c}, True{})), True{}) == rest : List<&2, K.Item>}
      Equal.cong(K.Order, List<&2, K.Item>, z => K.undone_items(z), K.order_of(K.world_press(K.next_screen(K.Order{di, K.Item{s, i} <> rest}, True{}), 1n+room, K.World{ss, K.Order{di, K.Item{s, i} <> rest}, c}, True{})), result_order(True{}, 1n+room, s, i, rest, di, flag(True{}, 1n+room, K.screen_get(ss, s))), world_result(True{}, room, ss, c, s, i, rest, di, hs2, hi))
    case False{} K.World{+ss, K.Order{+di, +ui}, +c}:
      +hs2 = L.subst(List<&2, K.Item>, di, K.Item{s, i} <> rest, z => V.Aligned(K.World{ss, K.Order{z, ui}, c}, s), newest, hs)
      %Equal.sym(List<&2, K.Item>, di, K.Item{s, i} <> rest, newest) : {chosen_items(K.order_of(K.world_press(K.next_screen(K.Order{_, ui}, False{}), 1n+room, K.World{ss, K.Order{_, ui}, c}, False{})), False{}) == rest : List<&2, K.Item>}
      Equal.cong(K.Order, List<&2, K.Item>, z => K.done_items(z), K.order_of(K.world_press(K.next_screen(K.Order{K.Item{s, i} <> rest, ui}, False{}), 1n+room, K.World{ss, K.Order{K.Item{s, i} <> rest, ui}, c}, False{})), result_order(False{}, 1n+room, s, i, rest, ui, flag(False{}, 1n+room, K.screen_get(ss, s))), world_result(False{}, room, ss, c, s, i, rest, ui, hs2, hi))

def press_event(forward: Bool) -> K.WOp:
  match forward:
    case True{}: K.WRedo{}
    case False{}: K.WUndo{}

def step_press(forward: Bool, +cap: Nat, +w: K.World) -> {K.step_world(press_event(forward), cap, w) == K.world_press(K.next_screen(K.order_of(w), forward), cap, w, forward) : K.World}:
  match forward:
    case True{}: {==}
    case False{}: {==}

def empty_chosen(forward: Bool) -> {chosen_items(Z.empty(), forward) == Nil{} : List<&2, K.Item>}:
  match forward:
    case True{}: {==}
    case False{}: {==}

def run_consumes(+forward: Bool, cap: Nat, +ss: List<&2, K.Screen>, +events: List<&2, K.WOp>, +s: Nat, +i: Nat, +rest: List<&2, K.Item>, +newest: {chosen_items(K.order_of(Laws.wrun(cap, ss, events)), forward) == K.Item{s, i} <> rest : List<&2, K.Item>}) -> {chosen_items(K.order_of(Laws.wrun_then(cap, ss, events, [press_event(forward)])), forward) == rest : List<&2, K.Item>}:
  match cap:
    case 0n:
      +w = Laws.wrun(0n, ss, events)
      +h0 = Equal.trans(List<&2, K.Item>, chosen_items(Z.empty(), forward), chosen_items(K.order_of(w), forward), K.Item{s, i} <> rest, Equal.cong(K.Order, List<&2, K.Item>, z => chosen_items(z, forward), Z.empty(), K.order_of(w), Equal.sym(K.Order, K.order_of(w), Z.empty(), Z.reachable(ss, events))), newest)
      +bad = Equal.trans(List<&2, K.Item>, Nil{}, chosen_items(Z.empty(), forward), K.Item{s, i} <> rest, Equal.sym(List<&2, K.Item>, chosen_items(Z.empty(), forward), Nil{}, empty_chosen(forward)), h0)
      L.absurd({chosen_items(K.order_of(Laws.wrun_then(0n, ss, events, [press_event(forward)])), forward) == rest : List<&2, K.Item>}, Equal.cong(List<&2, K.Item>, Bool, z => List.is_empty(&2, K.Item, z), Nil{}, K.Item{s, i} <> rest, bad))
    case 1n+(+room):
      +w = Laws.wrun(1n+room, ss, events)
      %Equal.sym(K.World, Laws.wrun_then(1n+room, ss, events, [press_event(forward)]), K.step_world(press_event(forward), 1n+room, w), Logs.world_append(events, [press_event(forward)], 1n+room, K.fresh_world(ss))) : {chosen_items(K.order_of(_), forward) == rest : List<&2, K.Item>}
      %Equal.sym(K.World, K.step_world(press_event(forward), 1n+room, w), K.world_press(K.next_screen(K.order_of(w), forward), 1n+room, w, forward), step_press(forward, 1n+room, w)) : {chosen_items(K.order_of(_), forward) == rest : List<&2, K.Item>}
      consumes(forward, room, w, s, i, rest, newest, W.reachable(1n+room, ss, events, s), WI.reachable(1n+room, ss, events))

def restores(w: K.World, +room: Nat, +k: Nat, +target: {K.next_screen(K.order_of(w), False{}) == Some{k} : Maybe<&2, Nat>}, +hr: {flag(False{}, 1n+room, K.screen_get(K.screens_of(w), k)) == True{} : Bool}, +hs: V.Aligned(w, k), +hi: {WI.good(w) == True{} : Bool}) -> {K.next_screen(K.order_of(K.step_world(K.WUndo{}, 1n+room, w)), True{}) == Some{k} : Maybe<&2, Nat>}:
  match w:
    case K.World{ss, K.Order{Nil{}, ui}, c}: L.none_not_some(Nat, {K.next_screen(K.order_of(K.step_world(K.WUndo{}, 1n+room, K.World{ss, K.Order{Nil{}, ui}, c})), True{}) == Some{k} : Maybe<&2, Nat>}, k, target)
    case K.World{+ss, K.Order{Con{K.Item{+s, +i}, +di}, +ui}, +c}:
      +he = L.some_inj(Nat, s, k, target)
      +hs2 = L.subst(Nat, k, s, z => V.Aligned(K.World{ss, K.Order{K.Item{s, i} <> di, ui}, c}, z), Equal.sym(Nat, s, k, he), hs)
      +hr2 = L.subst(Nat, k, s, z => {flag(False{}, 1n+room, K.screen_get(ss, z)) == True{} : Bool}, Equal.sym(Nat, s, k, he), hr)
      +hw = world_result(False{}, room, ss, c, s, i, di, ui, hs2, hi)
      %Equal.sym(Nat, k, s, Equal.sym(Nat, s, k, he)) : {K.next_screen(K.order_of(K.step_world(K.WUndo{}, 1n+room, K.World{ss, K.Order{K.Item{s, i} <> di, ui}, c})), True{}) == Some{_} : Maybe<&2, Nat>}
      %Equal.sym(K.Order, K.order_of(K.step_world(K.WUndo{}, 1n+room, K.World{ss, K.Order{K.Item{s, i} <> di, ui}, c})), result_order(False{}, 1n+room, s, i, di, ui, flag(False{}, 1n+room, K.screen_get(ss, s))), hw) : {K.next_screen(_, True{}) == Some{s} : Maybe<&2, Nat>}
      %Equal.sym(Bool, flag(False{}, 1n+room, K.screen_get(ss, s)), True{}, hr2) : {K.next_screen(result_order(False{}, 1n+room, s, i, di, ui, _), True{}) == Some{s} : Maybe<&2, Nat>}
      {==}

def run_restores(cap: Nat, +ss: List<&2, K.Screen>, +events: List<&2, K.WOp>, +k: Nat, +target: {K.next_screen(K.order_of(Laws.wrun(cap, ss, events)), False{}) == Some{k} : Maybe<&2, Nat>}, +hr: {flag(False{}, cap, K.screen_get(K.screens_of(Laws.wrun(cap, ss, events)), k)) == True{} : Bool}) -> {K.next_screen(K.order_of(Laws.wrun_then(cap, ss, events, [K.WUndo{}])), True{}) == Some{k} : Maybe<&2, Nat>}:
  match cap:
    case 0n:
      +bad = L.subst(K.Order, K.order_of(Laws.wrun(0n, ss, events)), Z.empty(), z => {K.next_screen(z, False{}) == Some{k} : Maybe<&2, Nat>}, Z.reachable(ss, events), target)
      L.none_not_some(Nat, {K.next_screen(K.order_of(Laws.wrun_then(0n, ss, events, [K.WUndo{}])), True{}) == Some{k} : Maybe<&2, Nat>}, k, bad)
    case 1n+(+room):
      +w = Laws.wrun(1n+room, ss, events)
      %Equal.sym(K.World, Laws.wrun_then(1n+room, ss, events, [K.WUndo{}]), K.step_world(K.WUndo{}, 1n+room, w), Logs.world_append(events, [K.WUndo{}], 1n+room, K.fresh_world(ss))) : {K.next_screen(K.order_of(_), True{}) == Some{k} : Maybe<&2, Nat>}
      restores(w, room, k, target, hr, W.reachable(1n+room, ss, events, k), WI.reachable(1n+room, ss, events))
