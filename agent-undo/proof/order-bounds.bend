import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N

def size(+items: List<&2, K.Item>, +k: Nat) -> Nat:
  List.length(&2, Nat, Laws.items_of(items, k))

def good(+order: K.Order, +cap: Nat, +k: Nat) -> Bool:
  Nat.is_le(size(K.done_items(order), k), cap)

def cons_self(+items: List<&2, K.Item>, +k: Nat, +i: Nat) -> {size(K.Item{k, i} <> items, k) == 1n+size(items, k) : Nat}:
  %Equal.sym(Bool, Nat.is_eq(k, k), True{}, N.is_eq_refl(k)) : {List.length(&2, Nat, Bool.pick(List<&2, Nat>, _, i <> Laws.items_of(items, k), Laws.items_of(items, k))) == 1n+size(items, k) : Nat}
  {==}

def cons_other(+items: List<&2, K.Item>, +s: Nat, +i: Nat, +k: Nat, +ne: {Nat.is_eq(s, k) == False{} : Bool}) -> {size(K.Item{s, i} <> items, k) == size(items, k) : Nat}:
  %Equal.sym(Bool, Nat.is_eq(s, k), False{}, ne) : {List.length(&2, Nat, Bool.pick(List<&2, Nat>, _, i <> Laws.items_of(items, k), Laws.items_of(items, k))) == size(items, k) : Nat}
  {==}

def le_refl(n: Nat) -> {Nat.is_le(n, n) == True{} : Bool}:
  match n:
    case 0n: {==}
    case 1n+p: le_refl(p)

def size_cons(c: Bool, +i: Nat, +xs: List<&2, Nat>) -> {Nat.is_le(List.length(&2, Nat, xs), List.length(&2, Nat, Bool.pick(List<&2, Nat>, c, i <> xs, xs))) == True{} : Bool}:
  match c:
    case True{}: N.le_succ(List.length(&2, Nat, xs))
    case False{}: le_refl(List.length(&2, Nat, xs))

def cons_bound(c: Bool, +i: Nat, +xs: List<&2, Nat>, +ys: List<&2, Nat>, +h: {Nat.is_le(List.length(&2, Nat, xs), List.length(&2, Nat, ys)) == True{} : Bool}) -> {Nat.is_le(List.length(&2, Nat, Bool.pick(List<&2, Nat>, c, i <> xs, xs)), List.length(&2, Nat, Bool.pick(List<&2, Nat>, c, i <> ys, ys))) == True{} : Bool}:
  match c:
    case True{}: h
    case False{}: h

def tail_bound(+s: Nat, +i: Nat, +tail: List<&2, K.Item>, +rest: List<&2, K.Item>, +k: Nat, +h: {Nat.is_le(size(tail, k), size(rest, k)) == True{} : Bool}) -> {Nat.is_le(size(tail, k), size(K.Item{s, i} <> rest, k)) == True{} : Bool}:
  N.le_trans(size(tail, k), size(rest, k), size(K.Item{s, i} <> rest, k), h, size_cons(Nat.is_eq(s, k), i, Laws.items_of(rest, k)))

def drop_bound(c: Bool, +s: Nat, +i: Nat, +tail: List<&2, K.Item>, +rest: List<&2, K.Item>, +k: Nat, +h: {Nat.is_le(size(tail, k), size(rest, k)) == True{} : Bool}) -> {Nat.is_le(size(Bool.pick(List<&2, K.Item>, c, tail, K.Item{s, i} <> tail), k), size(K.Item{s, i} <> rest, k)) == True{} : Bool}:
  match c:
    case True{}: tail_bound(s, i, tail, rest, k, h)
    case False{}: cons_bound(Nat.is_eq(s, k), i, Laws.items_of(tail, k), Laws.items_of(rest, k), h)

