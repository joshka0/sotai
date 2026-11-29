import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./set-shape.bend as C

type Views is Data:
  Views{done: List<&2, Nat>, undone: List<&2, Nat>}

def done(p: Views) -> List<&2, Nat>:
  match p:
    case Views{d, u}: d

def undone(p: Views) -> List<&2, Nat>:
  match p:
    case Views{d, u}: u

def stack(st: K.Stack) -> Views:
  match st:
    case K.Stack{d, u}: Views{Laws.entry_indexes(d), Laws.entry_indexes(u)}

def found(s: Maybe<&2, K.Screen>) -> Views:
  match s:
    case None{}: Views{Nil{}, Nil{}}
    case Some{K.Screen{k, ui, st}}: stack(st)

def queried(+ss: List<&2, K.Screen>, +k: Nat) -> Views:
  found(K.screen_get(ss, k))

def order(+o: K.Order, +k: Nat) -> Views:
  Views{Laws.items_of(K.done_items(o), k), Laws.items_of(K.undone_items(o), k)}

def Aligned(+w: K.World, +k: Nat) -> Data:
  {order(K.order_of(w), k) == queried(K.screens_of(w), k) : Views}

def key_is(s: Maybe<&2, K.Screen>, +k: Nat) -> Bool:
  match s:
    case None{}: True{}
    case Some{K.Screen{s, ui, st}}: Nat.is_eq(s, k)

def get_key(ss: List<&2, K.Screen>, +k: Nat) -> {key_is(K.screen_get(ss, k), k) == True{} : Bool}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{+s, +ui, +st}, +rest}:
      L.bool_cases({key_is(K.screen_get(K.Screen{s, ui, st} <> rest, k), k) == True{} : Bool}, Nat.is_eq(s, k),
        +yes =>
          %Equal.sym(Maybe<&2, K.Screen>, K.screen_get(K.Screen{s, ui, st} <> rest, k), Some{K.Screen{s, ui, st}}, L.pick_t(Maybe<&2, K.Screen>, Some{K.Screen{s, ui, st}}, K.screen_get(rest, k), Nat.is_eq(s, k), yes)) : {key_is(_, k) == True{} : Bool}
          yes,
        +no =>
          %Equal.sym(Maybe<&2, K.Screen>, K.screen_get(K.Screen{s, ui, st} <> rest, k), K.screen_get(rest, k), L.pick_f(Maybe<&2, K.Screen>, Some{K.Screen{s, ui, st}}, K.screen_get(rest, k), Nat.is_eq(s, k), no)) : {key_is(_, k) == True{} : Bool}
          get_key(rest, k))

