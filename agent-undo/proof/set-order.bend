import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./equality.bend as E
import ./member-avoid.bend as A
import ./origin-candidates.bend as C
import ./set-shape.bend as S
import ./unique.bend as U
import ./origin-restore.bend as R
import ./origin-avoid.bend as Avoid

# Filtering a set cannot change the relative order of its surviving members.
def erase(xs: List<&2, Nat>, +x: Nat) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case Con{+y, +rest}:
      +tail = erase(rest, x)
      Bool.pick(List<&2, Nat>, Nat.is_eq(y, x), tail, y <> tail)

def erase_self(xs: List<&2, Nat>, +x: Nat) -> {K.mem(erase(xs, x), x) == False{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+y, +rest}:
      +tail = erase(rest, x)
      +ht = erase_self(rest, x)
      L.bool_cases({K.mem(erase(y <> rest, x), x) == False{} : Bool}, Nat.is_eq(y, x),
        +yes =>
          %Equal.sym(List<&2, Nat>, erase(y <> rest, x), tail, L.bpick_t(List<&2, Nat>, tail, y <> tail, Nat.is_eq(y, x), yes)) : {K.mem(_, x) == False{} : Bool}
          ht,
        +no =>
          %Equal.sym(List<&2, Nat>, erase(y <> rest, x), y <> tail, L.bpick_f(List<&2, Nat>, tail, y <> tail, Nat.is_eq(y, x), no)) : {K.mem(_, x) == False{} : Bool}
          %Equal.sym(Bool, Nat.is_eq(y, x), False{}, no) : {_ || K.mem(tail, x) == False{} : Bool}
          ht)

def erase_other(xs: List<&2, Nat>, +x: Nat, +m: Nat, +ne: {Nat.is_eq(x, m) == False{} : Bool}) -> {K.mem(erase(xs, x), m) == K.mem(xs, m) : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+y, +rest}:
      +ht = erase_other(rest, x, m, ne)
      L.bool_cases({K.mem(erase(y <> rest, x), m) == K.mem(y <> rest, m) : Bool}, Nat.is_eq(y, x),
        +yes =>
          +ym = L.subst(Nat, x, y, z => {Nat.is_eq(z, m) == False{} : Bool}, Equal.sym(Nat, y, x, N.eq_of_is_eq(y, x, yes)), ne)
          %Equal.sym(List<&2, Nat>, erase(y <> rest, x), erase(rest, x), L.bpick_t(List<&2, Nat>, erase(rest, x), y <> erase(rest, x), Nat.is_eq(y, x), yes)) : {K.mem(_, m) == Nat.is_eq(y, m) || K.mem(rest, m) : Bool}
          %Equal.sym(Bool, Nat.is_eq(y, m), False{}, ym) : {K.mem(erase(rest, x), m) == _ || K.mem(rest, m) : Bool}
          ht,
        +no =>
          %Equal.sym(List<&2, Nat>, erase(y <> rest, x), y <> erase(rest, x), L.bpick_f(List<&2, Nat>, erase(rest, x), y <> erase(rest, x), Nat.is_eq(y, x), no)) : {K.mem(_, m) == K.mem(y <> rest, m) : Bool}
          Equal.cong(Bool, Bool, z => Nat.is_eq(y, m) || z, K.mem(erase(rest, x), m), K.mem(rest, m), ht))

def and_true(b: Bool) -> {b && True{} == b : Bool}:
  match b:
    case True{}: {==}
    case False{}: {==}

def erase_mem(+xs: List<&2, Nat>, +x: Nat, +m: Nat) -> {K.mem(erase(xs, x), m) == K.mem(xs, m) && Bool.not(Nat.is_eq(m, x)) : Bool}:
  L.bool_cases({K.mem(erase(xs, x), m) == K.mem(xs, m) && Bool.not(Nat.is_eq(m, x)) : Bool}, Nat.is_eq(m, x),
    +yes =>
      %Equal.sym(Nat, m, x, N.eq_of_is_eq(m, x, yes)) : {K.mem(erase(xs, x), _) == K.mem(xs, m) && Bool.not(Nat.is_eq(m, x)) : Bool}
      %Equal.sym(Bool, Nat.is_eq(m, x), True{}, yes) : {K.mem(erase(xs, x), x) == K.mem(xs, m) && Bool.not(_) : Bool}
      Equal.trans(Bool, K.mem(erase(xs, x), x), False{}, K.mem(xs, m) && False{}, erase_self(xs, x), Equal.sym(Bool, K.mem(xs, m) && False{}, False{}, L.and_f_r(K.mem(xs, m), False{}, {==}))),
    +no =>
      %Equal.sym(Bool, Nat.is_eq(m, x), False{}, no) : {K.mem(erase(xs, x), m) == K.mem(xs, m) && Bool.not(_) : Bool}
      Equal.trans(Bool, K.mem(erase(xs, x), m), K.mem(xs, m), K.mem(xs, m) && True{}, erase_other(xs, x, m, Equal.trans(Bool, Nat.is_eq(x, m), Nat.is_eq(m, x), False{}, N.is_eq_sym(x, m), no)), Equal.sym(Bool, K.mem(xs, m) && True{}, K.mem(xs, m), and_true(K.mem(xs, m)))))


def erase_absent(xs: List<&2, Nat>, +x: Nat, +h: {K.mem(xs, x) == False{} : Bool}) -> {erase(xs, x) == xs : List<&2, Nat>}:
  match xs:
    case Nil{}: {==}
    case Con{+y, +rest}:
      %Equal.sym(List<&2, Nat>, erase(y <> rest, x), y <> erase(rest, x), L.bpick_f(List<&2, Nat>, erase(rest, x), y <> erase(rest, x), Nat.is_eq(y, x), L.or_f_l(Nat.is_eq(y, x), K.mem(rest, x), h))) : {_ == y <> rest : List<&2, Nat>}
      Equal.cong(List<&2, Nat>, List<&2, Nat>, z => y <> z, erase(rest, x), rest, erase_absent(rest, x, L.or_f_r(Nat.is_eq(y, x), K.mem(rest, x), h)))

def erase_first(xs: List<&2, Nat>, +x: Nat, +h: {Laws.distinct(xs) == True{} : Bool}) -> {erase(xs, x) == K.remove_first(xs, x) : List<&2, Nat>}:
  match xs:
    case Nil{}: {==}
    case Con{+y, +rest}:
      L.bool_cases({erase(y <> rest, x) == K.remove_first(y <> rest, x) : List<&2, Nat>}, Nat.is_eq(y, x),
        +yes =>
          +absent = L.subst(Nat, y, x, z => {K.mem(rest, z) == False{} : Bool}, N.eq_of_is_eq(y, x, yes), L.not_true(K.mem(rest, y), L.and_l(Bool.not(K.mem(rest, y)), Laws.distinct(rest), h)))
          %Equal.sym(Bool, Nat.is_eq(y, x), True{}, yes) : {Bool.pick(List<&2, Nat>, _, erase(rest, x), y <> erase(rest, x)) == K.remove_first(y <> rest, x) : List<&2, Nat>}
          %Equal.sym(List<&2, Nat>, K.remove_first(y <> rest, x), rest, L.pick_t(List<&2, Nat>, rest, y <> K.remove_first(rest, x), Nat.is_eq(y, x), yes)) : {erase(rest, x) == _ : List<&2, Nat>}
          erase_absent(rest, x, absent),
        +no =>
          %Equal.sym(Bool, Nat.is_eq(y, x), False{}, no) : {Bool.pick(List<&2, Nat>, _, erase(rest, x), y <> erase(rest, x)) == K.remove_first(y <> rest, x) : List<&2, Nat>}
          %Equal.sym(List<&2, Nat>, K.remove_first(y <> rest, x), y <> K.remove_first(rest, x), L.pick_f(List<&2, Nat>, rest, y <> K.remove_first(rest, x), Nat.is_eq(y, x), no)) : {y <> erase(rest, x) == _ : List<&2, Nat>}
          Equal.cong(List<&2, Nat>, List<&2, Nat>, z => y <> z, erase(rest, x), K.remove_first(rest, x), erase_first(rest, x, L.and_r(Bool.not(K.mem(rest, y)), Laws.distinct(rest), h))))

def keep_erase_step(c: Bool, d: Bool, +y: Nat, +tail: List<&2, Nat>) -> {Bool.pick(List<&2, Nat>, c && Bool.not(d), y <> tail, tail) == Bool.pick(List<&2, Nat>, c, Bool.pick(List<&2, Nat>, d, tail, y <> tail), tail) : List<&2, Nat>}:
  match c d:
    case True{} True{}: {==}
    case True{} False{}: {==}
    case False{} True{}: {==}
    case False{} False{}: {==}

def complement(c: Bool, +a: List<&2, Nat>, +b: List<&2, Nat>) -> {Bool.pick(List<&2, Nat>, Bool.not(c), a, b) == Bool.pick(List<&2, Nat>, c, b, a) : List<&2, Nat>}:
  match c:
    case True{}: {==}
    case False{}: {==}

def keep_erase(now: List<&2, Nat>, +res: List<&2, Nat>, +x: Nat) -> {Laws.keep_in(now, erase(res, x)) == erase(Laws.keep_in(now, res), x) : List<&2, Nat>}:
  match now:
    case Nil{}: {==}
    case Con{+y, +rest}:
      +tail = Laws.keep_in(rest, res)
      %Equal.sym(Bool, K.mem(erase(res, x), y), K.mem(res, y) && Bool.not(Nat.is_eq(y, x)), erase_mem(res, x, y)) : {Bool.pick(List<&2, Nat>, _, y <> Laws.keep_in(rest, erase(res, x)), Laws.keep_in(rest, erase(res, x))) == erase(Laws.keep_in(y <> rest, res), x) : List<&2, Nat>}
      %Equal.sym(List<&2, Nat>, Laws.keep_in(rest, erase(res, x)), erase(tail, x), keep_erase(rest, res, x)) : {Bool.pick(List<&2, Nat>, K.mem(res, y) && Bool.not(Nat.is_eq(y, x)), y <> _, Laws.keep_in(rest, erase(res, x))) == erase(Laws.keep_in(y <> rest, res), x) : List<&2, Nat>}
      %Equal.sym(List<&2, Nat>, Laws.keep_in(rest, erase(res, x)), erase(tail, x), keep_erase(rest, res, x)) : {Bool.pick(List<&2, Nat>, K.mem(res, y) && Bool.not(Nat.is_eq(y, x)), y <> erase(tail, x), _) == erase(Laws.keep_in(y <> rest, res), x) : List<&2, Nat>}
      L.bool_cases({Bool.pick(List<&2, Nat>, K.mem(res, y) && Bool.not(Nat.is_eq(y, x)), y <> erase(tail, x), erase(tail, x)) == erase(Laws.keep_in(y <> rest, res), x) : List<&2, Nat>}, K.mem(res, y),
        +yes =>
          %Equal.sym(Bool, K.mem(res, y), True{}, yes) : {Bool.pick(List<&2, Nat>, _ && Bool.not(Nat.is_eq(y, x)), y <> erase(tail, x), erase(tail, x)) == erase(Laws.keep_in(y <> rest, res), x) : List<&2, Nat>}
          %Equal.sym(List<&2, Nat>, Laws.keep_in(y <> rest, res), y <> tail, L.bpick_t(List<&2, Nat>, y <> tail, tail, K.mem(res, y), yes)) : {Bool.pick(List<&2, Nat>, Bool.not(Nat.is_eq(y, x)), y <> erase(tail, x), erase(tail, x)) == erase(_, x) : List<&2, Nat>}
          complement(Nat.is_eq(y, x), y <> erase(tail, x), erase(tail, x)),
        +no =>
          %Equal.sym(Bool, K.mem(res, y), False{}, no) : {Bool.pick(List<&2, Nat>, _ && Bool.not(Nat.is_eq(y, x)), y <> erase(tail, x), erase(tail, x)) == erase(Laws.keep_in(y <> rest, res), x) : List<&2, Nat>}
          Equal.cong(List<&2, Nat>, List<&2, Nat>, z => erase(z, x), tail, Laws.keep_in(y <> rest, res), Equal.sym(List<&2, Nat>, Laws.keep_in(y <> rest, res), tail, L.bpick_f(List<&2, Nat>, y <> tail, tail, K.mem(res, y), no))))


def map_pick(-A: Data, -B: Data, -f: A -> B, c: Bool, +a: A, +b: A) -> {f(Bool.pick(A, c, a, b)) == Bool.pick(B, c, f(a), f(b)) : B}:
  match c:
    case True{}: {==}
    case False{}: {==}

def commute(c: Bool, d: Bool, +y: Nat, +tail: List<&2, Nat>) -> {Bool.pick(List<&2, Nat>, d, tail, Bool.pick(List<&2, Nat>, c, tail, y <> tail)) == Bool.pick(List<&2, Nat>, c, tail, Bool.pick(List<&2, Nat>, d, tail, y <> tail)) : List<&2, Nat>}:
  match c d:
    case True{} True{}: {==}
    case True{} False{}: {==}
    case False{} True{}: {==}
    case False{} False{}: {==}

def not_erase(xs: List<&2, Nat>, +now: List<&2, Nat>, +x: Nat) -> {Laws.not_in(erase(xs, x), now) == erase(Laws.not_in(xs, now), x) : List<&2, Nat>}:
  match xs:
    case Nil{}: {==}
    case Con{+y, +rest}:
      +e = erase(rest, x)
      +t = Laws.not_in(rest, now)
      +et = erase(t, x)
      +n = Laws.not_in(e, now)
      +c = K.mem(now, y)
      +d = Nat.is_eq(y, x)
      %Equal.sym(List<&2, Nat>, Laws.not_in(erase(y <> rest, x), now), Bool.pick(List<&2, Nat>, d, n, Bool.pick(List<&2, Nat>, c, n, y <> n)), map_pick(List<&2, Nat>, List<&2, Nat>, z => Laws.not_in(z, now), d, e, y <> e)) : {_ == erase(Laws.not_in(y <> rest, now), x) : List<&2, Nat>}
      %Equal.sym(List<&2, Nat>, erase(Laws.not_in(y <> rest, now), x), Bool.pick(List<&2, Nat>, c, et, Bool.pick(List<&2, Nat>, d, et, y <> et)), map_pick(List<&2, Nat>, List<&2, Nat>, z => erase(z, x), c, t, y <> t)) : {Bool.pick(List<&2, Nat>, d, n, Bool.pick(List<&2, Nat>, c, n, y <> n)) == _ : List<&2, Nat>}
      Equal.trans(List<&2, Nat>, Bool.pick(List<&2, Nat>, d, n, Bool.pick(List<&2, Nat>, c, n, y <> n)), Bool.pick(List<&2, Nat>, d, et, Bool.pick(List<&2, Nat>, c, et, y <> et)), Bool.pick(List<&2, Nat>, c, et, Bool.pick(List<&2, Nat>, d, et, y <> et)), Equal.cong(List<&2, Nat>, List<&2, Nat>, z => Bool.pick(List<&2, Nat>, d, z, Bool.pick(List<&2, Nat>, c, z, y <> z)), n, et, not_erase(rest, now, x)), commute(c, d, y, et))

def erase_append(xs: List<&2, Nat>, +ys: List<&2, Nat>, +x: Nat) -> {erase(List.append(&2, Nat, xs, ys), x) == List.append(&2, Nat, erase(xs, x), erase(ys, x)) : List<&2, Nat>}:
  match xs:
    case Nil{}: {==}
    case Con{+y, +rest}:
      +t = erase(rest, x)
      +e = erase(ys, x)
      %Equal.sym(List<&2, Nat>, erase(List.append(&2, Nat, rest, ys), x), List.append(&2, Nat, t, e), erase_append(rest, ys, x)) : {Bool.pick(List<&2, Nat>, Nat.is_eq(y, x), _, y <> erase(List.append(&2, Nat, rest, ys), x)) == List.append(&2, Nat, erase(y <> rest, x), e) : List<&2, Nat>}
      %Equal.sym(List<&2, Nat>, erase(List.append(&2, Nat, rest, ys), x), List.append(&2, Nat, t, e), erase_append(rest, ys, x)) : {Bool.pick(List<&2, Nat>, Nat.is_eq(y, x), List.append(&2, Nat, t, e), y <> _) == List.append(&2, Nat, erase(y <> rest, x), e) : List<&2, Nat>}
      Equal.sym(List<&2, Nat>, List.append(&2, Nat, erase(y <> rest, x), e), Bool.pick(List<&2, Nat>, Nat.is_eq(y, x), List.append(&2, Nat, t, e), y <> List.append(&2, Nat, t, e)), map_pick(List<&2, Nat>, List<&2, Nat>, z => List.append(&2, Nat, z, e), Nat.is_eq(y, x), t, y <> t))

def nats_of_eq(+xs: List<&2, Nat>, +ys: List<&2, Nat>, +h: {xs == ys : List<&2, Nat>}) -> {K.nats_eq(xs, ys) == True{} : Bool}:
  L.subst(List<&2, Nat>, xs, ys, z => {K.nats_eq(xs, z) == True{} : Bool}, h, E.nats_refl(xs))

def decomposition(+now: List<&2, Nat>, +res: List<&2, Nat>, +h: {Laws.ordered_merge(now, res) == True{} : Bool}) -> {res == List.append(&2, Nat, Laws.keep_in(now, res), Laws.not_in(res, now)) : List<&2, Nat>}:
  E.nats_reflect(res, List.append(&2, Nat, Laws.keep_in(now, res), Laws.not_in(res, now)), L.and_l(K.nats_eq(res, List.append(&2, Nat, Laws.keep_in(now, res), Laws.not_in(res, now))), Laws.distinct(res), h))

def ordered_erase(+now: List<&2, Nat>, +res: List<&2, Nat>, +x: Nat, +h: {Laws.ordered_merge(now, res) == True{} : Bool}) -> {Laws.ordered_merge(now, erase(res, x)) == True{} : Bool}:
  +k = Laws.keep_in(now, res)
  +n = Laws.not_in(res, now)
  +hd = L.and_r(K.nats_eq(res, List.append(&2, Nat, k, n)), Laws.distinct(res), h)
  +heq = erase_first(res, x, hd)
  +distinct = L.subst(List<&2, Nat>, K.remove_first(res, x), erase(res, x), z => {Laws.distinct(z) == True{} : Bool}, Equal.sym(List<&2, Nat>, erase(res, x), K.remove_first(res, x), heq), S.remove(res, x, hd))
  +e1 = Equal.cong(List<&2, Nat>, List<&2, Nat>, z => erase(z, x), res, List.append(&2, Nat, k, n), decomposition(now, res, h))
  +e2 = erase_append(k, n, x)
  +e3 = Equal.cong(List<&2, Nat>, List<&2, Nat>, z => List.append(&2, Nat, z, erase(n, x)), erase(k, x), Laws.keep_in(now, erase(res, x)), Equal.sym(List<&2, Nat>, Laws.keep_in(now, erase(res, x)), erase(k, x), keep_erase(now, res, x)))
  +e4 = Equal.cong(List<&2, Nat>, List<&2, Nat>, z => List.append(&2, Nat, Laws.keep_in(now, erase(res, x)), z), erase(n, x), Laws.not_in(erase(res, x), now), Equal.sym(List<&2, Nat>, Laws.not_in(erase(res, x), now), erase(n, x), not_erase(res, now, x)))
  +all = Equal.trans(List<&2, Nat>, erase(res, x), erase(List.append(&2, Nat, k, n), x), List.append(&2, Nat, Laws.keep_in(now, erase(res, x)), Laws.not_in(erase(res, x), now)), e1, Equal.trans(List<&2, Nat>, erase(List.append(&2, Nat, k, n), x), List.append(&2, Nat, erase(k, x), erase(n, x)), List.append(&2, Nat, Laws.keep_in(now, erase(res, x)), Laws.not_in(erase(res, x), now)), e2, Equal.trans(List<&2, Nat>, List.append(&2, Nat, erase(k, x), erase(n, x)), List.append(&2, Nat, Laws.keep_in(now, erase(res, x)), erase(n, x)), List.append(&2, Nat, Laws.keep_in(now, erase(res, x)), Laws.not_in(erase(res, x), now)), e3, e4)))
  L.and_i(K.nats_eq(erase(res, x), List.append(&2, Nat, Laws.keep_in(now, erase(res, x)), Laws.not_in(erase(res, x), now))), Laws.distinct(erase(res, x)), nats_of_eq(erase(res, x), List.append(&2, Nat, Laws.keep_in(now, erase(res, x)), Laws.not_in(erase(res, x), now)), all), distinct)

def ordered_remove(+now: List<&2, Nat>, +res: List<&2, Nat>, +x: Nat, +h: {Laws.ordered_merge(now, res) == True{} : Bool}) -> {Laws.ordered_merge(now, K.remove_first(res, x)) == True{} : Bool}:
  +hd = L.and_r(K.nats_eq(res, List.append(&2, Nat, Laws.keep_in(now, res), Laws.not_in(res, now))), Laws.distinct(res), h)
  L.subst(List<&2, Nat>, erase(res, x), K.remove_first(res, x), z => {Laws.ordered_merge(now, z) == True{} : Bool}, erase_first(res, x, hd), ordered_erase(now, res, x, h))

def assoc(xs: List<&2, Nat>, +ys: List<&2, Nat>, +zs: List<&2, Nat>) -> {List.append(&2, Nat, List.append(&2, Nat, xs, ys), zs) == List.append(&2, Nat, xs, List.append(&2, Nat, ys, zs)) : List<&2, Nat>}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}: Equal.cong(List<&2, Nat>, List<&2, Nat>, z => x <> z, List.append(&2, Nat, List.append(&2, Nat, rest, ys), zs), List.append(&2, Nat, rest, List.append(&2, Nat, ys, zs)), assoc(rest, ys, zs))