def keep_bound(c: Bool, +s: Nat, +i: Nat, +tail: List<&2, K.Item>, +rest: List<&2, K.Item>, +k: Nat, +h: {Nat.is_le(size(tail, k), size(rest, k)) == True{} : Bool}) -> {Nat.is_le(size(Bool.pick(List<&2, K.Item>, c, K.Item{s, i} <> tail, tail), k), size(K.Item{s, i} <> rest, k)) == True{} : Bool}:
  match c:
    case True{}: cons_bound(Nat.is_eq(s, k), i, Laws.items_of(tail, k), Laws.items_of(rest, k), h)
    case False{}: tail_bound(s, i, tail, rest, k, h)

def dropped(items: List<&2, K.Item>, +s: Nat, +k: Nat) -> {Nat.is_le(size(K.drop_screen(items, s), k), size(items, k)) == True{} : Bool}:
  match items:
    case Nil{}: {==}
    case Con{K.Item{+t, +i}, +rest}: drop_bound(Nat.is_eq(t, s), t, i, K.drop_screen(rest, s), rest, k, dropped(rest, s, k))

def removed(items: List<&2, K.Item>, +x: K.Item, +k: Nat) -> {Nat.is_le(size(K.remove_item(items, x), k), size(items, k)) == True{} : Bool}:
  match items:
    case Nil{}: {==}
    case Con{K.Item{+s, +i}, +rest}: drop_bound(K.item_eq(K.Item{s, i}, x), s, i, K.remove_item(rest, x), rest, k, removed(rest, x, k))

def surviving(items: List<&2, K.Item>, +rs: List<&2, K.Remaining>, +k: Nat) -> {Nat.is_le(size(K.keep_surviving(items, rs), k), size(items, k)) == True{} : Bool}:
  match items:
    case Nil{}: {==}
    case Con{K.Item{+s, +i}, +rest}: keep_bound(K.survives(rs, K.Item{s, i}), s, i, K.keep_surviving(rest, rs), rest, k, surviving(rest, rs, k))

def bounded_self(items: List<&2, K.Item>, +k: Nat, room: Nat) -> {Nat.is_le(size(K.bound_go(items, k, room), k), room) == True{} : Bool}:
  match items room:
    case Nil{} 0n: {==}
    case Nil{} 1n+p: {==}
    case Con{K.Item{+s, +i}, +rest} 0n:
      L.bool_cases({Nat.is_le(size(K.bound_go(K.Item{s, i} <> rest, k, 0n), k), 0n) == True{} : Bool}, Nat.is_eq(s, k),
        +yes =>
          %Equal.sym(List<&2, K.Item>, K.bound_go(K.Item{s, i} <> rest, k, 0n), K.bound_go(rest, k, 0n), L.pick_t(List<&2, K.Item>, K.bound_go(rest, k, 0n), K.Item{s, i} <> K.bound_go(rest, k, 0n), Nat.is_eq(s, k), yes)) : {Nat.is_le(size(_, k), 0n) == True{} : Bool}
          bounded_self(rest, k, 0n),
        +no =>
          %Equal.sym(List<&2, K.Item>, K.bound_go(K.Item{s, i} <> rest, k, 0n), K.Item{s, i} <> K.bound_go(rest, k, 0n), L.pick_f(List<&2, K.Item>, K.bound_go(rest, k, 0n), K.Item{s, i} <> K.bound_go(rest, k, 0n), Nat.is_eq(s, k), no)) : {Nat.is_le(size(_, k), 0n) == True{} : Bool}
          %Equal.sym(Nat, size(K.Item{s, i} <> K.bound_go(rest, k, 0n), k), size(K.bound_go(rest, k, 0n), k), cons_other(K.bound_go(rest, k, 0n), s, i, k, no)) : {Nat.is_le(_, 0n) == True{} : Bool}
          bounded_self(rest, k, 0n))
    case Con{K.Item{+s, +i}, +rest} 1n+(+p):
      L.bool_cases({Nat.is_le(size(K.bound_go(K.Item{s, i} <> rest, k, 1n+p), k), 1n+p) == True{} : Bool}, Nat.is_eq(s, k),
        +yes =>
          %Equal.sym(List<&2, K.Item>, K.bound_go(K.Item{s, i} <> rest, k, 1n+p), K.Item{s, i} <> K.bound_go(rest, k, p), L.pick_t(List<&2, K.Item>, K.Item{s, i} <> K.bound_go(rest, k, p), K.Item{s, i} <> K.bound_go(rest, k, 1n+p), Nat.is_eq(s, k), yes)) : {Nat.is_le(size(_, k), 1n+p) == True{} : Bool}
          %Equal.sym(Nat, s, k, N.eq_of_is_eq(s, k, yes)) : {Nat.is_le(size(K.Item{_, i} <> K.bound_go(rest, k, p), k), 1n+p) == True{} : Bool}
          %Equal.sym(Nat, size(K.Item{k, i} <> K.bound_go(rest, k, p), k), 1n+size(K.bound_go(rest, k, p), k), cons_self(K.bound_go(rest, k, p), k, i)) : {Nat.is_le(_, 1n+p) == True{} : Bool}
          bounded_self(rest, k, p),
        +no =>
          %Equal.sym(List<&2, K.Item>, K.bound_go(K.Item{s, i} <> rest, k, 1n+p), K.Item{s, i} <> K.bound_go(rest, k, 1n+p), L.pick_f(List<&2, K.Item>, K.Item{s, i} <> K.bound_go(rest, k, p), K.Item{s, i} <> K.bound_go(rest, k, 1n+p), Nat.is_eq(s, k), no)) : {Nat.is_le(size(_, k), 1n+p) == True{} : Bool}
          %Equal.sym(Nat, size(K.Item{s, i} <> K.bound_go(rest, k, 1n+p), k), size(K.bound_go(rest, k, 1n+p), k), cons_other(K.bound_go(rest, k, 1n+p), s, i, k, no)) : {Nat.is_le(_, 1n+p) == True{} : Bool}
          bounded_self(rest, k, 1n+p))

