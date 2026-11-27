import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N

def projections(+w: K.World, +j: Nat) -> List<&2, Nat> & List<&2, Nat>:
  (Laws.items_of(K.done_items(K.order_of(w)), j), Laws.items_of(K.undone_items(K.order_of(w)), j))

def drop_other(items: List<&2, K.Item>, +k: Nat, +j: Nat, +other: {Nat.is_eq(j, k) == False{} : Bool}) -> {Laws.items_of(K.drop_screen(items, k), j) == Laws.items_of(items, j) : List<&2, Nat>}:
  match items:
    case Nil{}: {==}
    case Con{K.Item{+s, +i}, +rest}:
      L.bool_cases({Laws.items_of(K.drop_screen(K.Item{s, i} <> rest, k), j) == Laws.items_of(K.Item{s, i} <> rest, j) : List<&2, Nat>}, Nat.is_eq(s, k),
        +yes =>
          +sj = L.subst(Nat, k, s, x => {Nat.is_eq(x, j) == False{} : Bool}, Equal.sym(Nat, s, k, N.eq_of_is_eq(s, k, yes)), Equal.trans(Bool, Nat.is_eq(k, j), Nat.is_eq(j, k), False{}, N.is_eq_sym(k, j), other))
          +drop = L.bpick_t(List<&2, K.Item>, K.drop_screen(rest, k), K.Item{s, i} <> K.drop_screen(rest, k), Nat.is_eq(s, k), yes)
          Equal.trans(List<&2, Nat>, Laws.items_of(K.drop_screen(K.Item{s, i} <> rest, k), j), Laws.items_of(rest, j), Laws.items_of(K.Item{s, i} <> rest, j), Equal.trans(List<&2, Nat>, Laws.items_of(K.drop_screen(K.Item{s, i} <> rest, k), j), Laws.items_of(K.drop_screen(rest, k), j), Laws.items_of(rest, j), Equal.cong(List<&2, K.Item>, List<&2, Nat>, x => Laws.items_of(x, j), K.drop_screen(K.Item{s, i} <> rest, k), K.drop_screen(rest, k), drop), drop_other(rest, k, j, other)), Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> rest, j), Laws.items_of(rest, j), L.bpick_f(List<&2, Nat>, i <> Laws.items_of(rest, j), Laws.items_of(rest, j), Nat.is_eq(s, j), sj))),
        +no =>
          +drop = L.bpick_f(List<&2, K.Item>, K.drop_screen(rest, k), K.Item{s, i} <> K.drop_screen(rest, k), Nat.is_eq(s, k), no)
          Equal.trans(List<&2, Nat>, Laws.items_of(K.drop_screen(K.Item{s, i} <> rest, k), j), Laws.items_of(K.Item{s, i} <> K.drop_screen(rest, k), j), Laws.items_of(K.Item{s, i} <> rest, j), Equal.cong(List<&2, K.Item>, List<&2, Nat>, x => Laws.items_of(x, j), K.drop_screen(K.Item{s, i} <> rest, k), K.Item{s, i} <> K.drop_screen(rest, k), drop), Equal.cong(List<&2, Nat>, List<&2, Nat>, +x => Bool.pick(List<&2, Nat>, Nat.is_eq(s, j), i <> x, x), Laws.items_of(K.drop_screen(rest, k), j), Laws.items_of(rest, j), drop_other(rest, k, j, other))))

def order_projections(+o: K.Order, +j: Nat) -> List<&2, Nat> & List<&2, Nat>:
  (Laws.items_of(K.done_items(o), j), Laws.items_of(K.undone_items(o), j))

