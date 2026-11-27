import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./set-shape.bend as C
import ./order-projection.bend as P

def tail(xs: List<&2, K.Item>) -> List<&2, K.Item>:
  match xs:
    case Nil{}: Nil{}
    case Con{x, rest}: rest

def refl_item(x: K.Item) -> {K.item_eq(x, x) == True{} : Bool}:
  match x:
    case K.Item{+s, +i}: P.item_refl(s, i)

def lift(xs: List<&2, K.Item>, +ys: List<&2, K.Item>, +y: K.Item, +h: {Laws.is_sublist(xs, ys) == True{} : Bool}, +ht: {Laws.is_sublist(tail(xs), ys) == True{} : Bool}) -> {Laws.is_sublist(xs, y <> ys) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}:
      C.thunk(Bool, z => {z == True{} : Bool}, K.item_eq(x, y), Laws.is_sublist(rest, ys), Laws.is_sublist(x <> rest, ys), ht, h)

def drop_left(ys: List<&2, K.Item>, xs: List<&2, K.Item>, +h: {Laws.is_sublist(xs, ys) == True{} : Bool}) -> {Laws.is_sublist(tail(xs), ys) == True{} : Bool}:
  match ys xs:
    case Nil{} Nil{}: {==}
    case Nil{} Con{x, rest}: L.absurd_ft({Laws.is_sublist(rest, Nil{}) == True{} : Bool}, h)
    case Con{y, ys2} Nil{}: {==}
    case Con{+y, +ys2} Con{+x, +xs2}:
      +ht = L.bool_cases({Laws.is_sublist(xs2, ys2) == True{} : Bool}, K.item_eq(x, y),
        +yes => L.subst(Bool, Laws.is_sublist(x <> xs2, y <> ys2), Laws.is_sublist(xs2, ys2), z => {z == True{} : Bool}, L.pick_t(Bool, Laws.is_sublist(xs2, ys2), Laws.is_sublist(x <> xs2, ys2), K.item_eq(x, y), yes), h),
        +no => drop_left(ys2, x <> xs2, L.subst(Bool, Laws.is_sublist(x <> xs2, y <> ys2), Laws.is_sublist(x <> xs2, ys2), z => {z == True{} : Bool}, L.pick_f(Bool, Laws.is_sublist(xs2, ys2), Laws.is_sublist(x <> xs2, ys2), K.item_eq(x, y), no), h)))
      lift(xs2, ys2, y, ht, drop_left(ys2, xs2, ht))

def weaken(+xs: List<&2, K.Item>, +ys: List<&2, K.Item>, +y: K.Item, +h: {Laws.is_sublist(xs, ys) == True{} : Bool}) -> {Laws.is_sublist(xs, y <> ys) == True{} : Bool}:
  lift(xs, ys, y, h, drop_left(ys, xs, h))

def cons(+x: K.Item, +xs: List<&2, K.Item>, +ys: List<&2, K.Item>, +h: {Laws.is_sublist(xs, ys) == True{} : Bool}) -> {Laws.is_sublist(x <> xs, x <> ys) == True{} : Bool}:
  %Equal.sym(Bool, K.item_eq(x, x), True{}, refl_item(x)) : {Bool.pick(Unit -> Bool, _, v => Laws.is_sublist(xs, ys), v => Laws.is_sublist(x <> xs, ys))(Unit{}) == True{} : Bool}
  h

def refl(xs: List<&2, K.Item>) -> {Laws.is_sublist(xs, xs) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}: cons(x, rest, rest, refl(rest))