def bounded_other(items: List<&2, K.Item>, +s: Nat, room: Nat, +k: Nat, +ne: {Nat.is_eq(s, k) == False{} : Bool}) -> {Laws.items_of(K.bound_go(items, s, room), k) == Laws.items_of(items, k) : List<&2, Nat>}:
  match items room:
    case Nil{} 0n: {==}
    case Nil{} 1n+p: {==}
    case Con{K.Item{+t, +i}, +rest} 0n:
      L.bool_cases({Laws.items_of(K.bound_go(K.Item{t, i} <> rest, s, 0n), k) == Laws.items_of(K.Item{t, i} <> rest, k) : List<&2, Nat>}, Nat.is_eq(t, s),
        +yes =>
          +tk = L.subst(Nat, s, t, x => {Nat.is_eq(x, k) == False{} : Bool}, Equal.sym(Nat, t, s, N.eq_of_is_eq(t, s, yes)), ne)
          %Equal.sym(List<&2, K.Item>, K.bound_go(K.Item{t, i} <> rest, s, 0n), K.bound_go(rest, s, 0n), L.pick_t(List<&2, K.Item>, K.bound_go(rest, s, 0n), K.Item{t, i} <> K.bound_go(rest, s, 0n), Nat.is_eq(t, s), yes)) : {Laws.items_of(_, k) == Laws.items_of(K.Item{t, i} <> rest, k) : List<&2, Nat>}
          %Equal.sym(Bool, Nat.is_eq(t, k), False{}, tk) : {Laws.items_of(K.bound_go(rest, s, 0n), k) == Bool.pick(List<&2, Nat>, _, i <> Laws.items_of(rest, k), Laws.items_of(rest, k)) : List<&2, Nat>}
          bounded_other(rest, s, 0n, k, ne),
        +no =>
          %Equal.sym(List<&2, K.Item>, K.bound_go(K.Item{t, i} <> rest, s, 0n), K.Item{t, i} <> K.bound_go(rest, s, 0n), L.pick_f(List<&2, K.Item>, K.bound_go(rest, s, 0n), K.Item{t, i} <> K.bound_go(rest, s, 0n), Nat.is_eq(t, s), no)) : {Laws.items_of(_, k) == Laws.items_of(K.Item{t, i} <> rest, k) : List<&2, Nat>}
          Equal.cong(List<&2, Nat>, List<&2, Nat>, x => Bool.pick(List<&2, Nat>, Nat.is_eq(t, k), i <> x, x), Laws.items_of(K.bound_go(rest, s, 0n), k), Laws.items_of(rest, k), bounded_other(rest, s, 0n, k, ne)))
    case Con{K.Item{+t, +i}, +rest} 1n+(+p):
      L.bool_cases({Laws.items_of(K.bound_go(K.Item{t, i} <> rest, s, 1n+p), k) == Laws.items_of(K.Item{t, i} <> rest, k) : List<&2, Nat>}, Nat.is_eq(t, s),
        +yes =>
          %Equal.sym(List<&2, K.Item>, K.bound_go(K.Item{t, i} <> rest, s, 1n+p), K.Item{t, i} <> K.bound_go(rest, s, p), L.pick_t(List<&2, K.Item>, K.Item{t, i} <> K.bound_go(rest, s, p), K.Item{t, i} <> K.bound_go(rest, s, 1n+p), Nat.is_eq(t, s), yes)) : {Laws.items_of(_, k) == Laws.items_of(K.Item{t, i} <> rest, k) : List<&2, Nat>}
          Equal.cong(List<&2, Nat>, List<&2, Nat>, x => Bool.pick(List<&2, Nat>, Nat.is_eq(t, k), i <> x, x), Laws.items_of(K.bound_go(rest, s, p), k), Laws.items_of(rest, k), bounded_other(rest, s, p, k, ne)),
        +no =>
          %Equal.sym(List<&2, K.Item>, K.bound_go(K.Item{t, i} <> rest, s, 1n+p), K.Item{t, i} <> K.bound_go(rest, s, 1n+p), L.pick_f(List<&2, K.Item>, K.Item{t, i} <> K.bound_go(rest, s, p), K.Item{t, i} <> K.bound_go(rest, s, 1n+p), Nat.is_eq(t, s), no)) : {Laws.items_of(_, k) == Laws.items_of(K.Item{t, i} <> rest, k) : List<&2, Nat>}
          Equal.cong(List<&2, Nat>, List<&2, Nat>, x => Bool.pick(List<&2, Nat>, Nat.is_eq(t, k), i <> x, x), Laws.items_of(K.bound_go(rest, s, 1n+p), k), Laws.items_of(rest, k), bounded_other(rest, s, 1n+p, k, ne)))