def put_self(ss: List<&2, K.Screen>, +s: Nat, +ui: List<&2, K.Slot>, +st: K.Stack, +h: {Maybe.is_some(&2, K.Screen, K.screen_get(ss, s)) == True{} : Bool}) -> {K.screen_get(K.screen_put(ss, K.Screen{s, ui, st}), s) == Some{K.Screen{s, ui, st}} : Maybe<&2, K.Screen>}:
  match ss:
    case Nil{}: L.absurd_ft({None{} == Some{K.Screen{s, ui, st}} : Maybe<&2, K.Screen>}, h)
    case Con{K.Screen{+t, +old, +stk}, +rest}:
      L.bool_cases({K.screen_get(K.screen_put(K.Screen{t, old, stk} <> rest, K.Screen{s, ui, st}), s) == Some{K.Screen{s, ui, st}} : Maybe<&2, K.Screen>}, Nat.is_eq(t, s),
        +yes =>
          %Equal.sym(List<&2, K.Screen>, K.screen_put(K.Screen{t, old, stk} <> rest, K.Screen{s, ui, st}), K.Screen{s, ui, st} <> rest, L.pick_t(List<&2, K.Screen>, K.Screen{s, ui, st} <> rest, K.Screen{t, old, stk} <> K.screen_put(rest, K.Screen{s, ui, st}), Nat.is_eq(t, s), yes)) : {K.screen_get(_, s) == Some{K.Screen{s, ui, st}} : Maybe<&2, K.Screen>}
          L.pick_t(Maybe<&2, K.Screen>, Some{K.Screen{s, ui, st}}, K.screen_get(rest, s), Nat.is_eq(s, s), N.is_eq_refl(s)),
        +no =>
          +tail = L.subst(Maybe<&2, K.Screen>, K.screen_get(K.Screen{t, old, stk} <> rest, s), K.screen_get(rest, s), z => {Maybe.is_some(&2, K.Screen, z) == True{} : Bool}, L.pick_f(Maybe<&2, K.Screen>, Some{K.Screen{t, old, stk}}, K.screen_get(rest, s), Nat.is_eq(t, s), no), h)
          %Equal.sym(List<&2, K.Screen>, K.screen_put(K.Screen{t, old, stk} <> rest, K.Screen{s, ui, st}), K.Screen{t, old, stk} <> K.screen_put(rest, K.Screen{s, ui, st}), L.pick_f(List<&2, K.Screen>, K.Screen{s, ui, st} <> rest, K.Screen{t, old, stk} <> K.screen_put(rest, K.Screen{s, ui, st}), Nat.is_eq(t, s), no)) : {K.screen_get(_, s) == Some{K.Screen{s, ui, st}} : Maybe<&2, K.Screen>}
          %Equal.sym(Maybe<&2, K.Screen>, K.screen_get(K.Screen{t, old, stk} <> K.screen_put(rest, K.Screen{s, ui, st}), s), K.screen_get(K.screen_put(rest, K.Screen{s, ui, st}), s), L.pick_f(Maybe<&2, K.Screen>, Some{K.Screen{t, old, stk}}, K.screen_get(K.screen_put(rest, K.Screen{s, ui, st}), s), Nat.is_eq(t, s), no)) : {_ == Some{K.Screen{s, ui, st}} : Maybe<&2, K.Screen>}
          put_self(rest, s, ui, st, tail))

def put_other(ss: List<&2, K.Screen>, +s: Nat, +ui: List<&2, K.Slot>, +st: K.Stack, +k: Nat, +ne: {Nat.is_eq(s, k) == False{} : Bool}) -> {K.screen_get(K.screen_put(ss, K.Screen{s, ui, st}), k) == K.screen_get(ss, k) : Maybe<&2, K.Screen>}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{+t, +old, +stk}, +rest}:
      L.bool_cases({K.screen_get(K.screen_put(K.Screen{t, old, stk} <> rest, K.Screen{s, ui, st}), k) == K.screen_get(K.Screen{t, old, stk} <> rest, k) : Maybe<&2, K.Screen>}, Nat.is_eq(t, s),
        +yes =>
          +tk = L.subst(Nat, s, t, z => {Nat.is_eq(z, k) == False{} : Bool}, Equal.sym(Nat, t, s, N.eq_of_is_eq(t, s, yes)), ne)
          %Equal.sym(List<&2, K.Screen>, K.screen_put(K.Screen{t, old, stk} <> rest, K.Screen{s, ui, st}), K.Screen{s, ui, st} <> rest, L.pick_t(List<&2, K.Screen>, K.Screen{s, ui, st} <> rest, K.Screen{t, old, stk} <> K.screen_put(rest, K.Screen{s, ui, st}), Nat.is_eq(t, s), yes)) : {K.screen_get(_, k) == K.screen_get(K.Screen{t, old, stk} <> rest, k) : Maybe<&2, K.Screen>}
          %Equal.sym(Bool, Nat.is_eq(s, k), False{}, ne) : {Bool.pick(Unit -> Maybe<&2, K.Screen>, _, v => Some{K.Screen{s, ui, st}}, v => K.screen_get(rest, k))(Unit{}) == K.screen_get(K.Screen{t, old, stk} <> rest, k) : Maybe<&2, K.Screen>}
          Equal.sym(Maybe<&2, K.Screen>, K.screen_get(K.Screen{t, old, stk} <> rest, k), K.screen_get(rest, k), L.pick_f(Maybe<&2, K.Screen>, Some{K.Screen{t, old, stk}}, K.screen_get(rest, k), Nat.is_eq(t, k), tk)),
        +no =>
          %Equal.sym(List<&2, K.Screen>, K.screen_put(K.Screen{t, old, stk} <> rest, K.Screen{s, ui, st}), K.Screen{t, old, stk} <> K.screen_put(rest, K.Screen{s, ui, st}), L.pick_f(List<&2, K.Screen>, K.Screen{s, ui, st} <> rest, K.Screen{t, old, stk} <> K.screen_put(rest, K.Screen{s, ui, st}), Nat.is_eq(t, s), no)) : {K.screen_get(_, k) == K.screen_get(K.Screen{t, old, stk} <> rest, k) : Maybe<&2, K.Screen>}
          Equal.cong(Maybe<&2, K.Screen>, Maybe<&2, K.Screen>, z => Bool.pick(Unit -> Maybe<&2, K.Screen>, Nat.is_eq(t, k), v => Some{K.Screen{t, old, stk}}, v => z)(Unit{}), K.screen_get(K.screen_put(rest, K.Screen{s, ui, st}), k), K.screen_get(rest, k), put_other(rest, s, ui, st, k, ne)))

