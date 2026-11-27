import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./set-shape.bend as C
import ./world-projection.bend as V
import ./order-projection.bend as P
import ./order-bounds.bend as B
import ./reset.bend as Reset
import ./indexes.bend as I
import ./world-clock.bend as Clock
import ./new-step.bend as Fresh

def gt_self(n: Nat) -> {Nat.is_gt(n, n) == False{} : Bool}:
  match n:
    case 0n: {==}
    case 1n+p: gt_self(p)

def ge_prev(n: Nat) -> {Nat.is_ge(n, 1n+n) == False{} : Bool}:
  match n:
    case 0n: {==}
    case 1n+p: ge_prev(p)

def gt_next(n: Nat) -> {Nat.is_gt(1n+n, n) == True{} : Bool}:
  match n:
    case 0n: {==}
    case 1n+p: gt_next(p)

def maybe_refl(m: Maybe<&2, Nat>) -> {K.maybe_nat_eq(m, m) == True{} : Bool}:
  match m:
    case None{}: {==}
    case Some{+i}: N.is_eq_refl(i)

def record_idle(st: K.Stack, +cap: Nat, +o: K.Order, +s: Nat) -> {K.record_step(cap, o, s, K.summarize(st), K.summarize(st)) == o : K.Order}:
  match st:
    case K.Stack{Nil{}, +u}:
      %Equal.sym(Bool, Nat.is_gt(List.length(&2, K.Entry, u), List.length(&2, K.Entry, u)), False{}, gt_self(List.length(&2, K.Entry, u))) : {Bool.pick(Unit -> K.Order, False{} || _, v => K.reset_order(o, s), v => Bool.pick(Unit -> K.Order, False{}, w => K.record_push(None{}, cap, o, s), w => o)(Unit{}))(Unit{}) == o : K.Order}
      {==}
    case K.Stack{Con{K.Entry{+i, eo, tag, ek, cs}, +d}, +u}:
      %Equal.sym(Bool, Nat.is_eq(i, i), True{}, N.is_eq_refl(i)) : {Bool.pick(Unit -> K.Order, False{} && (True{} || Nat.is_gt(List.length(&2, K.Entry, u), List.length(&2, K.Entry, u))), v => K.reset_order(o, s), v => Bool.pick(Unit -> K.Order, True{} && Bool.not(_) && Nat.is_eq(List.length(&2, K.Entry, u), 0n), w => K.record_push(Some{i}, cap, o, s), w => o)(Unit{}))(Unit{}) == o : K.Order}
      {==}

def reset_local(o: K.Order, +s: Nat, +k: Nat) -> {V.order(K.reset_order(o, s), k) == V.expected(V.order(o, k), s, k, K.empty_stack(), K.reset_order(o, s)) : V.Views}:
  match o:
    case K.Order{+d, +u}:
      L.bool_cases({V.order(K.reset_order(K.Order{d, u}, s), k) == V.expected(V.order(K.Order{d, u}, k), s, k, K.empty_stack(), K.reset_order(K.Order{d, u}, s)) : V.Views}, Nat.is_eq(s, k),
        +yes =>
          %Equal.sym(Nat, k, s, Equal.sym(Nat, s, k, N.eq_of_is_eq(s, k, yes))) : {V.order(K.reset_order(K.Order{d, u}, s), _) == V.expected(V.order(K.Order{d, u}, _), s, _, K.empty_stack(), K.reset_order(K.Order{d, u}, s)) : V.Views}
          Equal.trans(V.Views, V.order(K.reset_order(K.Order{d, u}, s), s), V.stack(K.empty_stack()), V.expected(V.order(K.Order{d, u}, s), s, s, K.empty_stack(), K.reset_order(K.Order{d, u}, s)), V.eq_views(V.order(K.reset_order(K.Order{d, u}, s), s), V.stack(K.empty_stack()), P.drop_self(d, s), P.drop_self(u, s)), Equal.sym(V.Views, V.expected(V.order(K.Order{d, u}, s), s, s, K.empty_stack(), K.reset_order(K.Order{d, u}, s)), V.stack(K.empty_stack()), V.expected_self(V.order(K.Order{d, u}, s), s, K.empty_stack(), K.reset_order(K.Order{d, u}, s)))),
        +no =>
          +other = Equal.trans(Bool, Nat.is_eq(k, s), Nat.is_eq(s, k), False{}, N.is_eq_sym(k, s), no)
          +preserved = V.eq_views(V.order(K.reset_order(K.Order{d, u}, s), k), V.order(K.Order{d, u}, k), Reset.drop_other(d, s, k, other), Reset.drop_other(u, s, k, other))
          +settled = Equal.cong(V.Views, V.Views, z => V.settled(z, None{}, K.reset_order(K.Order{d, u}, s), k), V.order(K.reset_order(K.Order{d, u}, s), k), V.order(K.Order{d, u}, k), preserved)
          Equal.trans(V.Views, V.order(K.reset_order(K.Order{d, u}, s), k), V.settled(V.order(K.Order{d, u}, k), None{}, K.reset_order(K.Order{d, u}, s), k), V.expected(V.order(K.Order{d, u}, k), s, k, K.empty_stack(), K.reset_order(K.Order{d, u}, s)), Equal.trans(V.Views, V.order(K.reset_order(K.Order{d, u}, s), k), V.settled(V.order(K.reset_order(K.Order{d, u}, s), k), None{}, K.reset_order(K.Order{d, u}, s), k), V.settled(V.order(K.Order{d, u}, k), None{}, K.reset_order(K.Order{d, u}, s), k), Equal.sym(V.Views, V.settled(V.order(K.reset_order(K.Order{d, u}, s), k), None{}, K.reset_order(K.Order{d, u}, s), k), V.order(K.reset_order(K.Order{d, u}, s), k), V.settled_order(K.reset_order(K.Order{d, u}, s), None{}, k)), settled), Equal.sym(V.Views, V.expected(V.order(K.Order{d, u}, k), s, k, K.empty_stack(), K.reset_order(K.Order{d, u}, s)), V.settled(V.order(K.Order{d, u}, k), None{}, K.reset_order(K.Order{d, u}, s), k), V.expected_other(V.order(K.Order{d, u}, k), s, k, K.empty_stack(), K.reset_order(K.Order{d, u}, s), no))))