def not_append(xs: List<&2, Nat>, +ys: List<&2, Nat>, +now: List<&2, Nat>) -> {Laws.not_in(List.append(&2, Nat, xs, ys), now) == List.append(&2, Nat, Laws.not_in(xs, now), Laws.not_in(ys, now)) : List<&2, Nat>}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}:
      +t = Laws.not_in(rest, now)
      +y = Laws.not_in(ys, now)
      +c = K.mem(now, x)
      Equal.trans(List<&2, Nat>, Laws.not_in(List.append(&2, Nat, x <> rest, ys), now), Bool.pick(List<&2, Nat>, c, List.append(&2, Nat, t, y), x <> List.append(&2, Nat, t, y)), List.append(&2, Nat, Laws.not_in(x <> rest, now), y), Equal.cong(List<&2, Nat>, List<&2, Nat>, z => Bool.pick(List<&2, Nat>, c, z, x <> z), Laws.not_in(List.append(&2, Nat, rest, ys), now), List.append(&2, Nat, t, y), not_append(rest, ys, now)), Equal.sym(List<&2, Nat>, List.append(&2, Nat, Laws.not_in(x <> rest, now), y), Bool.pick(List<&2, Nat>, c, List.append(&2, Nat, t, y), x <> List.append(&2, Nat, t, y)), map_pick(List<&2, Nat>, List<&2, Nat>, z => List.append(&2, Nat, z, y), c, t, x <> t)))

