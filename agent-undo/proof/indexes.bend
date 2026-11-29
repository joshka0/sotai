import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./unique.bend as U
import ./member-avoid.bend as A
import ./set-shape.bend as C
import ./world-clock.bend as Clock

def apart(xs: List<&2, Nat>, +ys: List<&2, Nat>) -> Bool:
  match xs:
    case Nil{}: True{}
    case Con{+x, rest}: Bool.not(K.mem(ys, x)) && apart(rest, ys)

def apart_member(xs: List<&2, Nat>, +ys: List<&2, Nat>, +x: Nat, +hm: {K.mem(xs, x) == True{} : Bool}, +h: {apart(xs, ys) == True{} : Bool}) -> {K.mem(ys, x) == False{} : Bool}:
  match xs:
    case Nil{}: L.absurd_ft({K.mem(ys, x) == False{} : Bool}, hm)
    case Con{+y, +rest}:
      L.or_cases({K.mem(ys, x) == False{} : Bool}, Nat.is_eq(y, x), K.mem(rest, x), hm,
        +head => L.subst(Nat, y, x, z => {K.mem(ys, z) == False{} : Bool}, N.eq_of_is_eq(y, x, head), L.not_true(K.mem(ys, y), L.and_l(Bool.not(K.mem(ys, y)), apart(rest, ys), h))),
        +tail => apart_member(rest, ys, x, tail, L.and_r(Bool.not(K.mem(ys, y)), apart(rest, ys), h)))

def apart_absent(+xs: List<&2, Nat>, +ys: List<&2, Nat>, +x: Nat, +hm: {K.mem(ys, x) == True{} : Bool}, +h: {apart(xs, ys) == True{} : Bool}) -> {K.mem(xs, x) == False{} : Bool}:
  L.bool_cases({K.mem(xs, x) == False{} : Bool}, K.mem(xs, x),
    +yes => L.clash({K.mem(xs, x) == False{} : Bool}, K.mem(ys, x), hm, apart_member(xs, ys, x, yes, h)),
    +no => no)

def apart_right_tail(xs: List<&2, Nat>, +y: Nat, +ys: List<&2, Nat>, +h: {apart(xs, y <> ys) == True{} : Bool}) -> {apart(xs, ys) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}:
      +head = L.not_true(K.mem(y <> ys, x), L.and_l(Bool.not(K.mem(y <> ys, x)), apart(rest, y <> ys), h))
      L.and_i(Bool.not(K.mem(ys, x)), apart(rest, ys), L.not_false(K.mem(ys, x), L.or_f_r(Nat.is_eq(y, x), K.mem(ys, x), head)), apart_right_tail(rest, y, ys, L.and_r(Bool.not(K.mem(y <> ys, x)), apart(rest, y <> ys), h)))

def apart_sym(+xs: List<&2, Nat>, ys: List<&2, Nat>, +h: {apart(xs, ys) == True{} : Bool}) -> {apart(ys, xs) == True{} : Bool}:
  match ys:
    case Nil{}: {==}
    case Con{+y, +rest}:
      +absent = apart_absent(xs, y <> rest, y, L.or_true_l(Nat.is_eq(y, y), K.mem(rest, y), N.is_eq_refl(y)), h)
      L.and_i(Bool.not(K.mem(xs, y)), apart(rest, xs), L.not_false(K.mem(xs, y), absent), apart_sym(xs, rest, apart_right_tail(xs, y, rest, h)))

def apart_right_cons(xs: List<&2, Nat>, +y: Nat, +ys: List<&2, Nat>, +ha: {K.mem(xs, y) == False{} : Bool}, +h: {apart(xs, ys) == True{} : Bool}) -> {apart(xs, y <> ys) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}:
      +ne = Equal.trans(Bool, Nat.is_eq(y, x), Nat.is_eq(x, y), False{}, N.is_eq_sym(y, x), L.or_f_l(Nat.is_eq(x, y), K.mem(rest, y), ha))
      +hm = L.not_true(K.mem(ys, x), L.and_l(Bool.not(K.mem(ys, x)), apart(rest, ys), h))
      +absent = Equal.trans(Bool, Nat.is_eq(y, x) || K.mem(ys, x), False{} || K.mem(ys, x), False{}, Equal.cong(Bool, Bool, z => z || K.mem(ys, x), Nat.is_eq(y, x), False{}, ne), hm)
      L.and_i(Bool.not(K.mem(y <> ys, x)), apart(rest, y <> ys), L.not_false(K.mem(y <> ys, x), absent), apart_right_cons(rest, y, ys, L.or_f_r(Nat.is_eq(x, y), K.mem(rest, y), ha), L.and_r(Bool.not(K.mem(ys, x)), apart(rest, ys), h)))