def push_items(+items: List<&2, K.Item>, +cap: Nat, +s: Nat, +i: Nat, +k: Nat, +h: {Nat.is_le(size(items, k), cap) == True{} : Bool}) -> {Nat.is_le(size(K.bounded(cap, s, K.Item{s, i} <> items), k), cap) == True{} : Bool}:
  L.bool_cases({Nat.is_le(size(K.bounded(cap, s, K.Item{s, i} <> items), k), cap) == True{} : Bool}, Nat.is_eq(s, k),
    +yes =>
      %Equal.sym(Nat, s, k, N.eq_of_is_eq(s, k, yes)) : {Nat.is_le(size(K.bounded(cap, _, K.Item{s, i} <> items), k), cap) == True{} : Bool}
      bounded_self(K.Item{s, i} <> items, k, cap),
    +no =>
      %Equal.sym(List<&2, Nat>, Laws.items_of(K.bounded(cap, s, K.Item{s, i} <> items), k), Laws.items_of(K.Item{s, i} <> items, k), bounded_other(K.Item{s, i} <> items, s, cap, k, no)) : {Nat.is_le(List.length(&2, Nat, _), cap) == True{} : Bool}
      %Equal.sym(Nat, size(K.Item{s, i} <> items, k), size(items, k), cons_other(items, s, i, k, no)) : {Nat.is_le(_, cap) == True{} : Bool}
      h)

def choose(c: Bool, +a: K.Order, +b: K.Order, +cap: Nat, +k: Nat, +ha: {good(a, cap, k) == True{} : Bool}, +hb: {good(b, cap, k) == True{} : Bool}) -> {good(Bool.pick(Unit -> K.Order, c, u => a, u => b)(Unit{}), cap, k) == True{} : Bool}:
  match c:
    case True{}: ha
    case False{}: hb