def keep_append(now: List<&2, Nat>, +res: List<&2, Nat>, +x: Nat, +h: {K.mem(now, x) == False{} : Bool}) -> {Laws.keep_in(now, List.append(&2, Nat, res, [x])) == Laws.keep_in(now, res) : List<&2, Nat>}:
  match now:
    case Nil{}: {==}
    case Con{+y, +rest}:
      +ne = Equal.trans(Bool, Nat.is_eq(x, y), Nat.is_eq(y, x), False{}, N.is_eq_sym(x, y), L.or_f_l(Nat.is_eq(y, x), K.mem(rest, x), h))
      +ht = keep_append(rest, res, x, L.or_f_r(Nat.is_eq(y, x), K.mem(rest, x), h))
      %Equal.sym(Bool, K.mem(List.append(&2, Nat, res, [x]), y), K.mem(res, y), A.append_other(res, x, y, ne)) : {Bool.pick(List<&2, Nat>, _, y <> Laws.keep_in(rest, List.append(&2, Nat, res, [x])), Laws.keep_in(rest, List.append(&2, Nat, res, [x]))) == Laws.keep_in(y <> rest, res) : List<&2, Nat>}
      Equal.cong(List<&2, Nat>, List<&2, Nat>, z => Bool.pick(List<&2, Nat>, K.mem(res, y), y <> z, z), Laws.keep_in(rest, List.append(&2, Nat, res, [x])), Laws.keep_in(rest, res), ht)

