import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./set-shape.bend as C
import ./world-projection.bend as V
import ./order-projection.bend as P
import ./indexes.bend as I
import ./origin.bend as Origin

def select(xs: List<&2, Nat>, +ys: List<&2, Nat>) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case Con{+x, rest}:
      +tail = select(rest, ys)
      Bool.pick(List<&2, Nat>, K.mem(ys, x), x <> tail, tail)

def select_add_absent(xs: List<&2, Nat>, +i: Nat, +ys: List<&2, Nat>, +ha: {K.mem(xs, i) == False{} : Bool}) -> {select(xs, i <> ys) == select(xs, ys) : List<&2, Nat>}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}:
      +ne = Equal.trans(Bool, Nat.is_eq(i, x), Nat.is_eq(x, i), False{}, N.is_eq_sym(i, x), L.or_f_l(Nat.is_eq(x, i), K.mem(rest, i), ha))
      %Equal.sym(Bool, Nat.is_eq(i, x), False{}, ne) : {Bool.pick(List<&2, Nat>, _ || K.mem(ys, x), x <> select(rest, i <> ys), select(rest, i <> ys)) == select(x <> rest, ys) : List<&2, Nat>}
      Equal.cong(List<&2, Nat>, List<&2, Nat>, +z => Bool.pick(List<&2, Nat>, K.mem(ys, x), x <> z, z), select(rest, i <> ys), select(rest, ys), select_add_absent(rest, i, ys, L.or_f_r(Nat.is_eq(x, i), K.mem(rest, i), ha)))

def select_filtered(es: List<&2, K.Entry>, +o: K.Origin, +hd: {Laws.distinct(Laws.entry_indexes(es)) == True{} : Bool}) -> {select(Laws.entry_indexes(es), Laws.entry_indexes(K.without_origin(es, o))) == Laws.entry_indexes(K.without_origin(es, o)) : List<&2, Nat>}:
  match es:
    case Nil{}: {==}
    case Con{K.Entry{+i, +eo, +tag, +ek, +cs}, +rest}:
      +tail = K.without_origin(rest, o)
      +ha = L.not_true(K.mem(Laws.entry_indexes(rest), i), L.and_l(Bool.not(K.mem(Laws.entry_indexes(rest), i)), Laws.distinct(Laws.entry_indexes(rest)), hd))
      +hr = L.and_r(Bool.not(K.mem(Laws.entry_indexes(rest), i)), Laws.distinct(Laws.entry_indexes(rest)), hd)
      L.bool_cases({select(Laws.entry_indexes(K.Entry{i, eo, tag, ek, cs} <> rest), Laws.entry_indexes(K.without_origin(K.Entry{i, eo, tag, ek, cs} <> rest, o))) == Laws.entry_indexes(K.without_origin(K.Entry{i, eo, tag, ek, cs} <> rest, o)) : List<&2, Nat>}, K.origin_eq(eo, o),
        +yes =>
          %Equal.sym(List<&2, K.Entry>, K.without_origin(K.Entry{i, eo, tag, ek, cs} <> rest, o), tail, L.bpick_t(List<&2, K.Entry>, tail, K.Entry{i, eo, tag, ek, cs} <> tail, K.origin_eq(eo, o), yes)) : {select(i <> Laws.entry_indexes(rest), Laws.entry_indexes(_)) == Laws.entry_indexes(_) : List<&2, Nat>}
          %Equal.sym(Bool, K.mem(Laws.entry_indexes(tail), i), False{}, I.filtered_absent(rest, o, i, ha)) : {Bool.pick(List<&2, Nat>, _, i <> select(Laws.entry_indexes(rest), Laws.entry_indexes(tail)), select(Laws.entry_indexes(rest), Laws.entry_indexes(tail))) == Laws.entry_indexes(tail) : List<&2, Nat>}
          select_filtered(rest, o, hr),
        +no =>
          %Equal.sym(List<&2, K.Entry>, K.without_origin(K.Entry{i, eo, tag, ek, cs} <> rest, o), K.Entry{i, eo, tag, ek, cs} <> tail, L.bpick_f(List<&2, K.Entry>, tail, K.Entry{i, eo, tag, ek, cs} <> tail, K.origin_eq(eo, o), no)) : {select(i <> Laws.entry_indexes(rest), Laws.entry_indexes(_)) == Laws.entry_indexes(_) : List<&2, Nat>}
          %Equal.sym(Bool, K.mem(i <> Laws.entry_indexes(tail), i), True{}, L.or_true_l(Nat.is_eq(i, i), K.mem(Laws.entry_indexes(tail), i), N.is_eq_refl(i))) : {Bool.pick(List<&2, Nat>, _, i <> select(Laws.entry_indexes(rest), i <> Laws.entry_indexes(tail)), select(Laws.entry_indexes(rest), i <> Laws.entry_indexes(tail))) == i <> Laws.entry_indexes(tail) : List<&2, Nat>}
          Equal.cong(List<&2, Nat>, List<&2, Nat>, z => i <> z, select(Laws.entry_indexes(rest), i <> Laws.entry_indexes(tail)), Laws.entry_indexes(tail), Equal.trans(List<&2, Nat>, select(Laws.entry_indexes(rest), i <> Laws.entry_indexes(tail)), select(Laws.entry_indexes(rest), Laws.entry_indexes(tail)), Laws.entry_indexes(tail), select_add_absent(Laws.entry_indexes(rest), i, Laws.entry_indexes(tail), ha), select_filtered(rest, o, hr))))