def clear_pair(p: Views, +keep: Bool) -> Views:
  match p:
    case Views{d, +u}: Views{d, Bool.pick(List<&2, Nat>, keep, u, Nil{})}

def clear_found(s: Maybe<&2, K.Screen>, +keep: Bool) -> Maybe<&2, K.Screen>:
  match s:
    case None{}: None{}
    case Some{K.Screen{k, ui, K.Stack{d, +u}}}: Some{K.Screen{k, ui, K.Stack{d, Bool.pick(List<&2, K.Entry>, keep, u, Nil{})}}}

def found_clear(s: Maybe<&2, K.Screen>, keep: Bool) -> {found(clear_found(s, keep)) == clear_pair(found(s), keep) : Views}:
  match s keep:
    case None{} True{}: {==}
    case None{} False{}: {==}
    case Some{K.Screen{k, ui, K.Stack{d, u}}} True{}: {==}
    case Some{K.Screen{k, ui, K.Stack{d, u}}} False{}: {==}

def get_clear(ss: List<&2, K.Screen>, +keep: Maybe<&2, Nat>, +k: Nat) -> {K.screen_get(K.clear_except(ss, keep), k) == clear_found(K.screen_get(ss, k), K.maybe_nat_eq(Some{k}, keep)) : Maybe<&2, K.Screen>}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{+t, +ui, K.Stack{+d, +u}}, +rest}:
      L.bool_cases({K.screen_get(K.clear_except(K.Screen{t, ui, K.Stack{d, u}} <> rest, keep), k) == clear_found(K.screen_get(K.Screen{t, ui, K.Stack{d, u}} <> rest, k), K.maybe_nat_eq(Some{k}, keep)) : Maybe<&2, K.Screen>}, Nat.is_eq(t, k),
        +yes =>
          %Equal.sym(Nat, t, k, N.eq_of_is_eq(t, k, yes)) : {K.screen_get(K.clear_except(K.Screen{_, ui, K.Stack{d, u}} <> rest, keep), k) == clear_found(K.screen_get(K.Screen{_, ui, K.Stack{d, u}} <> rest, k), K.maybe_nat_eq(Some{k}, keep)) : Maybe<&2, K.Screen>}
          %Equal.sym(Bool, Nat.is_eq(k, k), True{}, N.is_eq_refl(k)) : {Bool.pick(Unit -> Maybe<&2, K.Screen>, _, v => Some{K.Screen{k, ui, K.Stack{d, Bool.pick(List<&2, K.Entry>, K.maybe_nat_eq(Some{k}, keep), u, Nil{})}}}, v => K.screen_get(K.clear_except(rest, keep), k))(Unit{}) == clear_found(Bool.pick(Unit -> Maybe<&2, K.Screen>, _, v => Some{K.Screen{k, ui, K.Stack{d, u}}}, v => K.screen_get(rest, k))(Unit{}), K.maybe_nat_eq(Some{k}, keep)) : Maybe<&2, K.Screen>}
          {==},
        +no =>
          %Equal.sym(Bool, Nat.is_eq(t, k), False{}, no) : {Bool.pick(Unit -> Maybe<&2, K.Screen>, _, v => Some{K.Screen{t, ui, K.Stack{d, Bool.pick(List<&2, K.Entry>, K.maybe_nat_eq(Some{t}, keep), u, Nil{})}}}, v => K.screen_get(K.clear_except(rest, keep), k))(Unit{}) == clear_found(Bool.pick(Unit -> Maybe<&2, K.Screen>, _, v => Some{K.Screen{t, ui, K.Stack{d, u}}}, v => K.screen_get(rest, k))(Unit{}), K.maybe_nat_eq(Some{k}, keep)) : Maybe<&2, K.Screen>}
          get_clear(rest, keep, k))