def ordered_append(+now: List<&2, Nat>, +res: List<&2, Nat>, +x: Nat, +h: {Laws.ordered_merge(now, res) == True{} : Bool}, +hn: {K.mem(now, x) == False{} : Bool}, +hr: {K.mem(res, x) == False{} : Bool}) -> {Laws.ordered_merge(now, List.append(&2, Nat, res, [x])) == True{} : Bool}:
  +k = Laws.keep_in(now, res)
  +n = Laws.not_in(res, now)
  +next = List.append(&2, Nat, res, [x])
  +nk = Laws.keep_in(now, next)
  +nn = Laws.not_in(next, now)
  +hd = U.distinct_append_one(res, x, L.and_r(K.nats_eq(res, List.append(&2, Nat, k, n)), Laws.distinct(res), h), hr)
  +one = L.bpick_f(List<&2, Nat>, Nil{}, [x], K.mem(now, x), hn)
  +hne = Equal.trans(List<&2, Nat>, nn, List.append(&2, Nat, n, Laws.not_in([x], now)), List.append(&2, Nat, n, [x]), not_append(res, [x], now), Equal.cong(List<&2, Nat>, List<&2, Nat>, z => List.append(&2, Nat, n, z), Laws.not_in([x], now), [x], one))
  +e1 = Equal.cong(List<&2, Nat>, List<&2, Nat>, z => List.append(&2, Nat, z, [x]), res, List.append(&2, Nat, k, n), decomposition(now, res, h))
  +e2 = assoc(k, n, [x])
  +e3 = Equal.cong(List<&2, Nat>, List<&2, Nat>, z => List.append(&2, Nat, z, List.append(&2, Nat, n, [x])), k, nk, Equal.sym(List<&2, Nat>, nk, k, keep_append(now, res, x, hn)))
  +e4 = Equal.cong(List<&2, Nat>, List<&2, Nat>, z => List.append(&2, Nat, nk, z), List.append(&2, Nat, n, [x]), nn, Equal.sym(List<&2, Nat>, nn, List.append(&2, Nat, n, [x]), hne))
  +all = Equal.trans(List<&2, Nat>, next, List.append(&2, Nat, List.append(&2, Nat, k, n), [x]), List.append(&2, Nat, nk, nn), e1, Equal.trans(List<&2, Nat>, List.append(&2, Nat, List.append(&2, Nat, k, n), [x]), List.append(&2, Nat, k, List.append(&2, Nat, n, [x])), List.append(&2, Nat, nk, nn), e2, Equal.trans(List<&2, Nat>, List.append(&2, Nat, k, List.append(&2, Nat, n, [x])), List.append(&2, Nat, nk, List.append(&2, Nat, n, [x])), List.append(&2, Nat, nk, nn), e3, e4)))
  L.and_i(K.nats_eq(next, List.append(&2, Nat, nk, nn)), Laws.distinct(next), nats_of_eq(next, List.append(&2, Nat, nk, nn), all), hd)