def dropped(xs: List<&2, K.Item>, +s: Nat) -> {Laws.is_sublist(K.drop_screen(xs, s), xs) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{K.Item{+t, +i}, +rest}:
      +tail = K.drop_screen(rest, s)
      +ht = dropped(rest, s)
      C.choose(List<&2, K.Item>, z => {Laws.is_sublist(z, K.Item{t, i} <> rest) == True{} : Bool}, Nat.is_eq(t, s), tail, K.Item{t, i} <> tail, weaken(tail, rest, K.Item{t, i}, ht), cons(K.Item{t, i}, tail, rest, ht))

def surviving(xs: List<&2, K.Item>, +rs: List<&2, K.Remaining>) -> {Laws.is_sublist(K.keep_surviving(xs, rs), xs) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}:
      +tail = K.keep_surviving(rest, rs)
      +ht = surviving(rest, rs)
      C.choose(List<&2, K.Item>, z => {Laws.is_sublist(z, x <> rest) == True{} : Bool}, K.survives(rs, x), x <> tail, tail, cons(x, tail, rest, ht), weaken(tail, rest, x, ht))

def bounded(xs: List<&2, K.Item>, +s: Nat, room: Nat) -> {Laws.is_sublist(K.bound_go(xs, s, room), xs) == True{} : Bool}:
  match xs room:
    case Nil{} 0n: {==}
    case Nil{} 1n+p: {==}
    case Con{K.Item{+t, +i}, +rest} 0n:
      +tail = K.bound_go(rest, s, 0n)
      +ht = bounded(rest, s, 0n)
      C.thunk(List<&2, K.Item>, z => {Laws.is_sublist(z, K.Item{t, i} <> rest) == True{} : Bool}, Nat.is_eq(t, s), tail, K.Item{t, i} <> tail, weaken(tail, rest, K.Item{t, i}, ht), cons(K.Item{t, i}, tail, rest, ht))
    case Con{K.Item{+t, +i}, +rest} 1n+(+p):
      C.thunk(List<&2, K.Item>, z => {Laws.is_sublist(z, K.Item{t, i} <> rest) == True{} : Bool}, Nat.is_eq(t, s), K.Item{t, i} <> K.bound_go(rest, s, p), K.Item{t, i} <> K.bound_go(rest, s, 1n+p), cons(K.Item{t, i}, K.bound_go(rest, s, p), rest, bounded(rest, s, p)), cons(K.Item{t, i}, K.bound_go(rest, s, 1n+p), rest, bounded(rest, s, 1n+p)))

def keeps(+before: List<&2, K.Item>, +after: List<&2, K.Item>, +h: {Laws.is_sublist(after, before) == True{} : Bool}) -> {Laws.keeps_time_order(before, after) == True{} : Bool}:
  L.or_true_l(Laws.is_sublist(after, before), Laws.fresh_on_top(after, before), h)

def same(+xs: List<&2, K.Item>) -> {Laws.keeps_time_order(xs, xs) == True{} : Bool}:
  keeps(xs, xs, refl(xs))

def fresh(+before: List<&2, K.Item>, +s: Nat, +i: Nat, +after: List<&2, K.Item>, +ha: {Laws.has_item(before, K.Item{s, i}) == False{} : Bool}, +ht: {Laws.is_sublist(after, before) == True{} : Bool}) -> {Laws.keeps_time_order(before, K.Item{s, i} <> after) == True{} : Bool}:
  L.or_true_r(Laws.is_sublist(K.Item{s, i} <> after, before), Laws.fresh_on_top(K.Item{s, i} <> after, before), L.and_i(Bool.not(Laws.has_item(before, K.Item{s, i})), Laws.is_sublist(after, before), L.not_false(Laws.has_item(before, K.Item{s, i}), ha), ht))

def fresh_bounded(+before: List<&2, K.Item>, +room: Nat, +s: Nat, +i: Nat, +ha: {Laws.has_item(before, K.Item{s, i}) == False{} : Bool}) -> {Laws.keeps_time_order(before, K.bounded(1n+room, s, K.Item{s, i} <> before)) == True{} : Bool}:
  %Equal.sym(List<&2, K.Item>, K.bounded(1n+room, s, K.Item{s, i} <> before), K.Item{s, i} <> K.bound_go(before, s, room), L.pick_t(List<&2, K.Item>, K.Item{s, i} <> K.bound_go(before, s, room), K.Item{s, i} <> K.bound_go(before, s, 1n+room), Nat.is_eq(s, s), N.is_eq_refl(s))) : {Laws.keeps_time_order(before, _) == True{} : Bool}
  fresh(before, s, i, K.bound_go(before, s, room), ha, bounded(before, s, room))

def Good(+before: K.Order, +after: K.Order) -> Data:
  {(Laws.keeps_time_order(K.done_items(before), K.done_items(after)), Laws.keeps_time_order(K.undone_items(before), K.undone_items(after))) == (True{}, True{}) : Bool & Bool}

def pack(+before: K.Order, +after: K.Order, +hd: {Laws.keeps_time_order(K.done_items(before), K.done_items(after)) == True{} : Bool}, +hu: {Laws.keeps_time_order(K.undone_items(before), K.undone_items(after)) == True{} : Bool}) -> Good(before, after):
  %Equal.sym(Bool, Laws.keeps_time_order(K.done_items(before), K.done_items(after)), True{}, hd) : {(_, Laws.keeps_time_order(K.undone_items(before), K.undone_items(after))) == (True{}, True{}) : Bool & Bool}
  %Equal.sym(Bool, Laws.keeps_time_order(K.undone_items(before), K.undone_items(after)), True{}, hu) : {(True{}, _) == (True{}, True{}) : Bool & Bool}
  {==}