def remaining(rs: List<&2, K.Remaining>, +k: Nat) -> List<&2, Nat>:
  match rs:
    case Nil{}: Nil{}
    case Con{K.Remaining{s, +ix}, rest}: Bool.pick(Unit -> List<&2, Nat>, Nat.is_eq(s, k), v => ix, v => remaining(rest, k))(Unit{})

def survives(rs: List<&2, K.Remaining>, +k: Nat, +i: Nat) -> {K.survives(rs, K.Item{k, i}) == K.mem(remaining(rs, k), i) : Bool}:
  match rs:
    case Nil{}: {==}
    case Con{K.Remaining{+s, +ix}, +rest}:
      L.bool_cases({K.survives(K.Remaining{s, ix} <> rest, K.Item{k, i}) == K.mem(remaining(K.Remaining{s, ix} <> rest, k), i) : Bool}, Nat.is_eq(s, k),
        +yes =>
          %Equal.sym(Bool, Nat.is_eq(s, k), True{}, yes) : {Bool.pick(Unit -> Bool, _, v => K.mem(ix, i), v => K.survives(rest, K.Item{k, i}))(Unit{}) == K.mem(Bool.pick(Unit -> List<&2, Nat>, _, v => ix, v => remaining(rest, k))(Unit{}), i) : Bool}
          {==},
        +no =>
          %Equal.sym(Bool, Nat.is_eq(s, k), False{}, no) : {Bool.pick(Unit -> Bool, _, v => K.mem(ix, i), v => K.survives(rest, K.Item{k, i}))(Unit{}) == K.mem(Bool.pick(Unit -> List<&2, Nat>, _, v => ix, v => remaining(rest, k))(Unit{}), i) : Bool}
          survives(rest, k, i))