def included(xs: List<&2, Nat>, +ys: List<&2, Nat>) -> Bool:
  match xs:
    case Nil{}: True{}
    case Con{+x, rest}: K.mem(ys, x) && included(rest, ys)

def included_cons(xs: List<&2, Nat>, +ys: List<&2, Nat>, +y: Nat, +h: {included(xs, ys) == True{} : Bool}) -> {included(xs, y <> ys) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}: L.and_i(K.mem(y <> ys, x), included(rest, y <> ys), L.or_true_r(Nat.is_eq(y, x), K.mem(ys, x), L.and_l(K.mem(ys, x), included(rest, ys), h)), included_cons(rest, ys, y, L.and_r(K.mem(ys, x), included(rest, ys), h)))

def included_self(xs: List<&2, Nat>) -> {included(xs, xs) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}: L.and_i(K.mem(x <> rest, x), included(rest, x <> rest), L.or_true_l(Nat.is_eq(x, x), K.mem(rest, x), N.is_eq_refl(x)), included_cons(rest, rest, x, included_self(rest)))

def keep_all(xs: List<&2, Nat>, +ys: List<&2, Nat>, +h: {included(xs, ys) == True{} : Bool}) -> {Laws.keep_in(xs, ys) == xs : List<&2, Nat>}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}:
      %Equal.sym(List<&2, Nat>, Laws.keep_in(x <> rest, ys), x <> Laws.keep_in(rest, ys), L.bpick_t(List<&2, Nat>, x <> Laws.keep_in(rest, ys), Laws.keep_in(rest, ys), K.mem(ys, x), L.and_l(K.mem(ys, x), included(rest, ys), h))) : {_ == x <> rest : List<&2, Nat>}
      Equal.cong(List<&2, Nat>, List<&2, Nat>, z => x <> z, Laws.keep_in(rest, ys), rest, keep_all(rest, ys, L.and_r(K.mem(ys, x), included(rest, ys), h)))

def not_all(xs: List<&2, Nat>, +ys: List<&2, Nat>, +h: {included(xs, ys) == True{} : Bool}) -> {Laws.not_in(xs, ys) == Nil{} : List<&2, Nat>}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}:
      %Equal.sym(List<&2, Nat>, Laws.not_in(x <> rest, ys), Laws.not_in(rest, ys), L.bpick_t(List<&2, Nat>, Laws.not_in(rest, ys), x <> Laws.not_in(rest, ys), K.mem(ys, x), L.and_l(K.mem(ys, x), included(rest, ys), h))) : {_ == Nil{} : List<&2, Nat>}
      not_all(rest, ys, L.and_r(K.mem(ys, x), included(rest, ys), h))

def append_nil(xs: List<&2, Nat>) -> {List.append(&2, Nat, xs, Nil{}) == xs : List<&2, Nat>}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}: Equal.cong(List<&2, Nat>, List<&2, Nat>, z => x <> z, List.append(&2, Nat, rest, Nil{}), rest, append_nil(rest))

def ordered_self(+xs: List<&2, Nat>, +h: {Laws.distinct(xs) == True{} : Bool}) -> {Laws.ordered_merge(xs, xs) == True{} : Bool}:
  +k = keep_all(xs, xs, included_self(xs))
  +n = not_all(xs, xs, included_self(xs))
  +tail = Equal.trans(List<&2, Nat>, List.append(&2, Nat, xs, Laws.not_in(xs, xs)), List.append(&2, Nat, xs, Nil{}), xs, Equal.cong(List<&2, Nat>, List<&2, Nat>, z => List.append(&2, Nat, xs, z), Laws.not_in(xs, xs), Nil{}, n), append_nil(xs))
  +eq = Equal.trans(List<&2, Nat>, List.append(&2, Nat, Laws.keep_in(xs, xs), Laws.not_in(xs, xs)), List.append(&2, Nat, xs, Laws.not_in(xs, xs)), xs, Equal.cong(List<&2, Nat>, List<&2, Nat>, z => List.append(&2, Nat, z, Laws.not_in(xs, xs)), Laws.keep_in(xs, xs), xs, k), tail)
  L.and_i(K.nats_eq(xs, List.append(&2, Nat, Laws.keep_in(xs, xs), Laws.not_in(xs, xs))), Laws.distinct(xs), nats_of_eq(xs, List.append(&2, Nat, Laws.keep_in(xs, xs), Laws.not_in(xs, xs)), Equal.sym(List<&2, Nat>, List.append(&2, Nat, Laws.keep_in(xs, xs), Laws.not_in(xs, xs)), xs, eq)), h)

def bool_reflect(a: Bool, b: Bool, +h: {K.bool_eq(a, b) == True{} : Bool}) -> {a == b : Bool}:
  match a b:
    case True{} True{}: {==}
    case False{} False{}: {==}
    case True{} False{}: L.absurd_ft({True{} == False{} : Bool}, h)
    case False{} True{}: L.absurd_ft({False{} == True{} : Bool}, h)

def bool_refl(b: Bool) -> {K.bool_eq(b, b) == True{} : Bool}:
  match b:
    case True{}: {==}
    case False{}: {==}