def choose_items(c: Bool, +a: List<&2, K.Item>, +b: List<&2, K.Item>, +cap: Nat, +k: Nat, +ha: {Nat.is_le(size(a, k), cap) == True{} : Bool}, +hb: {Nat.is_le(size(b, k), cap) == True{} : Bool}) -> {Nat.is_le(size(Bool.pick(List<&2, K.Item>, c, a, b), k), cap) == True{} : Bool}:
  match c:
    case True{}: ha
    case False{}: hb

def reset(order: K.Order, +s: Nat, +cap: Nat, +k: Nat, +h: {good(order, cap, k) == True{} : Bool}) -> {good(K.reset_order(order, s), cap, k) == True{} : Bool}:
  match order:
    case K.Order{+done, undone}: N.le_trans(size(K.drop_screen(done, s), k), size(done, k), cap, dropped(done, s, k), h)

def pushed(last: Maybe<&2, Nat>, +cap: Nat, order: K.Order, +s: Nat, +k: Nat, +h: {good(order, cap, k) == True{} : Bool}) -> {good(K.record_push(last, cap, order, s), cap, k) == True{} : Bool}:
  match last order:
    case None{} order2: h
    case Some{+i} K.Order{+done, undone}: push_items(done, cap, s, i, k, h)

def recorded(before: K.Summary, after: K.Summary, +order: K.Order, +s: Nat, +cap: Nat, +k: Nat, +h: {good(order, cap, k) == True{} : Bool}) -> {good(K.record_step(cap, order, s, before, after), cap, k) == True{} : Bool}:
  match before after:
    case K.Summary{+bd, +bu, +bl} K.Summary{+ad, +au, +al}:
      +new = Maybe.is_some(&2, Nat, al) && Bool.not(K.maybe_nat_eq(al, bl)) && Nat.is_eq(au, 0n)
      +next = Bool.pick(Unit -> K.Order, new, u => K.record_push(al, cap, order, s), u => order)(Unit{})
      choose(Nat.is_eq(ad, 0n) && (Nat.is_gt(bd, 0n) || Nat.is_gt(bu, au)), K.reset_order(order, s), next, cap, k, reset(order, s, cap, k, h), choose(new, K.record_push(al, cap, order, s), order, cap, k, pushed(al, cap, order, s, k, h), h))

def found_on(found: Maybe<&2, K.Item>, +s: Nat) -> Bool:
  match found:
    case None{}: True{}
    case Some{K.Item{k, i}}: Nat.is_eq(k, s)

def find_step(c: Bool, +s: Nat, +i: Nat, +tail: Maybe<&2, K.Item>, +k: Nat, hs: {c == True{} : Bool} -> {Nat.is_eq(s, k) == True{} : Bool}, +ht: {found_on(tail, k) == True{} : Bool}) -> {found_on(Bool.pick(Unit -> Maybe<&2, K.Item>, c, u => Some{K.Item{s, i}}, u => tail)(Unit{}), k) == True{} : Bool}:
  match c:
    case True{}: hs({==})
    case False{}: ht

def find(items: List<&2, K.Item>, +s: Nat, +at: Maybe<&2, Nat>) -> {found_on(K.find_item(items, s, at), s) == True{} : Bool}:
  match items:
    case Nil{}: {==}
    case Con{K.Item{+k, +i}, +rest}:
      +c = Nat.is_eq(k, s) && (Maybe.is_none(&2, Nat, at) || K.maybe_nat_eq(Some{i}, at))
      find_step(c, k, i, K.find_item(rest, s, at), s, x => L.and_l(Nat.is_eq(k, s), Maybe.is_none(&2, Nat, at) || K.maybe_nat_eq(Some{i}, at), x), find(rest, s, at))