def query_clear(+ss: List<&2, K.Screen>, +keep: Maybe<&2, Nat>, +k: Nat) -> {queried(K.clear_except(ss, keep), k) == clear_pair(queried(ss, k), K.maybe_nat_eq(Some{k}, keep)) : Views}:
  Equal.trans(Views, queried(K.clear_except(ss, keep), k), found(clear_found(K.screen_get(ss, k), K.maybe_nat_eq(Some{k}, keep))), clear_pair(queried(ss, k), K.maybe_nat_eq(Some{k}, keep)), Equal.cong(Maybe<&2, K.Screen>, Views, z => found(z), K.screen_get(K.clear_except(ss, keep), k), clear_found(K.screen_get(ss, k), K.maybe_nat_eq(Some{k}, keep)), get_clear(ss, keep, k)), found_clear(K.screen_get(ss, k), K.maybe_nat_eq(Some{k}, keep)))

def replaced(+old: Views, +s: Nat, +k: Nat, +st: K.Stack) -> Views:
  Bool.pick(Views, Nat.is_eq(s, k), stack(st), old)

def put_query(+ss: List<&2, K.Screen>, +s: Nat, +ui: List<&2, K.Slot>, +st: K.Stack, +k: Nat, +h: {Maybe.is_some(&2, K.Screen, K.screen_get(ss, s)) == True{} : Bool}) -> {queried(K.screen_put(ss, K.Screen{s, ui, st}), k) == replaced(queried(ss, k), s, k, st) : Views}:
  L.bool_cases({queried(K.screen_put(ss, K.Screen{s, ui, st}), k) == replaced(queried(ss, k), s, k, st) : Views}, Nat.is_eq(s, k),
    +yes =>
      %Equal.sym(Nat, k, s, Equal.sym(Nat, s, k, N.eq_of_is_eq(s, k, yes))) : {queried(K.screen_put(ss, K.Screen{s, ui, st}), _) == replaced(queried(ss, _), s, _, st) : Views}
      %Equal.sym(Bool, Nat.is_eq(s, s), True{}, N.is_eq_refl(s)) : {queried(K.screen_put(ss, K.Screen{s, ui, st}), s) == Bool.pick(Views, _, stack(st), queried(ss, s)) : Views}
      Equal.cong(Maybe<&2, K.Screen>, Views, z => found(z), K.screen_get(K.screen_put(ss, K.Screen{s, ui, st}), s), Some{K.Screen{s, ui, st}}, put_self(ss, s, ui, st, h)),
    +no =>
      %Equal.sym(Bool, Nat.is_eq(s, k), False{}, no) : {queried(K.screen_put(ss, K.Screen{s, ui, st}), k) == Bool.pick(Views, _, stack(st), queried(ss, k)) : Views}
      Equal.cong(Maybe<&2, K.Screen>, Views, z => found(z), K.screen_get(K.screen_put(ss, K.Screen{s, ui, st}), k), K.screen_get(ss, k), put_other(ss, s, ui, st, k, no)))

def settled(+p: Views, +keep: Maybe<&2, Nat>, +o: K.Order, +k: Nat) -> Views:
  Bool.pick(Views, List.is_empty(&2, K.Item, K.undone_items(o)), clear_pair(p, K.maybe_nat_eq(Some{k}, keep)), p)