def keep_step(c: Bool, +t: Nat, +i: Nat, +tail: List<&2, K.Item>, +rest: List<&2, K.Item>, +rs: List<&2, K.Remaining>, +k: Nat, +hc: {c == K.mem(remaining(rs, k), i) : Bool}, +ht: {Laws.items_of(tail, k) == select(Laws.items_of(rest, k), remaining(rs, k)) : List<&2, Nat>}, +same: {t == k : Nat}) -> {Laws.items_of(Bool.pick(List<&2, K.Item>, c, K.Item{t, i} <> tail, tail), k) == select(Laws.items_of(K.Item{t, i} <> rest, k), remaining(rs, k)) : List<&2, Nat>}:
  match c:
    case True{}:
      %Equal.sym(Nat, t, k, same) : {Laws.items_of(K.Item{_, i} <> tail, k) == select(Laws.items_of(K.Item{_, i} <> rest, k), remaining(rs, k)) : List<&2, Nat>}
      %Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{k, i} <> tail, k), i <> Laws.items_of(tail, k), P.self(tail, k, i)) : {_ == select(Laws.items_of(K.Item{k, i} <> rest, k), remaining(rs, k)) : List<&2, Nat>}
      %Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{k, i} <> rest, k), i <> Laws.items_of(rest, k), P.self(rest, k, i)) : {i <> Laws.items_of(tail, k) == select(_, remaining(rs, k)) : List<&2, Nat>}
      %hc : {i <> Laws.items_of(tail, k) == Bool.pick(List<&2, Nat>, _, i <> select(Laws.items_of(rest, k), remaining(rs, k)), select(Laws.items_of(rest, k), remaining(rs, k))) : List<&2, Nat>}
      Equal.cong(List<&2, Nat>, List<&2, Nat>, z => i <> z, Laws.items_of(tail, k), select(Laws.items_of(rest, k), remaining(rs, k)), ht)
    case False{}:
      %Equal.sym(Nat, t, k, same) : {Laws.items_of(tail, k) == select(Laws.items_of(K.Item{_, i} <> rest, k), remaining(rs, k)) : List<&2, Nat>}
      %Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{k, i} <> rest, k), i <> Laws.items_of(rest, k), P.self(rest, k, i)) : {Laws.items_of(tail, k) == select(_, remaining(rs, k)) : List<&2, Nat>}
      %hc : {Laws.items_of(tail, k) == Bool.pick(List<&2, Nat>, _, i <> select(Laws.items_of(rest, k), remaining(rs, k)), select(Laws.items_of(rest, k), remaining(rs, k))) : List<&2, Nat>}
      ht

def keep_other(c: Bool, +t: Nat, +i: Nat, +tail: List<&2, K.Item>, +rest: List<&2, K.Item>, +rs: List<&2, K.Remaining>, +k: Nat, +ht: {Laws.items_of(tail, k) == select(Laws.items_of(rest, k), remaining(rs, k)) : List<&2, Nat>}, +ne: {Nat.is_eq(t, k) == False{} : Bool}) -> {Laws.items_of(Bool.pick(List<&2, K.Item>, c, K.Item{t, i} <> tail, tail), k) == select(Laws.items_of(K.Item{t, i} <> rest, k), remaining(rs, k)) : List<&2, Nat>}:
  match c:
    case True{}:
      %Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{t, i} <> tail, k), Laws.items_of(tail, k), P.other(tail, t, i, k, ne)) : {_ == select(Laws.items_of(K.Item{t, i} <> rest, k), remaining(rs, k)) : List<&2, Nat>}
      %Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{t, i} <> rest, k), Laws.items_of(rest, k), P.other(rest, t, i, k, ne)) : {Laws.items_of(tail, k) == select(_, remaining(rs, k)) : List<&2, Nat>}
      ht
    case False{}:
      %Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{t, i} <> rest, k), Laws.items_of(rest, k), P.other(rest, t, i, k, ne)) : {Laws.items_of(tail, k) == select(_, remaining(rs, k)) : List<&2, Nat>}
      ht

def keep_projection(xs: List<&2, K.Item>, +rs: List<&2, K.Remaining>, +k: Nat) -> {Laws.items_of(K.keep_surviving(xs, rs), k) == select(Laws.items_of(xs, k), remaining(rs, k)) : List<&2, Nat>}:
  match xs:
    case Nil{}: {==}
    case Con{K.Item{+t, +i}, +rest}:
      +ht = keep_projection(rest, rs, k)
      L.bool_cases({Laws.items_of(K.keep_surviving(K.Item{t, i} <> rest, rs), k) == select(Laws.items_of(K.Item{t, i} <> rest, k), remaining(rs, k)) : List<&2, Nat>}, Nat.is_eq(t, k),
        +yes => keep_step(K.survives(rs, K.Item{t, i}), t, i, K.keep_surviving(rest, rs), rest, rs, k, L.subst(Nat, k, t, z => {K.survives(rs, K.Item{z, i}) == K.mem(remaining(rs, k), i) : Bool}, Equal.sym(Nat, t, k, N.eq_of_is_eq(t, k, yes)), survives(rs, k, i)), ht, N.eq_of_is_eq(t, k, yes)),
        +no => keep_other(K.survives(rs, K.Item{t, i}), t, i, K.keep_surviving(rest, rs), rest, rs, k, ht, no))