def moved_redo(found: Maybe<&2, K.Item>, +cap: Nat, order: K.Order, +s: Nat, +moved: Bool, +k: Nat, +hf: {found_on(found, s) == True{} : Bool}, +h: {good(order, cap, k) == True{} : Bool}) -> {good(K.move_redo(found, cap, order, s, moved), cap, k) == True{} : Bool}:
  match found order:
    case None{} order2: h
    case Some{K.Item{+t, +i}} K.Order{+done, +undone}:
      %Equal.sym(Nat, t, s, N.eq_of_is_eq(t, s, hf)) : {good(K.move_redo(Some{K.Item{_, i}}, cap, K.Order{done, undone}, s, moved), cap, k) == True{} : Bool}
      choose_items(moved, K.bounded(cap, s, K.Item{s, i} <> done), done, cap, k, push_items(done, cap, s, i, k, h), h)

def redone(before: K.Summary, after: K.Summary, +order: K.Order, +s: Nat, +cap: Nat, +k: Nat, +h: {good(order, cap, k) == True{} : Bool}) -> {good(K.after_redo(cap, order, s, before, after), cap, k) == True{} : Bool}:
  match before after:
    case K.Summary{bd, +bu, +bl} K.Summary{ad, +au, +al}:
      +moved = Bool.not(K.maybe_nat_eq(al, bl)) && Maybe.is_some(&2, Nat, al)
      +at = Bool.pick(Maybe<&2, Nat>, moved, al, None{})
      +found = K.find_item(K.undone_items(order), s, at)
      choose(Nat.is_ge(au, bu), order, K.move_redo(found, cap, order, s, moved), cap, k, h, moved_redo(found, cap, order, s, moved, k, find(K.undone_items(order), s, at), h))

def moved_undo(found: Maybe<&2, K.Item>, order: K.Order, +grew: Bool, +cap: Nat, +k: Nat, +h: {good(order, cap, k) == True{} : Bool}) -> {good(K.move_undo(found, order, grew), cap, k) == True{} : Bool}:
  match found order:
    case None{} order2: h
    case Some{+e} K.Order{+done, undone}: N.le_trans(size(K.remove_item(done, e), k), size(done, k), cap, removed(done, e, k), h)

def undone(before: K.Summary, after: K.Summary, +order: K.Order, +s: Nat, +cap: Nat, +k: Nat, +h: {good(order, cap, k) == True{} : Bool}) -> {good(K.after_undo(order, s, before, after), cap, k) == True{} : Bool}:
  match before after:
    case K.Summary{+bd, +bu, +bl} K.Summary{+ad, +au, al}:
      +found = K.find_item(K.done_items(order), s, bl)
      choose(Nat.is_ge(ad, bd) || Maybe.is_none(&2, Nat, bl), order, K.move_undo(found, order, Nat.is_gt(au, bu)), cap, k, h, moved_undo(found, order, Nat.is_gt(au, bu), cap, k, h))

def pressed(forward: Bool, +before: K.Summary, +after: K.Summary, +order: K.Order, +s: Nat, +cap: Nat, +k: Nat, +h: {good(order, cap, k) == True{} : Bool}) -> {good(K.after_press(cap, order, s, forward, before, after), cap, k) == True{} : Bool}:
  match forward:
    case True{}: redone(before, after, order, s, cap, k, h)
    case False{}: undone(before, after, order, s, cap, k, h)

def origin(order: K.Order, +rs: List<&2, K.Remaining>, +cap: Nat, +k: Nat, +h: {good(order, cap, k) == True{} : Bool}) -> {good(K.after_origin_undo(order, rs), cap, k) == True{} : Bool}:
  match order:
    case K.Order{+done, undone}: N.le_trans(size(K.keep_surviving(done, rs), k), size(done, k), cap, surviving(done, rs, k), h)

def act(found: Maybe<&2, K.Screen>, +cap: Nat, w: K.World, +o: K.Origin, +tag: Nat, +edits: List<&2, K.Slot>, +fx: List<&2, Nat>, +k: Nat, +h: {good(K.order_of(w), cap, k) == True{} : Bool}) -> {good(K.order_of(K.world_act(found, cap, w, o, tag, edits, fx)), cap, k) == True{} : Bool}:
  match found w:
    case None{} w2: h
    case Some{K.Screen{+s, +ui, +st}} K.World{screens, +order, +clock}:
      recorded(K.summarize(st), K.summarize(K.observe_step(cap, st, K.Step{clock, o, tag, ui, K.apply(edits, ui), fx})), order, s, cap, k, h)