def apart_empty(xs: List<&2, Nat>) -> {apart(xs, Nil{}) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{x, +rest}: apart_empty(rest)

def append_distinct(xs: List<&2, Nat>, +ys: List<&2, Nat>, +hx: {Laws.distinct(xs) == True{} : Bool}, +hy: {Laws.distinct(ys) == True{} : Bool}, +h: {apart(xs, ys) == True{} : Bool}) -> {Laws.distinct(List.append(&2, Nat, xs, ys)) == True{} : Bool}:
  match xs:
    case Nil{}: hy
    case Con{+x, +rest}:
      +hr = L.and_r(Bool.not(K.mem(rest, x)), Laws.distinct(rest), hx)
      +ha = U.mem_append_false(rest, ys, x, L.not_true(K.mem(rest, x), L.and_l(Bool.not(K.mem(rest, x)), Laws.distinct(rest), hx)), L.not_true(K.mem(ys, x), L.and_l(Bool.not(K.mem(ys, x)), apart(rest, ys), h)))
      L.and_i(Bool.not(K.mem(List.append(&2, Nat, rest, ys), x)), Laws.distinct(List.append(&2, Nat, rest, ys)), L.not_false(K.mem(List.append(&2, Nat, rest, ys), x), ha), append_distinct(rest, ys, hr, hy, L.and_r(Bool.not(K.mem(ys, x)), apart(rest, ys), h)))

def take_absent(xs: List<&2, Nat>, cap: Nat, +x: Nat, +h: {K.mem(xs, x) == False{} : Bool}) -> {K.mem(List.take(&2, Nat, xs, cap), x) == False{} : Bool}:
  match xs cap:
    case Nil{} 0n: {==}
    case Nil{} 1n+(+p): {==}
    case Con{y, rest} 0n: {==}
    case Con{+y, +rest} 1n+(+p):
      %Equal.sym(Bool, Nat.is_eq(y, x), False{}, L.or_f_l(Nat.is_eq(y, x), K.mem(rest, x), h)) : {_ || K.mem(List.take(&2, Nat, rest, p), x) == False{} : Bool}
      take_absent(rest, p, x, L.or_f_r(Nat.is_eq(y, x), K.mem(rest, x), h))

def taken(xs: List<&2, Nat>, cap: Nat, +h: {Laws.distinct(xs) == True{} : Bool}) -> {Laws.distinct(List.take(&2, Nat, xs, cap)) == True{} : Bool}:
  match xs cap:
    case Nil{} 0n: {==}
    case Nil{} 1n+(+p): {==}
    case Con{x, rest} 0n: {==}
    case Con{+x, +rest} 1n+(+p):
      L.and_i(Bool.not(K.mem(List.take(&2, Nat, rest, p), x)), Laws.distinct(List.take(&2, Nat, rest, p)), L.not_false(K.mem(List.take(&2, Nat, rest, p), x), take_absent(rest, p, x, L.not_true(K.mem(rest, x), L.and_l(Bool.not(K.mem(rest, x)), Laws.distinct(rest), h)))), taken(rest, p, L.and_r(Bool.not(K.mem(rest, x)), Laws.distinct(rest), h)))

def take_apart(xs: List<&2, Nat>, cap: Nat, +ys: List<&2, Nat>, +h: {apart(xs, ys) == True{} : Bool}) -> {apart(List.take(&2, Nat, xs, cap), ys) == True{} : Bool}:
  match xs cap:
    case Nil{} 0n: {==}
    case Nil{} 1n+(+p): {==}
    case Con{x, rest} 0n: {==}
    case Con{+x, +rest} 1n+(+p): L.and_i(Bool.not(K.mem(ys, x)), apart(List.take(&2, Nat, rest, p), ys), L.and_l(Bool.not(K.mem(ys, x)), apart(rest, ys), h), take_apart(rest, p, ys, L.and_r(Bool.not(K.mem(ys, x)), apart(rest, ys), h)))

def ix(es: List<&2, K.Entry>) -> List<&2, Nat>:
  Laws.entry_indexes(es)

def index_take(es: List<&2, K.Entry>, cap: Nat) -> {ix(List.take(&2, K.Entry, es, cap)) == List.take(&2, Nat, ix(es), cap) : List<&2, Nat>}:
  match es cap:
    case Nil{} 0n: {==}
    case Nil{} 1n+(+p): {==}
    case Con{e, rest} 0n: {==}
    case Con{K.Entry{+i, o, t, k, cs}, +rest} 1n+(+p): Equal.cong(List<&2, Nat>, List<&2, Nat>, z => i <> z, ix(List.take(&2, K.Entry, rest, p)), List.take(&2, Nat, ix(rest), p), index_take(rest, p))

def filtered_absent(es: List<&2, K.Entry>, +o: K.Origin, +x: Nat, +h: {K.mem(ix(es), x) == False{} : Bool}) -> {K.mem(ix(K.without_origin(es, o)), x) == False{} : Bool}:
  match es:
    case Nil{}: {==}
    case Con{K.Entry{+i, +eo, +t, +k, +cs}, +rest}:
      +tail = K.without_origin(rest, o)
      +ht = filtered_absent(rest, o, x, L.or_f_r(Nat.is_eq(i, x), K.mem(ix(rest), x), h))
      +hc = Equal.trans(Bool, Nat.is_eq(i, x) || K.mem(ix(tail), x), False{} || K.mem(ix(tail), x), False{}, Equal.cong(Bool, Bool, z => z || K.mem(ix(tail), x), Nat.is_eq(i, x), False{}, L.or_f_l(Nat.is_eq(i, x), K.mem(ix(rest), x), h)), ht)
      C.choose(List<&2, K.Entry>, z => {K.mem(ix(z), x) == False{} : Bool}, K.origin_eq(eo, o), tail, K.Entry{i, eo, t, k, cs} <> tail, ht, hc)

def filtered(es: List<&2, K.Entry>, +o: K.Origin, +h: {Laws.distinct(ix(es)) == True{} : Bool}) -> {Laws.distinct(ix(K.without_origin(es, o))) == True{} : Bool}:
  match es:
    case Nil{}: {==}
    case Con{K.Entry{+i, +eo, +t, +k, +cs}, +rest}:
      +tail = K.without_origin(rest, o)
      +ht = filtered(rest, o, L.and_r(Bool.not(K.mem(ix(rest), i)), Laws.distinct(ix(rest)), h))
      +ha = filtered_absent(rest, o, i, L.not_true(K.mem(ix(rest), i), L.and_l(Bool.not(K.mem(ix(rest), i)), Laws.distinct(ix(rest)), h)))
      C.choose(List<&2, K.Entry>, z => {Laws.distinct(ix(z)) == True{} : Bool}, K.origin_eq(eo, o), tail, K.Entry{i, eo, t, k, cs} <> tail, ht, L.and_i(Bool.not(K.mem(ix(tail), i)), Laws.distinct(ix(tail)), L.not_false(K.mem(ix(tail), i), ha), ht))

def fresh(es: List<&2, K.Entry>, +clock: Nat, +h: {Clock.entries(es, clock) == True{} : Bool}) -> {K.mem(ix(es), clock) == False{} : Bool}:
  match es:
    case Nil{}: {==}
    case Con{K.Entry{+i, o, t, k, cs}, +rest}:
      %Equal.sym(Bool, Nat.is_eq(i, clock), False{}, Clock.lt_ne(i, clock, L.and_l(Nat.is_lt(i, clock), Clock.entries(rest, clock), h))) : {_ || K.mem(ix(rest), clock) == False{} : Bool}
      fresh(rest, clock, L.and_r(Nat.is_lt(i, clock), Clock.entries(rest, clock), h))

def pair(+d: List<&2, Nat>, +u: List<&2, Nat>) -> Bool:
  (Laws.distinct(d) && Laws.distinct(u)) && apart(d, u)

def stack(st: K.Stack) -> Bool:
  match st:
    case K.Stack{d, u}: pair(ix(d), ix(u))

def pack(+d: List<&2, Nat>, +u: List<&2, Nat>, +hd: {Laws.distinct(d) == True{} : Bool}, +hu: {Laws.distinct(u) == True{} : Bool}, +ha: {apart(d, u) == True{} : Bool}) -> {pair(d, u) == True{} : Bool}:
  L.and_i(Laws.distinct(d) && Laws.distinct(u), apart(d, u), L.and_i(Laws.distinct(d), Laws.distinct(u), hd, hu), ha)

def done_unique(+d: List<&2, Nat>, +u: List<&2, Nat>, +h: {pair(d, u) == True{} : Bool}) -> {Laws.distinct(d) == True{} : Bool}:
  L.and_l(Laws.distinct(d), Laws.distinct(u), L.and_l(Laws.distinct(d) && Laws.distinct(u), apart(d, u), h))

def undone_unique(+d: List<&2, Nat>, +u: List<&2, Nat>, +h: {pair(d, u) == True{} : Bool}) -> {Laws.distinct(u) == True{} : Bool}:
  L.and_r(Laws.distinct(d), Laws.distinct(u), L.and_l(Laws.distinct(d) && Laws.distinct(u), apart(d, u), h))

def separated(+d: List<&2, Nat>, +u: List<&2, Nat>, +h: {pair(d, u) == True{} : Bool}) -> {apart(d, u) == True{} : Bool}:
  L.and_r(Laws.distinct(d) && Laws.distinct(u), apart(d, u), h)

def drop_done(+x: Nat, +d: List<&2, Nat>, +u: List<&2, Nat>, +h: {pair(x <> d, u) == True{} : Bool}) -> {pair(d, u) == True{} : Bool}:
  +hd = done_unique(x <> d, u, h)
  +ha = separated(x <> d, u, h)
  pack(d, u, L.and_r(Bool.not(K.mem(d, x)), Laws.distinct(d), hd), undone_unique(x <> d, u, h), L.and_r(Bool.not(K.mem(u, x)), apart(d, u), ha))

def drop_undone(+d: List<&2, Nat>, +x: Nat, +u: List<&2, Nat>, +h: {pair(d, x <> u) == True{} : Bool}) -> {pair(d, u) == True{} : Bool}:
  +hu = undone_unique(d, x <> u, h)
  pack(d, u, done_unique(d, x <> u, h), L.and_r(Bool.not(K.mem(u, x)), Laws.distinct(u), hu), apart_right_tail(d, x, u, separated(d, x <> u, h)))

def move_undo(+x: Nat, +d: List<&2, Nat>, +u: List<&2, Nat>, +h: {pair(x <> d, u) == True{} : Bool}) -> {pair(d, x <> u) == True{} : Bool}:
  +hd = done_unique(x <> d, u, h)
  +ha = separated(x <> d, u, h)
  +head = L.and_l(Bool.not(K.mem(u, x)), apart(d, u), ha)
  +rest = L.and_r(Bool.not(K.mem(u, x)), apart(d, u), ha)
  +absent = L.not_true(K.mem(d, x), L.and_l(Bool.not(K.mem(d, x)), Laws.distinct(d), hd))
  pack(d, x <> u, L.and_r(Bool.not(K.mem(d, x)), Laws.distinct(d), hd), L.and_i(Bool.not(K.mem(u, x)), Laws.distinct(u), head, undone_unique(x <> d, u, h)), apart_right_cons(d, x, u, absent, rest))

def move_redo(+d: List<&2, Nat>, +x: Nat, +u: List<&2, Nat>, +h: {pair(d, x <> u) == True{} : Bool}) -> {pair(x <> d, u) == True{} : Bool}:
  +hu = undone_unique(d, x <> u, h)
  +ha = separated(d, x <> u, h)
  +sym = apart_sym(d, x <> u, ha)
  pack(x <> d, u, L.and_i(Bool.not(K.mem(d, x)), Laws.distinct(d), L.and_l(Bool.not(K.mem(d, x)), apart(u, d), sym), done_unique(d, x <> u, h)), L.and_r(Bool.not(K.mem(u, x)), Laws.distinct(u), hu), L.and_i(Bool.not(K.mem(u, x)), apart(d, u), L.and_l(Bool.not(K.mem(u, x)), Laws.distinct(u), hu), apart_right_tail(d, x, u, ha)))

def take_pair(+d: List<&2, Nat>, +u: List<&2, Nat>, +cap: Nat, +h: {pair(d, u) == True{} : Bool}) -> {pair(List.take(&2, Nat, d, cap), u) == True{} : Bool}:
  pack(List.take(&2, Nat, d, cap), u, taken(d, cap, done_unique(d, u, h)), undone_unique(d, u, h), take_apart(d, cap, u, separated(d, u, h)))

def push_pair(+d: List<&2, Nat>, +x: Nat, +cap: Nat, +hd: {Laws.distinct(d) == True{} : Bool}, +ha: {K.mem(d, x) == False{} : Bool}) -> {pair(List.take(&2, Nat, x <> d, cap), Nil{}) == True{} : Bool}:
  +hx = L.and_i(Bool.not(K.mem(d, x)), Laws.distinct(d), L.not_false(K.mem(d, x), ha), hd)
  pack(List.take(&2, Nat, x <> d, cap), Nil{}, taken(x <> d, cap, hx), {==}, apart_empty(List.take(&2, Nat, x <> d, cap)))

def pushed(+cap: Nat, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +c: Nat, +o: K.Origin, +t: Nat, +k: K.EntryKind, +cs: List<&2, K.Change>, +h: {stack(K.Stack{d, u}) == True{} : Bool}, +hc: {Clock.entries(d, c) == True{} : Bool}) -> {stack(K.push(cap, K.Stack{d, u}, K.Entry{c, o, t, k, cs})) == True{} : Bool}:
  %Equal.sym(List<&2, Nat>, ix(List.take(&2, K.Entry, K.Entry{c, o, t, k, cs} <> d, cap)), List.take(&2, Nat, c <> ix(d), cap), index_take(K.Entry{c, o, t, k, cs} <> d, cap)) : {pair(_, Nil{}) == True{} : Bool}
  push_pair(ix(d), c, cap, done_unique(ix(d), ix(u), h), fresh(d, c, hc))

def actor(fx: List<&2, Nat>, cs: List<&2, K.Change>, +cap: Nat, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +c: Nat, +o: K.Origin, +t: Nat, +h: {stack(K.Stack{d, u}) == True{} : Bool}, +hc: {Clock.entries(d, c) == True{} : Bool}) -> {stack(K.observe_actor(fx, cs, cap, K.Stack{d, u}, c, o, t)) == True{} : Bool}:
  match fx cs:
    case Con{x, xs} cs2: pushed(cap, d, u, c, o, t, K.BarrierStep{}, Nil{}, h, hc)
    case Nil{} Nil{}: h
    case Nil{} Con{+x, +rest}: pushed(cap, d, u, c, o, t, K.LocalStep{}, x <> rest, h, hc)

def observed(o: K.Origin, +cap: Nat, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +c: Nat, +t: Nat, +ui: List<&2, K.Slot>, +after: List<&2, K.Slot>, +fx: List<&2, Nat>, +h: {stack(K.Stack{d, u}) == True{} : Bool}, +hc: {Clock.entries(d, c) == True{} : Bool}) -> {stack(K.observe_step(cap, K.Stack{d, u}, K.Step{c, o, t, ui, after, fx})) == True{} : Bool}:
  match o:
    case K.System{}: h
    case K.Person{}: actor(fx, K.diff(ui, after), cap, d, u, c, K.Person{}, t, h, hc)
    case K.Agent{}: actor(fx, K.diff(ui, after), cap, d, u, c, K.Agent{}, t, h, hc)

def undo_local(bad: List<&2, Nat>, +i: Nat, +o: K.Origin, +t: Nat, +k: K.EntryKind, +cs: List<&2, K.Change>, +rest: List<&2, K.Entry>, +u: List<&2, K.Entry>, +patch: List<&2, K.Slot>, +h: {pair(i <> ix(rest), ix(u)) == True{} : Bool}) -> {stack(Laws.stack_of(K.undo_local(bad, K.Entry{i, o, t, k, cs}, rest, u, patch))) == True{} : Bool}:
  match bad:
    case Nil{}: move_undo(i, ix(rest), ix(u), h)
    case Con{f, fs}: drop_done(i, ix(rest), ix(u), h)

def undo(d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +h: {stack(K.Stack{d, u}) == True{} : Bool}) -> {stack(Laws.stack_of(K.undo(K.Stack{d, u}, ui))) == True{} : Bool}:
  match d:
    case Nil{}: h
    case Con{K.Entry{+i, +o, +t, k, +cs}, +rest}:
      match k:
        case K.BarrierStep{}: drop_done(i, ix(rest), ix(u), h)
        case K.LocalStep{}: undo_local(K.mismatches(cs, ui, True{}), i, o, t, K.LocalStep{}, cs, rest, u, K.patch_of(cs, True{}), h)

def redo_local(bad: List<&2, Nat>, +cap: Nat, +i: Nat, +o: K.Origin, +t: Nat, +k: K.EntryKind, +cs: List<&2, K.Change>, +d: List<&2, K.Entry>, +rest: List<&2, K.Entry>, +patch: List<&2, K.Slot>, +h: {pair(ix(d), i <> ix(rest)) == True{} : Bool}) -> {stack(Laws.stack_of(K.redo_local(bad, cap, K.Entry{i, o, t, k, cs}, d, rest, patch))) == True{} : Bool}:
  match bad:
    case Nil{}:
      %Equal.sym(List<&2, Nat>, ix(List.take(&2, K.Entry, K.Entry{i, o, t, k, cs} <> d, cap)), List.take(&2, Nat, i <> ix(d), cap), index_take(K.Entry{i, o, t, k, cs} <> d, cap)) : {pair(_, ix(rest)) == True{} : Bool}
      take_pair(i <> ix(d), ix(rest), cap, move_redo(ix(d), i, ix(rest), h))
    case Con{f, fs}: drop_undone(ix(d), i, ix(rest), h)

def redo(u: List<&2, K.Entry>, +cap: Nat, +d: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +h: {stack(K.Stack{d, u}) == True{} : Bool}) -> {stack(Laws.stack_of(K.redo(cap, K.Stack{d, u}, ui))) == True{} : Bool}:
  match u:
    case Nil{}: h
    case Con{K.Entry{+i, +o, +t, k, +cs}, +rest}:
      match k:
        case K.BarrierStep{}: drop_undone(ix(d), i, ix(rest), h)
        case K.LocalStep{}: redo_local(K.mismatches(cs, ui, False{}), cap, i, o, t, K.LocalStep{}, cs, d, rest, K.patch_of(cs, False{}), h)

def origin_result(acc: K.FieldAcc, +o: K.Origin, +d: List<&2, K.Entry>, +h: {Laws.distinct(ix(d)) == True{} : Bool}) -> {stack(Laws.origin_stack(K.origin_result(acc, o, d))) == True{} : Bool}:
  match acc:
    case K.FieldAcc{p, sk}: pack(ix(K.without_origin(d, o)), Nil{}, filtered(d, o, h), {==}, apart_empty(ix(K.without_origin(d, o))))

def origin(+d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +o: K.Origin, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +h: {stack(K.Stack{d, u}) == True{} : Bool}) -> {stack(Laws.origin_stack(K.undo_origin(K.Stack{d, u}, o, ui, sets))) == True{} : Bool}:
  +oldest = List.reverse(&2, K.Entry, d)
  +acc = K.field_go(K.origin_fields(oldest, o, Nil{}), o, d, oldest, ui, sets, K.FieldAcc{Nil{}, Nil{}})
  C.thunk(K.OriginUndo, z => {stack(Laws.origin_stack(z)) == True{} : Bool}, K.has_origin(d, o), K.origin_result(acc, o, d), K.OriginUndo{K.Stack{d, u}, None{}, 0n, 0n, Nil{}}, origin_result(acc, o, d, done_unique(ix(d), ix(u), h)), h)