def reset_other(order: K.Order, +k: Nat, +j: Nat, +other: {Nat.is_eq(j, k) == False{} : Bool}) -> {order_projections(K.reset_order(order, k), j) == order_projections(order, j) : List<&2, Nat> & List<&2, Nat>}:
  match order:
    case K.Order{+done, +undone}:
      %Equal.sym(List<&2, Nat>, Laws.items_of(K.drop_screen(done, k), j), Laws.items_of(done, j), drop_other(done, k, j, other)) : {(_, Laws.items_of(K.drop_screen(undone, k), j)) == (Laws.items_of(done, j), Laws.items_of(undone, j)) : List<&2, Nat> & List<&2, Nat>}
      Equal.cong(List<&2, Nat>, List<&2, Nat> & List<&2, Nat>, x => (Laws.items_of(done, j), x), Laws.items_of(K.drop_screen(undone, k), j), Laws.items_of(undone, j), drop_other(undone, k, j, other))

def reset_choice(c: Bool, +order: K.Order, +k: Nat, +j: Nat, +other: {Nat.is_eq(j, k) == False{} : Bool}) -> {order_projections(Bool.pick(Unit -> K.Order, c, u => K.reset_order(order, k), u => order)(Unit{}), j) == order_projections(order, j) : List<&2, Nat> & List<&2, Nat>}:
  match c:
    case True{}: reset_other(order, k, j, other)
    case False{}: {==}

def record_reset(st: K.Stack, +cap: Nat, +order: K.Order, +k: Nat, +j: Nat, +other: {Nat.is_eq(j, k) == False{} : Bool}) -> {order_projections(K.record_step(cap, order, k, K.summarize(st), K.summarize(K.empty_stack())), j) == order_projections(order, j) : List<&2, Nat> & List<&2, Nat>}:
  match st:
    case K.Stack{+done, +undone}:
      reset_choice(Nat.is_gt(List.length(&2, K.Entry, done), 0n) || Nat.is_gt(List.length(&2, K.Entry, undone), 0n), order, k, j, other)

def found_reset(w: K.World, +cap: Nat, +k: Nat, +ui: List<&2, K.Slot>, +st: K.Stack, +j: Nat, +other: {Nat.is_eq(j, k) == False{} : Bool}) -> {projections(K.world_reset(Some{K.Screen{k, ui, st}}, cap, w), j) == projections(w, j) : List<&2, Nat> & List<&2, Nat>}:
  match w:
    case K.World{ss, +order, clock}: record_reset(st, cap, order, k, j, other)

def reset_search(ss: List<&2, K.Screen>, +k: Nat, +cap: Nat, +w: K.World, +j: Nat, +other: {Nat.is_eq(j, k) == False{} : Bool}) -> {projections(K.world_reset(K.screen_get(ss, k), cap, w), j) == projections(w, j) : List<&2, Nat> & List<&2, Nat>}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{+key, +ui, +st}, +rest}:
      L.bool_cases({projections(K.world_reset(K.screen_get(K.Screen{key, ui, st} <> rest, k), cap, w), j) == projections(w, j) : List<&2, Nat> & List<&2, Nat>}, Nat.is_eq(key, k),
        +yes =>
          %Equal.sym(Maybe<&2, K.Screen>, K.screen_get(K.Screen{key, ui, st} <> rest, k), Some{K.Screen{key, ui, st}}, L.pick_t(Maybe<&2, K.Screen>, Some{K.Screen{key, ui, st}}, K.screen_get(rest, k), Nat.is_eq(key, k), yes)) : {projections(K.world_reset(_, cap, w), j) == projections(w, j) : List<&2, Nat> & List<&2, Nat>}
          found_reset(w, cap, key, ui, st, j, L.subst(Nat, k, key, x => {Nat.is_eq(j, x) == False{} : Bool}, Equal.sym(Nat, key, k, N.eq_of_is_eq(key, k, yes)), other)),
        +no =>
          %Equal.sym(Maybe<&2, K.Screen>, K.screen_get(K.Screen{key, ui, st} <> rest, k), K.screen_get(rest, k), L.pick_f(Maybe<&2, K.Screen>, Some{K.Screen{key, ui, st}}, K.screen_get(rest, k), Nat.is_eq(key, k), no)) : {projections(K.world_reset(_, cap, w), j) == projections(w, j) : List<&2, Nat> & List<&2, Nat>}
          reset_search(rest, k, cap, w, j, other))