def done_indexes(es: List<&2, K.Entry>) -> {K.done_indexes(es) == Laws.entry_indexes(es) : List<&2, Nat>}:
  match es:
    case Nil{}: {==}
    case Con{K.Entry{+i, eo, tag, ek, cs}, +rest}: Equal.cong(List<&2, Nat>, List<&2, Nat>, z => i <> z, K.done_indexes(rest), Laws.entry_indexes(rest), done_indexes(rest))

def without_absent(es: List<&2, K.Entry>, +o: K.Origin, +h: {K.has_origin(es, o) == False{} : Bool}) -> {K.without_origin(es, o) == es : List<&2, K.Entry>}:
  match es:
    case Nil{}: {==}
    case Con{K.Entry{+i, +eo, +tag, +ek, +cs}, +rest}:
      %Equal.sym(Bool, K.origin_eq(eo, o), False{}, L.or_f_l(K.origin_eq(eo, o), K.has_origin(rest, o), h)) : {Bool.pick(List<&2, K.Entry>, _, K.without_origin(rest, o), K.Entry{i, eo, tag, ek, cs} <> K.without_origin(rest, o)) == K.Entry{i, eo, tag, ek, cs} <> rest : List<&2, K.Entry>}
      Equal.cong(List<&2, K.Entry>, List<&2, K.Entry>, z => K.Entry{i, eo, tag, ek, cs} <> z, K.without_origin(rest, o), rest, without_absent(rest, o, L.or_f_r(K.origin_eq(eo, o), K.has_origin(rest, o), h)))

def origin_done(+d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +o: K.Origin, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>) -> {V.done(V.stack(Laws.origin_stack(K.undo_origin(K.Stack{d, u}, o, ui, sets)))) == Laws.entry_indexes(K.without_origin(d, o)) : List<&2, Nat>}:
  +oldest = List.reverse(&2, K.Entry, d)
  +acc = K.field_go(K.origin_fields(oldest, o, Nil{}), o, d, oldest, ui, sets, K.FieldAcc{Nil{}, Nil{}})
  L.bool_cases({V.done(V.stack(Laws.origin_stack(K.undo_origin(K.Stack{d, u}, o, ui, sets)))) == Laws.entry_indexes(K.without_origin(d, o)) : List<&2, Nat>}, K.has_origin(d, o),
    +yes =>
      %Equal.sym(K.OriginUndo, K.undo_origin(K.Stack{d, u}, o, ui, sets), K.origin_result(acc, o, d), L.pick_t(K.OriginUndo, K.origin_result(acc, o, d), K.OriginUndo{K.Stack{d, u}, None{}, 0n, 0n, Nil{}}, K.has_origin(d, o), yes)) : {V.done(V.stack(Laws.origin_stack(_))) == Laws.entry_indexes(K.without_origin(d, o)) : List<&2, Nat>}
      Equal.cong(K.Stack, List<&2, Nat>, z => V.done(V.stack(z)), Laws.origin_stack(K.origin_result(acc, o, d)), K.Stack{K.without_origin(d, o), Nil{}}, Origin.result_stack(acc, o, d)),
    +no =>
      %Equal.sym(K.OriginUndo, K.undo_origin(K.Stack{d, u}, o, ui, sets), K.OriginUndo{K.Stack{d, u}, None{}, 0n, 0n, Nil{}}, L.pick_f(K.OriginUndo, K.origin_result(acc, o, d), K.OriginUndo{K.Stack{d, u}, None{}, 0n, 0n, Nil{}}, K.has_origin(d, o), no)) : {V.done(V.stack(Laws.origin_stack(_))) == Laws.entry_indexes(K.without_origin(d, o)) : List<&2, Nat>}
      Equal.sym(List<&2, Nat>, Laws.entry_indexes(K.without_origin(d, o)), Laws.entry_indexes(d), Equal.cong(List<&2, K.Entry>, List<&2, Nat>, z => Laws.entry_indexes(z), K.without_origin(d, o), d, without_absent(d, o, no))))