def untouched(xs: List<&2, Nat>, +now: List<&2, Nat>, +res: List<&2, Nat>) -> Bool:
  match xs:
    case Nil{}: True{}
    case Con{+x, rest}: K.bool_eq(K.mem(res, x), K.mem(now, x)) && untouched(rest, now, res)

def untouched_self(xs: List<&2, Nat>, +now: List<&2, Nat>) -> {untouched(xs, now, now) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}: L.and_i(K.bool_eq(K.mem(now, x), K.mem(now, x)), untouched(rest, now, now), bool_refl(K.mem(now, x)), untouched_self(rest, now))

def untouched_apply(xs: List<&2, Nat>, +now: List<&2, Nat>, +acc: K.SetAcc, +v: K.MVerdict, +x: Nat, +ha: {K.mem(xs, x) == False{} : Bool}, +hu: {untouched(xs, now, A.result(acc)) == True{} : Bool}) -> {untouched(xs, now, A.result(K.set_apply(acc, v, x))) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+m, +rest}:
      +ne = Equal.trans(Bool, Nat.is_eq(x, m), Nat.is_eq(m, x), False{}, N.is_eq_sym(x, m), L.or_f_l(Nat.is_eq(m, x), K.mem(rest, x), ha))
      +eq = A.apply_other(acc, v, x, m, ne)
      +head = Equal.trans(Bool, K.bool_eq(K.mem(A.result(K.set_apply(acc, v, x)), m), K.mem(now, m)), K.bool_eq(K.mem(A.result(acc), m), K.mem(now, m)), True{}, Equal.cong(Bool, Bool, z => K.bool_eq(z, K.mem(now, m)), K.mem(A.result(K.set_apply(acc, v, x)), m), K.mem(A.result(acc), m), eq), L.and_l(K.bool_eq(K.mem(A.result(acc), m), K.mem(now, m)), untouched(rest, now, A.result(acc)), hu))
      L.and_i(K.bool_eq(K.mem(A.result(K.set_apply(acc, v, x)), m), K.mem(now, m)), untouched(rest, now, A.result(K.set_apply(acc, v, x))), head, untouched_apply(rest, now, acc, v, x, L.or_f_r(Nat.is_eq(m, x), K.mem(rest, x), ha), L.and_r(K.bool_eq(K.mem(A.result(acc), m), K.mem(now, m)), untouched(rest, now, A.result(acc)), hu)))

def apply_order(acc: K.SetAcc, v: K.MVerdict, +x: Nat, +now: List<&2, Nat>, +h: {Laws.ordered_merge(now, A.result(acc)) == True{} : Bool}, +hu: {K.mem(A.result(acc), x) == K.mem(now, x) : Bool}) -> {Laws.ordered_merge(now, A.result(K.set_apply(acc, v, x))) == True{} : Bool}:
  match acc v:
    case K.SetAcc{r, c, s} K.MKeep{}: h
    case K.SetAcc{r, c, s} K.MSkip{}: h
    case K.SetAcc{+r, +c, +s} K.MPut{False{}}: S.choose(K.SetAcc, z => {Laws.ordered_merge(now, A.result(z)) == True{} : Bool}, K.mem(r, x), K.SetAcc{K.remove_first(r, x), True{}, s}, K.SetAcc{r, c, s}, ordered_remove(now, r, x, h), h)
    case K.SetAcc{+r, +c, +s} K.MPut{True{}}:
      L.bool_cases({Laws.ordered_merge(now, A.result(K.set_apply(K.SetAcc{r, c, s}, K.MPut{True{}}, x))) == True{} : Bool}, K.mem(r, x),
        +yes =>
          %Equal.sym(K.SetAcc, K.set_apply(K.SetAcc{r, c, s}, K.MPut{True{}}, x), K.SetAcc{r, c, s}, L.bpick_t(K.SetAcc, K.SetAcc{r, c, s}, K.SetAcc{List.append(&2, Nat, r, [x]), True{}, s}, K.mem(r, x), yes)) : {Laws.ordered_merge(now, A.result(_)) == True{} : Bool}
          h,
        +no =>
          +hn = Equal.trans(Bool, K.mem(now, x), K.mem(r, x), False{}, Equal.sym(Bool, K.mem(r, x), K.mem(now, x), hu), no)
          %Equal.sym(K.SetAcc, K.set_apply(K.SetAcc{r, c, s}, K.MPut{True{}}, x), K.SetAcc{List.append(&2, Nat, r, [x]), True{}, s}, L.bpick_f(K.SetAcc, K.SetAcc{r, c, s}, K.SetAcc{List.append(&2, Nat, r, [x]), True{}, s}, K.mem(r, x), no)) : {Laws.ordered_merge(now, A.result(_)) == True{} : Bool}
          ordered_append(now, r, x, h, hn, no))

def go(xs: List<&2, Nat>, +o: K.Origin, +f: Nat, +done: List<&2, K.Entry>, +now: List<&2, Nat>, +acc: K.SetAcc, +hd: {Laws.distinct(xs) == True{} : Bool}, +hu: {untouched(xs, now, A.result(acc)) == True{} : Bool}, +h: {Laws.ordered_merge(now, A.result(acc)) == True{} : Bool}) -> {Laws.ordered_merge(now, A.result(K.set_go(xs, o, f, done, now, acc))) == True{} : Bool}:
  match xs:
    case Nil{}: h
    case Con{+x, +rest}:
      +v = K.member_rule(K.member_hits(done, f, x), o, K.mem(now, x))
      +next = K.set_apply(acc, v, x)
      +taildistinct = L.and_r(Bool.not(K.mem(rest, x)), Laws.distinct(rest), hd)
      +absent = L.not_true(K.mem(rest, x), L.and_l(Bool.not(K.mem(rest, x)), Laws.distinct(rest), hd))
      +tailuntouched = L.and_r(K.bool_eq(K.mem(A.result(acc), x), K.mem(now, x)), untouched(rest, now, A.result(acc)), hu)
      +head = bool_reflect(K.mem(A.result(acc), x), K.mem(now, x), L.and_l(K.bool_eq(K.mem(A.result(acc), x), K.mem(now, x)), untouched(rest, now, A.result(acc)), hu))
      go(rest, o, f, done, now, next, taildistinct, untouched_apply(rest, now, acc, v, x, absent, tailuntouched), apply_order(acc, v, x, now, h, head))