def pushed_local(o: K.Order, +cap: Nat, +s: Nat, +k: Nat, +i: Nat, +eo: K.Origin, +tag: Nat, +ek: K.EntryKind, +cs: List<&2, K.Change>, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +hs: {V.order(o, s) == V.stack(K.Stack{d, u}) : V.Views}) -> {V.order(K.record_push(Some{i}, cap, o, s), k) == V.expected(V.order(o, k), s, k, K.push(cap, K.Stack{d, u}, K.Entry{i, eo, tag, ek, cs}), K.record_push(Some{i}, cap, o, s)) : V.Views}:
  match o:
    case K.Order{+di, +ui}:
      +st2 = K.push(cap, K.Stack{d, u}, K.Entry{i, eo, tag, ek, cs})
      +next = K.record_push(Some{i}, cap, K.Order{di, ui}, s)
      L.bool_cases({V.order(next, k) == V.expected(V.order(K.Order{di, ui}, k), s, k, st2, next) : V.Views}, Nat.is_eq(s, k),
        +yes =>
          %Equal.sym(Nat, k, s, Equal.sym(Nat, s, k, N.eq_of_is_eq(s, k, yes))) : {V.order(next, _) == V.expected(V.order(K.Order{di, ui}, _), s, _, st2, next) : V.Views}
          +proj = Equal.trans(List<&2, Nat>, Laws.items_of(K.bounded(cap, s, K.Item{s, i} <> di), s), List.take(&2, Nat, Laws.items_of(K.Item{s, i} <> di, s), cap), List.take(&2, Nat, i <> Laws.entry_indexes(d), cap), P.bound_self(K.Item{s, i} <> di, s, cap), Equal.cong(List<&2, Nat>, List<&2, Nat>, z => List.take(&2, Nat, z, cap), Laws.items_of(K.Item{s, i} <> di, s), i <> Laws.entry_indexes(d), Equal.trans(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> di, s), i <> Laws.items_of(di, s), i <> Laws.entry_indexes(d), P.self(di, s, i), Equal.cong(List<&2, Nat>, List<&2, Nat>, z => i <> z, Laws.items_of(di, s), Laws.entry_indexes(d), V.done_eq(V.order(K.Order{di, ui}, s), V.stack(K.Stack{d, u}), hs)))))
          +target = V.eq_views(V.order(next, s), V.stack(st2), Equal.trans(List<&2, Nat>, Laws.items_of(K.bounded(cap, s, K.Item{s, i} <> di), s), List.take(&2, Nat, i <> Laws.entry_indexes(d), cap), Laws.entry_indexes(List.take(&2, K.Entry, K.Entry{i, eo, tag, ek, cs} <> d, cap)), proj, Equal.sym(List<&2, Nat>, Laws.entry_indexes(List.take(&2, K.Entry, K.Entry{i, eo, tag, ek, cs} <> d, cap)), List.take(&2, Nat, i <> Laws.entry_indexes(d), cap), I.index_take(K.Entry{i, eo, tag, ek, cs} <> d, cap))), {==})
          Equal.trans(V.Views, V.order(next, s), V.stack(st2), V.expected(V.order(K.Order{di, ui}, s), s, s, st2, next), target, Equal.sym(V.Views, V.expected(V.order(K.Order{di, ui}, s), s, s, st2, next), V.stack(st2), V.expected_self(V.order(K.Order{di, ui}, s), s, st2, next))),
        +no =>
          +proj = Equal.trans(List<&2, Nat>, Laws.items_of(K.bounded(cap, s, K.Item{s, i} <> di), k), Laws.items_of(K.Item{s, i} <> di, k), Laws.items_of(di, k), B.bounded_other(K.Item{s, i} <> di, s, cap, k, no), P.other(di, s, i, k, no))
          Equal.trans(V.Views, V.order(next, k), V.settled(V.order(K.Order{di, ui}, k), None{}, next, k), V.expected(V.order(K.Order{di, ui}, k), s, k, st2, next), V.eq_views(V.order(next, k), V.settled(V.order(K.Order{di, ui}, k), None{}, next, k), proj, {==}), Equal.sym(V.Views, V.expected(V.order(K.Order{di, ui}, k), s, k, st2, next), V.settled(V.order(K.Order{di, ui}, k), None{}, next, k), V.expected_other(V.order(K.Order{di, ui}, k), s, k, st2, next, no))))