def world_reset(found: Maybe<&2, K.Screen>, +cap: Nat, w: K.World, +k: Nat, +h: {good(K.order_of(w), cap, k) == True{} : Bool}) -> {good(K.order_of(K.world_reset(found, cap, w)), cap, k) == True{} : Bool}:
  match found w:
    case None{} w2: h
    case Some{K.Screen{+s, ui, +st}} K.World{screens, +order, clock}: recorded(K.summarize(st), K.summarize(K.empty_stack()), order, s, cap, k, h)

def press_on(found: Maybe<&2, K.Screen>, +cap: Nat, w: K.World, +forward: Bool, +k: Nat, +h: {good(K.order_of(w), cap, k) == True{} : Bool}) -> {good(K.order_of(K.world_press_on(found, cap, w, forward)), cap, k) == True{} : Bool}:
  match found w:
    case None{} w2: h
    case Some{K.Screen{+s, +ui, +st}} K.World{screens, +order, clock}:
      +result = Bool.pick(Unit -> K.Pressed, forward, u => K.redo(cap, st, ui), u => K.undo(st, ui))(Unit{})
      pressed(forward, K.summarize(st), K.summarize(K.screen_stack(K.pressed_screen(result, s, ui))), order, s, cap, k, h)

def press(target: Maybe<&2, Nat>, +cap: Nat, +w: K.World, +forward: Bool, +k: Nat, +h: {good(K.order_of(w), cap, k) == True{} : Bool}) -> {good(K.order_of(K.world_press(target, cap, w, forward)), cap, k) == True{} : Bool}:
  match target:
    case None{}: h
    case Some{+s}: press_on(K.screen_get(K.screens_of(w), s), cap, w, forward, k, h)

def swept(result: K.Swept, +order: K.Order, +clock: Nat, +cap: Nat, +k: Nat, +h: {good(order, cap, k) == True{} : Bool}) -> {good(K.order_of(K.swept_world(result, order, clock)), cap, k) == True{} : Bool}:
  match result:
    case K.Swept{screens, +rs}: origin(order, rs, cap, k, h)

def undo_by(w: K.World, +o: K.Origin, +sets: List<&2, Nat>, +cap: Nat, +k: Nat, +h: {good(K.order_of(w), cap, k) == True{} : Bool}) -> {good(K.order_of(K.world_undo_by(w, o, sets)), cap, k) == True{} : Bool}:
  match w:
    case K.World{+screens, +order, +clock}: swept(K.sweep(screens, o, sets), order, clock, cap, k, h)

def step(ev: K.WOp, +cap: Nat, +w: K.World, +k: Nat, +h: {good(K.order_of(w), cap, k) == True{} : Bool}) -> {good(K.order_of(K.step_world(ev, cap, w)), cap, k) == True{} : Bool}:
  match ev:
    case K.WAct{+s, +o, +tag, +edits, +fx}: act(K.screen_get(K.screens_of(w), s), cap, w, o, tag, edits, fx, k, h)
    case K.WReset{+s}: world_reset(K.screen_get(K.screens_of(w), s), cap, w, k, h)
    case K.WUndo{}: press(K.next_screen(K.order_of(w), False{}), cap, w, False{}, k, h)
    case K.WRedo{}: press(K.next_screen(K.order_of(w), True{}), cap, w, True{}, k, h)
    case K.WUndoBy{+o, +sets}: undo_by(w, o, sets, cap, k, h)

def play(events: List<&2, K.WOp>, +cap: Nat, +w: K.World, +k: Nat, +h: {good(K.order_of(w), cap, k) == True{} : Bool}) -> {good(K.order_of(K.play_world(events, cap, w)), cap, k) == True{} : Bool}:
  match events:
    case Nil{}: h
    case Con{+ev, +rest}: play(rest, cap, K.step_world(ev, cap, w), k, step(ev, cap, w, k, h))

def zero_bound(cap: Nat) -> {Nat.is_le(0n, cap) == True{} : Bool}:
  N.le_zero(cap)