def settle_query(+ss: List<&2, K.Screen>, +keep: Maybe<&2, Nat>, +o: K.Order, +k: Nat) -> {queried(K.settle(ss, keep, o), k) == settled(queried(ss, k), keep, o, k) : Views}:
  L.bool_cases({queried(K.settle(ss, keep, o), k) == settled(queried(ss, k), keep, o, k) : Views}, List.is_empty(&2, K.Item, K.undone_items(o)),
    +yes =>
      %Equal.sym(List<&2, K.Screen>, K.settle(ss, keep, o), K.clear_except(ss, keep), L.bpick_t(List<&2, K.Screen>, K.clear_except(ss, keep), ss, List.is_empty(&2, K.Item, K.undone_items(o)), yes)) : {queried(_, k) == settled(queried(ss, k), keep, o, k) : Views}
      %Equal.sym(Bool, List.is_empty(&2, K.Item, K.undone_items(o)), True{}, yes) : {queried(K.clear_except(ss, keep), k) == Bool.pick(Views, _, clear_pair(queried(ss, k), K.maybe_nat_eq(Some{k}, keep)), queried(ss, k)) : Views}
      query_clear(ss, keep, k),
    +no =>
      %Equal.sym(List<&2, K.Screen>, K.settle(ss, keep, o), ss, L.bpick_f(List<&2, K.Screen>, K.clear_except(ss, keep), ss, List.is_empty(&2, K.Item, K.undone_items(o)), no)) : {queried(_, k) == settled(queried(ss, k), keep, o, k) : Views}
      %Equal.sym(Bool, List.is_empty(&2, K.Item, K.undone_items(o)), False{}, no) : {queried(ss, k) == Bool.pick(Views, _, clear_pair(queried(ss, k), K.maybe_nat_eq(Some{k}, keep)), queried(ss, k)) : Views}
      {==})

def expected(+old: Views, +s: Nat, +k: Nat, +st: K.Stack, +o: K.Order) -> Views:
  settled(replaced(old, s, k, st), Some{s}, o, k)

def host(+ss: List<&2, K.Screen>, +s: Nat, +ui: List<&2, K.Slot>, +st: K.Stack, +o: K.Order, +c: Nat, +k: Nat, +h: {Maybe.is_some(&2, K.Screen, K.screen_get(ss, s)) == True{} : Bool}, +ha: {order(o, k) == expected(queried(ss, k), s, k, st, o) : Views}) -> Aligned(K.World{K.settle(K.screen_put(ss, K.Screen{s, ui, st}), Some{s}, o), o, c}, k):
  Equal.trans(Views, order(o, k), expected(queried(ss, k), s, k, st, o), queried(K.settle(K.screen_put(ss, K.Screen{s, ui, st}), Some{s}, o), k), ha,
    Equal.sym(Views, queried(K.settle(K.screen_put(ss, K.Screen{s, ui, st}), Some{s}, o), k), expected(queried(ss, k), s, k, st, o),
      Equal.trans(Views, queried(K.settle(K.screen_put(ss, K.Screen{s, ui, st}), Some{s}, o), k), settled(queried(K.screen_put(ss, K.Screen{s, ui, st}), k), Some{s}, o, k), expected(queried(ss, k), s, k, st, o), settle_query(K.screen_put(ss, K.Screen{s, ui, st}), Some{s}, o, k), Equal.cong(Views, Views, z => settled(z, Some{s}, o, k), queried(K.screen_put(ss, K.Screen{s, ui, st}), k), replaced(queried(ss, k), s, k, st), put_query(ss, s, ui, st, k, h)))))

def eq_views(+a: Views, +b: Views, +hd: {done(a) == done(b) : List<&2, Nat>}, +hu: {undone(a) == undone(b) : List<&2, Nat>}) -> {a == b : Views}:
  match a b:
    case Views{+ad, +au} Views{+bd, +bu}:
      %Equal.sym(List<&2, Nat>, ad, bd, hd) : {Views{_, au} == Views{bd, bu} : Views}
      %Equal.sym(List<&2, Nat>, au, bu, hu) : {Views{bd, _} == Views{bd, bu} : Views}
      {==}

def done_eq(+a: Views, +b: Views, +h: {a == b : Views}) -> {done(a) == done(b) : List<&2, Nat>}:
  Equal.cong(Views, List<&2, Nat>, z => done(z), a, b, h)