def record_pushed(+room: Nat, +order: K.Order, +s: Nat, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +c: Nat, +eo: K.Origin, +tag: Nat, +ek: K.EntryKind, +cs: List<&2, K.Change>, +hc: {Clock.entries(d, c) == True{} : Bool}) -> {K.record_step(1n+room, order, s, K.summarize(K.Stack{d, u}), K.summarize(K.push(1n+room, K.Stack{d, u}, K.Entry{c, eo, tag, ek, cs}))) == K.record_push(Some{c}, 1n+room, order, s) : K.Order}:
  %Equal.sym(Bool, K.maybe_nat_eq(Some{c}, K.index_of(d)), False{}, Fresh.head_fresh(d, c, hc)) : {Bool.pick(Unit -> K.Order, False{} && (Nat.is_gt(List.length(&2, K.Entry, d), 0n) || Nat.is_gt(List.length(&2, K.Entry, u), 0n)), v => K.reset_order(order, s), v => Bool.pick(Unit -> K.Order, True{} && Bool.not(_) && True{}, w => K.record_push(Some{c}, 1n+room, order, s), w => order)(Unit{}))(Unit{}) == K.record_push(Some{c}, 1n+room, order, s) : K.Order}
  {==}

def pushed(+room: Nat, +order: K.Order, +s: Nat, +k: Nat, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +c: Nat, +eo: K.Origin, +tag: Nat, +ek: K.EntryKind, +cs: List<&2, K.Change>, +hs: {V.order(order, s) == V.stack(K.Stack{d, u}) : V.Views}, +hc: {Clock.entries(d, c) == True{} : Bool}) -> {V.order(K.record_step(1n+room, order, s, K.summarize(K.Stack{d, u}), K.summarize(K.push(1n+room, K.Stack{d, u}, K.Entry{c, eo, tag, ek, cs}))), k) == V.expected(V.order(order, k), s, k, K.push(1n+room, K.Stack{d, u}, K.Entry{c, eo, tag, ek, cs}), K.record_step(1n+room, order, s, K.summarize(K.Stack{d, u}), K.summarize(K.push(1n+room, K.Stack{d, u}, K.Entry{c, eo, tag, ek, cs})))) : V.Views}:
  %Equal.sym(K.Order, K.record_step(1n+room, order, s, K.summarize(K.Stack{d, u}), K.summarize(K.push(1n+room, K.Stack{d, u}, K.Entry{c, eo, tag, ek, cs}))), K.record_push(Some{c}, 1n+room, order, s), record_pushed(room, order, s, d, u, c, eo, tag, ek, cs, hc)) : {V.order(_, k) == V.expected(V.order(order, k), s, k, K.push(1n+room, K.Stack{d, u}, K.Entry{c, eo, tag, ek, cs}), _) : V.Views}
  pushed_local(order, 1n+room, s, k, c, eo, tag, ek, cs, d, u, hs)