def toggled_distinct(xs: List<&2, Nat>, +b: List<&2, Nat>, +a: List<&2, Nat>, +acc: List<&2, Nat>, +h: {Laws.distinct(acc) == True{} : Bool}) -> {Laws.distinct(K.toggled(xs, b, a, acc)) == True{} : Bool}:
  match xs:
    case Nil{}: h
    case Con{+x, +rest}:
      +next = Bool.pick(List<&2, Nat>, K.bool_eq(K.mem(b, x), K.mem(a, x)), acc, K.snoc_new(acc, x))
      toggled_distinct(rest, b, a, next, S.choose(List<&2, Nat>, z => {Laws.distinct(z) == True{} : Bool}, K.bool_eq(K.mem(b, x), K.mem(a, x)), acc, K.snoc_new(acc, x), h, U.snoc_distinct(acc, x, h)))

def moved_distinct(c: Maybe<&2, K.Change>, +acc: List<&2, Nat>, +h: {Laws.distinct(acc) == True{} : Bool}) -> {Laws.distinct(K.moved_members(c, acc)) == True{} : Bool}:
  match c:
    case None{}: h
    case Some{K.Change{f, +b, +a}}: toggled_distinct(List.append(&2, Nat, K.members(b), K.members(a)), K.members(b), K.members(a), acc, h)

def touched_distinct(es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +acc: List<&2, Nat>, +h: {Laws.distinct(acc) == True{} : Bool}) -> {Laws.distinct(K.touched_members(es, o, f, acc)) == True{} : Bool}:
  match es:
    case Nil{}: h
    case Con{K.Entry{i, +eo, t, k, +cs}, +rest}:
      +next = Bool.pick(List<&2, Nat>, K.origin_eq(eo, o), K.moved_members(K.change_of(cs, f), acc), acc)
      touched_distinct(rest, o, f, next, S.choose(List<&2, Nat>, z => {Laws.distinct(z) == True{} : Bool}, K.origin_eq(eo, o), K.moved_members(K.change_of(cs, f), acc), acc, moved_distinct(K.change_of(cs, f), acc, h), h))

def result_order(+o: K.Origin, +f: Nat, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +now: List<&2, Nat>, +h: {Laws.distinct(now) == True{} : Bool}) -> {Laws.ordered_merge(now, A.result(K.set_go(K.touched_members(oldest, o, f, Nil{}), o, f, done, now, K.SetAcc{now, False{}, False{}}))) == True{} : Bool}:
  +xs = K.touched_members(oldest, o, f, Nil{})
  go(xs, o, f, done, now, K.SetAcc{now, False{}, False{}}, touched_distinct(oldest, o, f, Nil{}, {==}), untouched_self(xs, now), ordered_self(now, h))

def keep_empty(xs: List<&2, Nat>) -> {Laws.keep_in(xs, Nil{}) == Nil{} : List<&2, Nat>}:
  match xs:
    case Nil{}: {==}
    case Con{x, +rest}: keep_empty(rest)

def ordered_empty(+now: List<&2, Nat>) -> {Laws.ordered_merge(now, Nil{}) == True{} : Bool}:
  %Equal.sym(List<&2, Nat>, Laws.keep_in(now, Nil{}), Nil{}, keep_empty(now)) : {K.nats_eq(Nil{}, List.append(&2, Nat, _, Nil{})) && True{} == True{} : Bool}
  {==}

def write_order(ui: List<&2, K.Slot>, +f: Nat, +res: List<&2, Nat>, +now: List<&2, Nat>, +h: {Laws.ordered_merge(now, res) == True{} : Bool}) -> {Laws.ordered_merge(now, K.members(K.lookup(K.set_slot(ui, f, K.Arr{res}), f))) == True{} : Bool}:
  match ui:
    case Nil{}: ordered_empty(now)
    case Con{K.Slot{+g, +v}, +rest}:
      L.bool_cases({Laws.ordered_merge(now, K.members(K.lookup(K.set_slot(K.Slot{g, v} <> rest, f, K.Arr{res}), f))) == True{} : Bool}, Nat.is_eq(f, g),
        +yes =>
          %Equal.sym(List<&2, K.Slot>, K.set_slot(K.Slot{g, v} <> rest, f, K.Arr{res}), K.Slot{g, K.Arr{res}} <> rest, L.pick_t(List<&2, K.Slot>, K.Slot{g, K.Arr{res}} <> rest, K.Slot{g, v} <> K.set_slot(rest, f, K.Arr{res}), Nat.is_eq(f, g), yes)) : {Laws.ordered_merge(now, K.members(K.lookup(_, f))) == True{} : Bool}
          %Equal.sym(K.Value, K.lookup(K.Slot{g, K.Arr{res}} <> rest, f), K.Arr{res}, L.pick_t(K.Value, K.Arr{res}, K.lookup(rest, f), Nat.is_eq(f, g), yes)) : {Laws.ordered_merge(now, K.members(_)) == True{} : Bool}
          h,
        +no =>
          %Equal.sym(List<&2, K.Slot>, K.set_slot(K.Slot{g, v} <> rest, f, K.Arr{res}), K.Slot{g, v} <> K.set_slot(rest, f, K.Arr{res}), L.pick_f(List<&2, K.Slot>, K.Slot{g, K.Arr{res}} <> rest, K.Slot{g, v} <> K.set_slot(rest, f, K.Arr{res}), Nat.is_eq(f, g), no)) : {Laws.ordered_merge(now, K.members(K.lookup(_, f))) == True{} : Bool}
          %Equal.sym(K.Value, K.lookup(K.Slot{g, v} <> K.set_slot(rest, f, K.Arr{res}), f), K.lookup(K.set_slot(rest, f, K.Arr{res}), f), L.pick_f(K.Value, v, K.lookup(K.set_slot(rest, f, K.Arr{res}), f), Nat.is_eq(f, g), no)) : {Laws.ordered_merge(now, K.members(_)) == True{} : Bool}
          write_order(rest, f, res, now, h))

def read(+acc: K.FieldAcc, +ui: List<&2, K.Slot>, +f: Nat) -> Bool:
  Laws.ordered_merge(K.members(K.lookup(ui, f)), K.members(R.read(acc, ui, f)))

def put_order(+p: List<&2, K.Slot>, +ui: List<&2, K.Slot>, +f: Nat, +res: List<&2, Nat>, +h: {Laws.ordered_merge(K.members(K.lookup(ui, f)), res) == True{} : Bool}) -> {Laws.ordered_merge(K.members(K.lookup(ui, f)), K.members(K.lookup(K.apply(K.put_slot(p, f, K.Arr{res}), ui), f))) == True{} : Bool}:
  %Equal.sym(List<&2, K.Slot>, K.apply(K.put_slot(p, f, K.Arr{res}), ui), K.set_slot(K.apply(p, ui), f, K.Arr{res}), R.apply_append(p, [K.Slot{f, K.Arr{res}}], ui)) : {Laws.ordered_merge(K.members(K.lookup(ui, f)), K.members(K.lookup(_, f))) == True{} : Bool}
  write_order(K.apply(p, ui), f, res, K.members(K.lookup(ui, f)), h)