def swept_done(r: K.Swept, +k: Nat) -> List<&2, Nat>:
  match r:
    case K.Swept{ss, rs}: V.done(V.queried(ss, k))

def swept_remaining(r: K.Swept, +k: Nat) -> List<&2, Nat>:
  match r:
    case K.Swept{ss, rs}: remaining(rs, k)

def one_done(r: K.OriginUndo, tail: K.Swept, +s: Nat, +ui: List<&2, K.Slot>, +k: Nat) -> {swept_done(K.sweep_one(r, tail, s, ui), k) == Bool.pick(List<&2, Nat>, Nat.is_eq(s, k), V.done(V.stack(Laws.origin_stack(r))), swept_done(tail, k)) : List<&2, Nat>}:
  match r tail:
    case K.OriginUndo{K.Stack{+d, +u}, +p, n, kept, sk} K.Swept{+ss, rs}:
      L.bool_cases({swept_done(K.sweep_one(K.OriginUndo{K.Stack{d, u}, p, n, kept, sk}, K.Swept{ss, rs}, s, ui), k) == Bool.pick(List<&2, Nat>, Nat.is_eq(s, k), Laws.entry_indexes(d), V.done(V.queried(ss, k))) : List<&2, Nat>}, Nat.is_eq(s, k),
        +yes =>
          %Equal.sym(Bool, Nat.is_eq(s, k), True{}, yes) : {V.done(V.found(Bool.pick(Unit -> Maybe<&2, K.Screen>, _, v => Some{K.Screen{s, K.apply_maybe(p, ui), K.Stack{d, u}}}, v => K.screen_get(ss, k))(Unit{}))) == Bool.pick(List<&2, Nat>, _, Laws.entry_indexes(d), V.done(V.queried(ss, k))) : List<&2, Nat>}
          {==},
        +no =>
          %Equal.sym(Bool, Nat.is_eq(s, k), False{}, no) : {V.done(V.found(Bool.pick(Unit -> Maybe<&2, K.Screen>, _, v => Some{K.Screen{s, K.apply_maybe(p, ui), K.Stack{d, u}}}, v => K.screen_get(ss, k))(Unit{}))) == Bool.pick(List<&2, Nat>, _, Laws.entry_indexes(d), V.done(V.queried(ss, k))) : List<&2, Nat>}
          {==})

def one_remaining(r: K.OriginUndo, tail: K.Swept, +s: Nat, +ui: List<&2, K.Slot>, +k: Nat) -> {swept_remaining(K.sweep_one(r, tail, s, ui), k) == Bool.pick(List<&2, Nat>, Nat.is_eq(s, k), V.done(V.stack(Laws.origin_stack(r))), swept_remaining(tail, k)) : List<&2, Nat>}:
  match r tail:
    case K.OriginUndo{K.Stack{+d, u}, p, n, kept, sk} K.Swept{ss, +rs}:
      L.bool_cases({remaining(K.Remaining{s, K.done_indexes(d)} <> rs, k) == Bool.pick(List<&2, Nat>, Nat.is_eq(s, k), Laws.entry_indexes(d), remaining(rs, k)) : List<&2, Nat>}, Nat.is_eq(s, k),
        +yes =>
          %Equal.sym(Bool, Nat.is_eq(s, k), True{}, yes) : {Bool.pick(Unit -> List<&2, Nat>, _, v => K.done_indexes(d), v => remaining(rs, k))(Unit{}) == Bool.pick(List<&2, Nat>, _, Laws.entry_indexes(d), remaining(rs, k)) : List<&2, Nat>}
          done_indexes(d),
        +no =>
          %Equal.sym(Bool, Nat.is_eq(s, k), False{}, no) : {Bool.pick(Unit -> List<&2, Nat>, _, v => K.done_indexes(d), v => remaining(rs, k))(Unit{}) == Bool.pick(List<&2, Nat>, _, Laws.entry_indexes(d), remaining(rs, k)) : List<&2, Nat>}
          {==})