def idle_record(+cap: Nat, +order: K.Order, +s: Nat, +k: Nat, +st: K.Stack, +hs: {V.order(order, s) == V.stack(st) : V.Views}) -> {V.order(K.record_step(cap, order, s, K.summarize(st), K.summarize(st)), k) == V.expected(V.order(order, k), s, k, st, K.record_step(cap, order, s, K.summarize(st), K.summarize(st))) : V.Views}:
  %Equal.sym(K.Order, K.record_step(cap, order, s, K.summarize(st), K.summarize(st)), order, record_idle(st, cap, order, s)) : {V.order(_, k) == V.expected(V.order(order, k), s, k, st, _) : V.Views}
  V.idle(order, s, k, st, hs)

def actor(fx: List<&2, Nat>, cs: List<&2, K.Change>, +room: Nat, +order: K.Order, +s: Nat, +k: Nat, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +c: Nat, +eo: K.Origin, +tag: Nat, +hs: {V.order(order, s) == V.stack(K.Stack{d, u}) : V.Views}, +hc: {Clock.entries(d, c) == True{} : Bool}) -> {V.order(K.record_step(1n+room, order, s, K.summarize(K.Stack{d, u}), K.summarize(K.observe_actor(fx, cs, 1n+room, K.Stack{d, u}, c, eo, tag))), k) == V.expected(V.order(order, k), s, k, K.observe_actor(fx, cs, 1n+room, K.Stack{d, u}, c, eo, tag), K.record_step(1n+room, order, s, K.summarize(K.Stack{d, u}), K.summarize(K.observe_actor(fx, cs, 1n+room, K.Stack{d, u}, c, eo, tag)))) : V.Views}:
  match fx cs:
    case Con{x, xs} cs2: pushed(room, order, s, k, d, u, c, eo, tag, K.BarrierStep{}, Nil{}, hs, hc)
    case Nil{} Nil{}: idle_record(1n+room, order, s, k, K.Stack{d, u}, hs)
    case Nil{} Con{+x, +rest}: pushed(room, order, s, k, d, u, c, eo, tag, K.LocalStep{}, x <> rest, hs, hc)

def observed(eo: K.Origin, +room: Nat, +order: K.Order, +s: Nat, +k: Nat, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +c: Nat, +tag: Nat, +before: List<&2, K.Slot>, +after: List<&2, K.Slot>, +fx: List<&2, Nat>, +hs: {V.order(order, s) == V.stack(K.Stack{d, u}) : V.Views}, +hc: {Clock.entries(d, c) == True{} : Bool}) -> {V.order(K.record_step(1n+room, order, s, K.summarize(K.Stack{d, u}), K.summarize(K.observe_step(1n+room, K.Stack{d, u}, K.Step{c, eo, tag, before, after, fx}))), k) == V.expected(V.order(order, k), s, k, K.observe_step(1n+room, K.Stack{d, u}, K.Step{c, eo, tag, before, after, fx}), K.record_step(1n+room, order, s, K.summarize(K.Stack{d, u}), K.summarize(K.observe_step(1n+room, K.Stack{d, u}, K.Step{c, eo, tag, before, after, fx})))) : V.Views}:
  match eo:
    case K.System{}: idle_record(1n+room, order, s, k, K.Stack{d, u}, hs)
    case K.Person{}: actor(fx, K.diff(before, after), room, order, s, k, d, u, c, K.Person{}, tag, hs, hc)
    case K.Agent{}: actor(fx, K.diff(before, after), room, order, s, k, d, u, c, K.Agent{}, tag, hs, hc)

def reset_stack(st: K.Stack, +cap: Nat, +order: K.Order, +s: Nat, +k: Nat, +hs: {V.order(order, s) == V.stack(st) : V.Views}) -> {V.order(K.record_step(cap, order, s, K.summarize(st), K.summarize(K.empty_stack())), k) == V.expected(V.order(order, k), s, k, K.empty_stack(), K.record_step(cap, order, s, K.summarize(st), K.summarize(K.empty_stack()))) : V.Views}:
  match st:
    case K.Stack{Nil{}, Nil{}}: idle_record(cap, order, s, k, K.empty_stack(), hs)
    case K.Stack{Nil{}, Con{u, us}}: reset_local(order, s, k)
    case K.Stack{Con{d, ds}, u}: reset_local(order, s, k)