def undone_eq(+a: Views, +b: Views, +h: {a == b : Views}) -> {undone(a) == undone(b) : List<&2, Nat>}:
  Equal.cong(Views, List<&2, Nat>, z => undone(z), a, b, h)

def clear_same(p: Views) -> {clear_pair(p, True{}) == p : Views}:
  match p:
    case Views{d, u}: {==}

def expected_self(+old: Views, +s: Nat, +st: K.Stack, +o: K.Order) -> {expected(old, s, s, st, o) == stack(st) : Views}:
  %Equal.sym(Bool, Nat.is_eq(s, s), True{}, N.is_eq_refl(s)) : {Bool.pick(Views, List.is_empty(&2, K.Item, K.undone_items(o)), clear_pair(Bool.pick(Views, _, stack(st), old), _), Bool.pick(Views, _, stack(st), old)) == stack(st) : Views}
  %Equal.sym(Views, clear_pair(stack(st), True{}), stack(st), clear_same(stack(st))) : {Bool.pick(Views, List.is_empty(&2, K.Item, K.undone_items(o)), _, stack(st)) == stack(st) : Views}
  C.choose(Views, z => {z == stack(st) : Views}, List.is_empty(&2, K.Item, K.undone_items(o)), stack(st), stack(st), {==}, {==})

def expected_other(+old: Views, +s: Nat, +k: Nat, +st: K.Stack, +o: K.Order, +ne: {Nat.is_eq(s, k) == False{} : Bool}) -> {expected(old, s, k, st, o) == settled(old, None{}, o, k) : Views}:
  +ks = Equal.trans(Bool, Nat.is_eq(k, s), Nat.is_eq(s, k), False{}, N.is_eq_sym(k, s), ne)
  %Equal.sym(Bool, Nat.is_eq(s, k), False{}, ne) : {Bool.pick(Views, List.is_empty(&2, K.Item, K.undone_items(o)), clear_pair(Bool.pick(Views, _, stack(st), old), Nat.is_eq(k, s)), Bool.pick(Views, _, stack(st), old)) == settled(old, None{}, o, k) : Views}
  %Equal.sym(Bool, Nat.is_eq(k, s), False{}, ks) : {Bool.pick(Views, List.is_empty(&2, K.Item, K.undone_items(o)), clear_pair(old, _), old) == settled(old, None{}, o, k) : Views}
  {==}

def settled_order(o: K.Order, +keep: Maybe<&2, Nat>, +k: Nat) -> {settled(order(o, k), keep, o, k) == order(o, k) : Views}:
  match o:
    case K.Order{+d, Nil{}}:
      C.choose(List<&2, Nat>, z => {Views{Laws.items_of(d, k), z} == Views{Laws.items_of(d, k), Nil{}} : Views}, K.maybe_nat_eq(Some{k}, keep), Nil{}, Nil{}, {==}, {==})
    case K.Order{+d, Con{+u, +rest}}: {==}

def idle(+o: K.Order, +s: Nat, +k: Nat, +st: K.Stack, +hs: {order(o, s) == stack(st) : Views}) -> {order(o, k) == expected(order(o, k), s, k, st, o) : Views}:
  L.bool_cases({order(o, k) == expected(order(o, k), s, k, st, o) : Views}, Nat.is_eq(s, k),
    +yes =>
      %Equal.sym(Nat, k, s, Equal.sym(Nat, s, k, N.eq_of_is_eq(s, k, yes))) : {order(o, _) == expected(order(o, _), s, _, st, o) : Views}
      Equal.trans(Views, order(o, s), stack(st), expected(order(o, s), s, s, st, o), hs, Equal.sym(Views, expected(order(o, s), s, s, st, o), stack(st), expected_self(order(o, s), s, st, o))),
    +no =>
      Equal.trans(Views, order(o, k), settled(order(o, k), None{}, o, k), expected(order(o, k), s, k, st, o), Equal.sym(Views, settled(order(o, k), None{}, o, k), order(o, k), settled_order(o, None{}, k)), Equal.sym(Views, expected(order(o, k), s, k, st, o), settled(order(o, k), None{}, o, k), expected_other(order(o, k), s, k, st, o, no))))