def sweep_remaining(ss: List<&2, K.Screen>, +o: K.Origin, +sets: List<&2, Nat>, +k: Nat) -> {swept_remaining(K.sweep(ss, o, sets), k) == swept_done(K.sweep(ss, o, sets), k) : List<&2, Nat>}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{+s, +ui, +st}, +rest}:
      +r = K.undo_origin(st, o, ui, sets)
      +tail = K.sweep(rest, o, sets)
      Equal.trans(List<&2, Nat>, swept_remaining(K.sweep_one(r, tail, s, ui), k), Bool.pick(List<&2, Nat>, Nat.is_eq(s, k), V.done(V.stack(Laws.origin_stack(r))), swept_remaining(tail, k)), swept_done(K.sweep_one(r, tail, s, ui), k), one_remaining(r, tail, s, ui, k), Equal.trans(List<&2, Nat>, Bool.pick(List<&2, Nat>, Nat.is_eq(s, k), V.done(V.stack(Laws.origin_stack(r))), swept_remaining(tail, k)), Bool.pick(List<&2, Nat>, Nat.is_eq(s, k), V.done(V.stack(Laws.origin_stack(r))), swept_done(tail, k)), swept_done(K.sweep_one(r, tail, s, ui), k), Equal.cong(List<&2, Nat>, List<&2, Nat>, z => Bool.pick(List<&2, Nat>, Nat.is_eq(s, k), V.done(V.stack(Laws.origin_stack(r))), z), swept_remaining(tail, k), swept_done(tail, k), sweep_remaining(rest, o, sets, k)), Equal.sym(List<&2, Nat>, swept_done(K.sweep_one(r, tail, s, ui), k), Bool.pick(List<&2, Nat>, Nat.is_eq(s, k), V.done(V.stack(Laws.origin_stack(r))), swept_done(tail, k)), one_done(r, tail, s, ui, k))))

def filtered_found(s: Maybe<&2, K.Screen>, +o: K.Origin) -> List<&2, Nat>:
  match s:
    case None{}: Nil{}
    case Some{K.Screen{k, ui, K.Stack{d, u}}}: Laws.entry_indexes(K.without_origin(d, o))

def sweep_done(ss: List<&2, K.Screen>, +o: K.Origin, +sets: List<&2, Nat>, +k: Nat) -> {swept_done(K.sweep(ss, o, sets), k) == filtered_found(K.screen_get(ss, k), o) : List<&2, Nat>}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{+s, +ui, K.Stack{+d, +u}}, +rest}:
      +r = K.undo_origin(K.Stack{d, u}, o, ui, sets)
      +tail = K.sweep(rest, o, sets)
      %Equal.sym(List<&2, Nat>, swept_done(K.sweep_one(r, tail, s, ui), k), Bool.pick(List<&2, Nat>, Nat.is_eq(s, k), V.done(V.stack(Laws.origin_stack(r))), swept_done(tail, k)), one_done(r, tail, s, ui, k)) : {_ == filtered_found(K.screen_get(K.Screen{s, ui, K.Stack{d, u}} <> rest, k), o) : List<&2, Nat>}
      L.bool_cases({Bool.pick(List<&2, Nat>, Nat.is_eq(s, k), V.done(V.stack(Laws.origin_stack(r))), swept_done(tail, k)) == filtered_found(K.screen_get(K.Screen{s, ui, K.Stack{d, u}} <> rest, k), o) : List<&2, Nat>}, Nat.is_eq(s, k),
        +yes =>
          %Equal.sym(Bool, Nat.is_eq(s, k), True{}, yes) : {Bool.pick(List<&2, Nat>, _, V.done(V.stack(Laws.origin_stack(r))), swept_done(tail, k)) == filtered_found(Bool.pick(Unit -> Maybe<&2, K.Screen>, _, v => Some{K.Screen{s, ui, K.Stack{d, u}}}, v => K.screen_get(rest, k))(Unit{}), o) : List<&2, Nat>}
          origin_done(d, u, o, ui, sets),
        +no =>
          %Equal.sym(Bool, Nat.is_eq(s, k), False{}, no) : {Bool.pick(List<&2, Nat>, _, V.done(V.stack(Laws.origin_stack(r))), swept_done(tail, k)) == filtered_found(Bool.pick(Unit -> Maybe<&2, K.Screen>, _, v => Some{K.Screen{s, ui, K.Stack{d, u}}}, v => K.screen_get(rest, k))(Unit{}), o) : List<&2, Nat>}
          sweep_done(rest, o, sets, k))