def finish(r: K.SetAcc, acc: K.FieldAcc, +ui: List<&2, K.Slot>, +f: Nat, +hr: {Laws.ordered_merge(K.members(K.lookup(ui, f)), A.result(r)) == True{} : Bool}, +ha: {read(acc, ui, f) == True{} : Bool}) -> {read(K.set_finish(r, f, acc), ui, f) == True{} : Bool}:
  match r acc:
    case K.SetAcc{+res, True{}, s} K.FieldAcc{+p, sk}: put_order(p, ui, f, res, hr)
    case K.SetAcc{res, False{}, s} K.FieldAcc{p, sk}: ha

def self(+o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +f: Nat, +set: {K.mem(sets, f) == True{} : Bool}, +hd: {Laws.distinct(K.members(K.lookup(ui, f))) == True{} : Bool}, +ha: {read(acc, ui, f) == True{} : Bool}) -> {read(K.field_go([f], o, done, oldest, ui, sets, acc), ui, f) == True{} : Bool}:
  +now = K.members(K.lookup(ui, f))
  +r = K.set_go(K.touched_members(oldest, o, f, Nil{}), o, f, done, now, K.SetAcc{now, False{}, False{}})
  +v = K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f))
  %Equal.sym(K.FieldAcc, K.field_go([f], o, done, oldest, ui, sets, acc), K.set_finish(r, f, acc), L.pick_t(K.FieldAcc, K.set_finish(r, f, acc), K.whole_apply(acc, v, f), K.mem(sets, f), set)) : {read(_, ui, f) == True{} : Bool}
  finish(r, acc, ui, f, result_order(o, f, done, oldest, now, hd), ha)

def fields(fs: List<&2, Nat>, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +f: Nat, +set: {K.mem(sets, f) == True{} : Bool}, +hd: {Laws.distinct(K.members(K.lookup(ui, f))) == True{} : Bool}, +ha: {read(acc, ui, f) == True{} : Bool}) -> {read(K.field_go(fs, o, done, oldest, ui, sets, acc), ui, f) == True{} : Bool}:
  match fs:
    case Nil{}: ha
    case Con{+g, +rest}:
      +next = K.field_go([g], o, done, oldest, ui, sets, acc)
      +hn = L.bool_cases({read(next, ui, f) == True{} : Bool}, Nat.is_eq(g, f),
        +yes =>
          %Equal.sym(Nat, g, f, N.eq_of_is_eq(g, f, yes)) : {read(K.field_go([_], o, done, oldest, ui, sets, acc), ui, f) == True{} : Bool}
          self(o, done, oldest, ui, sets, acc, f, set, hd, ha),
        +no =>
          +r = K.set_go(K.touched_members(oldest, o, g, Nil{}), o, g, done, K.members(K.lookup(ui, g)), K.SetAcc{K.members(K.lookup(ui, g)), False{}, False{}})
          +v = K.run_rule(K.field_hits(done, g), o, K.lookup(ui, g))
          +he = R.choice_other(K.mem(sets, g), r, v, acc, ui, g, f, no)
          Equal.trans(Bool, read(next, ui, f), read(acc, ui, f), True{}, Equal.cong(K.Value, Bool, z => Laws.ordered_merge(K.members(K.lookup(ui, f)), K.members(z)), R.read(next, ui, f), R.read(acc, ui, f), he), ha))
      fields(rest, o, done, oldest, ui, sets, next, f, set, hd, hn)

def origin_choice(c: Bool, +acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +clock: Nat, +f: Nat, +ha: {read(acc, ui, f) == True{} : Bool}, +hd: {Laws.distinct(K.members(K.lookup(ui, f))) == True{} : Bool}) -> {Laws.ordered_merge(K.members(K.lookup(ui, f)), K.members(K.lookup(Laws.ui_of(K.origin_session(Bool.pick(Unit -> K.OriginUndo, c, u => K.origin_result(acc, o, done), u => K.OriginUndo{K.Stack{done, undone}, None{}, 0n, 0n, Nil{}})(Unit{}), ui, clock)), f))) == True{} : Bool}:
  match c:
    case True{}:
      %Equal.sym(K.Value, K.lookup(Laws.ui_of(K.origin_session(K.origin_result(acc, o, done), ui, clock)), f), R.read(acc, ui, f), R.result_read(acc, o, done, ui, clock, f)) : {Laws.ordered_merge(K.members(K.lookup(ui, f)), K.members(_)) == True{} : Bool}
      ha
    case False{}: ordered_self(K.members(K.lookup(ui, f)), hd)

def origin(+done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +o: K.Origin, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +clock: Nat, +f: Nat, +set: {K.mem(sets, f) == True{} : Bool}, +hd: {Laws.distinct(K.members(K.lookup(ui, f))) == True{} : Bool}) -> {Laws.ordered_merge(K.members(K.lookup(ui, f)), K.members(K.lookup(Laws.ui_of(K.origin_session(K.undo_origin(K.Stack{done, undone}, o, ui, sets), ui, clock)), f))) == True{} : Bool}:
  +oldest = List.reverse(&2, K.Entry, done)
  +fs = K.origin_fields(oldest, o, Nil{})
  +acc = K.field_go(fs, o, done, oldest, ui, sets, K.FieldAcc{Nil{}, Nil{}})
  origin_choice(K.has_origin(done, o), acc, o, done, undone, ui, clock, f, fields(fs, o, done, oldest, ui, sets, K.FieldAcc{Nil{}, Nil{}}, f, set, hd, ordered_self(K.members(K.lookup(ui, f)), hd)), hd)

def session(s: K.Session, +o: K.Origin, +sets: List<&2, Nat>, +f: Nat, +set: {K.mem(sets, f) == True{} : Bool}, +h: {S.good(s, sets) == True{} : Bool}) -> {Laws.ordered_merge(K.members(K.lookup(Laws.ui_of(s), f)), K.members(K.lookup(Laws.ui_of(K.step_session(s, K.UndoBy{o, sets}, 0n)), f))) == True{} : Bool}:
  match s:
    case K.Session{+ui, K.Stack{+done, +undone}, +clock}:
      +hv = S.lookup(ui, sets, f, L.and_l(Laws.slots_ok(ui, sets), S.stack(K.Stack{done, undone}, sets), h))
      origin(done, undone, o, ui, sets, clock, f, set, S.members(K.lookup(ui, f), sets, f, set, hv))