def settled_preserved(+old: K.Order, +next: K.Order, +k: Nat, +hp: {order(next, k) == order(old, k) : Views}) -> {order(next, k) == settled(order(old, k), None{}, next, k) : Views}:
  Equal.trans(Views, order(next, k), settled(order(next, k), None{}, next, k), settled(order(old, k), None{}, next, k), Equal.sym(Views, settled(order(next, k), None{}, next, k), order(next, k), settled_order(next, None{}, k)), Equal.cong(Views, Views, z => settled(z, None{}, next, k), order(next, k), order(old, k), hp))

def finish(+old: K.Order, +next: K.Order, +s: Nat, +k: Nat, +st: K.Stack, +ht: {order(next, s) == stack(st) : Views}, ho: {Nat.is_eq(s, k) == False{} : Bool} -> {order(next, k) == settled(order(old, k), None{}, next, k) : Views}) -> {order(next, k) == expected(order(old, k), s, k, st, next) : Views}:
  L.bool_cases({order(next, k) == expected(order(old, k), s, k, st, next) : Views}, Nat.is_eq(s, k),
    +yes =>
      %Equal.sym(Nat, k, s, Equal.sym(Nat, s, k, N.eq_of_is_eq(s, k, yes))) : {order(next, _) == expected(order(old, _), s, _, st, next) : Views}
      Equal.trans(Views, order(next, s), stack(st), expected(order(old, s), s, s, st, next), ht, Equal.sym(Views, expected(order(old, s), s, s, st, next), stack(st), expected_self(order(old, s), s, st, next))),
    +no => Equal.trans(Views, order(next, k), settled(order(old, k), None{}, next, k), expected(order(old, k), s, k, st, next), ho(no), Equal.sym(Views, expected(order(old, k), s, k, st, next), settled(order(old, k), None{}, next, k), expected_other(order(old, k), s, k, st, next, no))))

def host_local(+ss: List<&2, K.Screen>, +old: K.Order, +s: Nat, +ui: List<&2, K.Slot>, +st: K.Stack, +next: K.Order, +c: Nat, +k: Nat, +hg: {Maybe.is_some(&2, K.Screen, K.screen_get(ss, s)) == True{} : Bool}, +hq: {order(old, k) == queried(ss, k) : Views}, +hl: {order(next, k) == expected(order(old, k), s, k, st, next) : Views}) -> Aligned(K.World{K.settle(K.screen_put(ss, K.Screen{s, ui, st}), Some{s}, next), next, c}, k):
  host(ss, s, ui, st, next, c, k, hg, Equal.trans(Views, order(next, k), expected(order(old, k), s, k, st, next), expected(queried(ss, k), s, k, st, next), hl, Equal.cong(Views, Views, z => expected(z, s, k, st, next), order(old, k), queried(ss, k), hq)))

def pressed_stack(p: K.Pressed, +s: Nat, +ui: List<&2, K.Slot>) -> {K.screen_stack(K.pressed_screen(p, s, ui)) == Laws.stack_of(p) : K.Stack}:
  match p:
    case K.Pressed{st, out}: {==}

def host_pressed(p: K.Pressed, +ss: List<&2, K.Screen>, +old: K.Order, +s: Nat, +ui: List<&2, K.Slot>, +next: K.Order, +c: Nat, +k: Nat, +hg: {Maybe.is_some(&2, K.Screen, K.screen_get(ss, s)) == True{} : Bool}, +hq: {order(old, k) == queried(ss, k) : Views}, +hl: {order(next, k) == expected(order(old, k), s, k, Laws.stack_of(p), next) : Views}) -> Aligned(K.World{K.settle(K.screen_put(ss, K.pressed_screen(p, s, ui)), Some{s}, next), next, c}, k):
  match p:
    case K.Pressed{+st, +out}: host_local(ss, old, s, K.apply_outcome(out, ui), st, next, c, k, hg, hq, hl)

def clear_done(p: Views, +keep: Bool) -> {done(clear_pair(p, keep)) == done(p) : List<&2, Nat>}:
  match p:
    case Views{d, u}: {==}

def clear_undone(p: Views) -> {undone(clear_pair(p, False{})) == Nil{} : List<&2, Nat>}:
  match p:
    case Views{d, u}: {==}