def select_found(s: Maybe<&2, K.Screen>, +o: K.Origin, +hi: {I.pair(V.done(V.found(s)), V.undone(V.found(s))) == True{} : Bool}) -> {select(V.done(V.found(s)), filtered_found(s, o)) == filtered_found(s, o) : List<&2, Nat>}:
  match s:
    case None{}: {==}
    case Some{K.Screen{k, ui, K.Stack{+d, +u}}}: select_filtered(d, o, I.done_unique(Laws.entry_indexes(d), Laws.entry_indexes(u), hi))

def after_swept(r: K.Swept, old: K.Order, +c: Nat, +k: Nat, +h: {select(Laws.items_of(K.done_items(old), k), swept_remaining(r, k)) == swept_done(r, k) : List<&2, Nat>}) -> V.Aligned(K.swept_world(r, old, c), k):
  match r old:
    case K.Swept{+ss, +rs} K.Order{+di, ui}:
      %Equal.sym(V.Views, V.queried(K.clear_except(ss, None{}), k), V.clear_pair(V.queried(ss, k), False{}), V.query_clear(ss, None{}, k)) : {V.order(K.after_origin_undo(K.Order{di, ui}, rs), k) == _ : V.Views}
      V.eq_views(V.order(K.after_origin_undo(K.Order{di, ui}, rs), k), V.clear_pair(V.queried(ss, k), False{}), Equal.trans(List<&2, Nat>, Laws.items_of(K.keep_surviving(di, rs), k), V.done(V.queried(ss, k)), V.done(V.clear_pair(V.queried(ss, k), False{})), Equal.trans(List<&2, Nat>, Laws.items_of(K.keep_surviving(di, rs), k), select(Laws.items_of(di, k), remaining(rs, k)), V.done(V.queried(ss, k)), keep_projection(di, rs, k), h), Equal.sym(List<&2, Nat>, V.done(V.clear_pair(V.queried(ss, k), False{})), V.done(V.queried(ss, k)), V.clear_done(V.queried(ss, k), False{}))), Equal.sym(List<&2, Nat>, V.undone(V.clear_pair(V.queried(ss, k), False{})), Nil{}, V.clear_undone(V.queried(ss, k))))

def world(+ss: List<&2, K.Screen>, +order: K.Order, +c: Nat, +o: K.Origin, +sets: List<&2, Nat>, +k: Nat, +hq: V.Aligned(K.World{ss, order, c}, k), +hi: {I.pair(V.done(V.queried(ss, k)), V.undone(V.queried(ss, k))) == True{} : Bool}) -> V.Aligned(K.world_undo_by(K.World{ss, order, c}, o, sets), k):
  +r = K.sweep(ss, o, sets)
  +f = K.screen_get(ss, k)
  +hr = Equal.trans(List<&2, Nat>, swept_remaining(r, k), swept_done(r, k), filtered_found(f, o), sweep_remaining(ss, o, sets, k), sweep_done(ss, o, sets, k))
  +hd = V.done_eq(V.order(order, k), V.queried(ss, k), hq)
  after_swept(r, order, c, k,
    %Equal.sym(List<&2, Nat>, Laws.items_of(K.done_items(order), k), V.done(V.found(f)), hd) : {select(_, swept_remaining(r, k)) == swept_done(r, k) : List<&2, Nat>}
    %Equal.sym(List<&2, Nat>, swept_remaining(r, k), filtered_found(f, o), hr) : {select(V.done(V.found(f)), _) == swept_done(r, k) : List<&2, Nat>}
    %Equal.sym(List<&2, Nat>, swept_done(r, k), filtered_found(f, o), sweep_done(ss, o, sets, k)) : {select(V.done(V.found(f)), filtered_found(f, o)) == _ : List<&2, Nat>}
    select_found(f, o, hi))
