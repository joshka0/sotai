import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./lists2.bend as M
import ./sets.bend as T
import ./card.bend as C
import ./sched4.bend as F

def has_rev_go(+xs: List<&2, Nat>, +acc: List<&2, Nat>, +x: Nat) -> {K.has(List.reverse.go(&2, Nat, xs, acc), x) == K.has(xs, x) || K.has(acc, x) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      N.eq_dec({K.has(List.reverse.go(&2, Nat, h <> t, acc), x) == K.has(h <> t, x) || K.has(acc, x) : Bool}, h, x,
        +y => Equal.trans(Bool, K.has(List.reverse.go(&2, Nat, t, h <> acc), x), True{}, K.has(h <> t, x) || K.has(acc, x),
          Equal.trans(Bool, K.has(List.reverse.go(&2, Nat, t, h <> acc), x), K.has(t, x) || K.has(h <> acc, x), True{}, has_rev_go(t, h <> acc, x), L.or_true_r(K.has(t, x), K.has(h <> acc, x), S.has_here(h, acc, x, y))),
          Equal.sym(Bool, K.has(h <> t, x) || K.has(acc, x), True{}, L.or_true_l(K.has(h <> t, x), K.has(acc, x), S.has_here(h, t, x, y)))),
        +n => Equal.trans(Bool, K.has(List.reverse.go(&2, Nat, t, h <> acc), x), K.has(t, x) || K.has(h <> acc, x), K.has(h <> t, x) || K.has(acc, x), has_rev_go(t, h <> acc, x),
          Equal.trans(Bool, K.has(t, x) || K.has(h <> acc, x), K.has(t, x) || K.has(acc, x), K.has(h <> t, x) || K.has(acc, x),
            Equal.cong(Bool, Bool, w => K.has(t, x) || w, K.has(h <> acc, x), K.has(acc, x), S.has_skip(h, acc, x, n)),
            Equal.cong(Bool, Bool, w => w || K.has(acc, x), K.has(t, x), K.has(h <> t, x), Equal.sym(Bool, K.has(h <> t, x), K.has(t, x), S.has_skip(h, t, x, n))))))

def or_false(a: Bool) -> {a || False{} == a : Bool}:
  match a:
    case True{}:
      {==}
    case False{}:
      {==}

def has_rev(+xs: List<&2, Nat>, +x: Nat) -> {K.has(List.reverse(&2, Nat, xs), x) == K.has(xs, x) : Bool}:
  Equal.trans(Bool, K.has(List.reverse(&2, Nat, xs), x), K.has(xs, x) || K.has(Nil{}, x), K.has(xs, x), has_rev_go(xs, Nil{}, x), or_false(K.has(xs, x)))

def sub_to_rev(+l: List<&2, Nat>, +ys: List<&2, Nat>, +s: {K.subset(l, ys) == True{} : Bool}) -> {K.subset(l, List.reverse(&2, Nat, ys)) == True{} : Bool}:
  match l:
    case Nil{}:
      {==}
    case +x <> +t:
      T.sub_cons(x, t, List.reverse(&2, Nat, ys), L.subst(Bool, K.has(ys, x), K.has(List.reverse(&2, Nat, ys), x), w => {w == True{} : Bool}, Equal.sym(Bool, K.has(List.reverse(&2, Nat, ys), x), K.has(ys, x), has_rev(ys, x)), L.and_l(K.has(ys, x), K.subset(t, ys), s)), sub_to_rev(t, ys, L.and_r(K.has(ys, x), K.subset(t, ys), s)))

def sub_from_rev(+l: List<&2, Nat>, +ys: List<&2, Nat>, +s: {K.subset(l, List.reverse(&2, Nat, ys)) == True{} : Bool}) -> {K.subset(l, ys) == True{} : Bool}:
  match l:
    case Nil{}:
      {==}
    case +x <> +t:
      T.sub_cons(x, t, ys, L.subst(Bool, K.has(List.reverse(&2, Nat, ys), x), K.has(ys, x), w => {w == True{} : Bool}, has_rev(ys, x), L.and_l(K.has(List.reverse(&2, Nat, ys), x), K.subset(t, List.reverse(&2, Nat, ys)), s)), sub_from_rev(t, ys, L.and_r(K.has(List.reverse(&2, Nat, ys), x), K.subset(t, List.reverse(&2, Nat, ys)), s)))

def disj(+xs: List<&2, Nat>, +acc: List<&2, Nat>) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case +h <> +t:
      Bool.not(K.has(acc, h)) && disj(t, acc)

def disj_nil(+xs: List<&2, Nat>) -> {disj(xs, Nil{}) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      disj_nil(t)

def disj_cons(+t: List<&2, Nat>, +h: Nat, +acc: List<&2, Nat>, +nm: {K.has(t, h) == False{} : Bool}, +d: {disj(t, acc) == True{} : Bool}) -> {disj(t, h <> acc) == True{} : Bool}:
  match t:
    case Nil{}:
      {==}
    case +x <> +t2:
      L.and_i(Bool.not(K.has(h <> acc, x)), disj(t2, h <> acc),
        L.not_false(K.has(h <> acc, x), Equal.trans(Bool, K.has(h <> acc, x), K.has(acc, x), False{}, S.has_skip(h, acc, x, L.subst(Bool, Nat.is_eq(x, h), Nat.is_eq(h, x), w => {w == False{} : Bool}, N.is_eq_sym(x, h), C.not_has_head(x, t2, h, nm))), L.not_true(K.has(acc, x), L.and_l(Bool.not(K.has(acc, x)), disj(t2, acc), d)))),
        disj_cons(t2, h, acc, C.not_has_tail(x, t2, h, nm), L.and_r(Bool.not(K.has(acc, x)), disj(t2, acc), d)))

def ug(+xs: List<&2, Nat>, +acc: List<&2, Nat>, +u: {K.unique(xs) == True{} : Bool}, +ua: {K.unique(acc) == True{} : Bool}, +d: {disj(xs, acc) == True{} : Bool}) -> {K.unique(List.reverse.go(&2, Nat, xs, acc)) == True{} : Bool}:
  match xs:
    case Nil{}:
      ua
    case +h <> +t:
      ug(t, h <> acc, C.unique_tail(h, t, u), C.unique_cons(h, acc, L.not_true(K.has(acc, h), L.and_l(Bool.not(K.has(acc, h)), disj(t, acc), d)), ua), disj_cons(t, h, acc, C.unique_head(h, t, u), L.and_r(Bool.not(K.has(acc, h)), disj(t, acc), d)))

def unique_rev(+xs: List<&2, Nat>, +u: {K.unique(xs) == True{} : Bool}) -> {K.unique(List.reverse(&2, Nat, xs)) == True{} : Bool}:
  ug(xs, Nil{}, u, {==}, disj_nil(xs))

def rev_go_append(-A: Data, +xs: List<&2, A>, +ys: List<&2, A>, +acc: List<&2, A>) -> {List.reverse.go(&2, A, List.append(&2, A, xs, ys), acc) == List.reverse.go(&2, A, ys, List.reverse.go(&2, A, xs, acc)) : List<&2, A>}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      rev_go_append(A, t, ys, h <> acc)

def rev_rev(-A: Data, +xs: List<&2, A>) -> {List.reverse(&2, A, List.reverse(&2, A, xs)) == xs : List<&2, A>}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      Equal.trans(List<&2, A>, List.reverse(&2, A, List.reverse(&2, A, h <> t)), h <> List.reverse(&2, A, List.reverse(&2, A, t)), h <> t,
        Equal.trans(List<&2, A>, List.reverse(&2, A, List.reverse(&2, A, h <> t)), List.reverse.go(&2, A, List.append(&2, A, List.reverse.go(&2, A, t, Nil{}), [h]), Nil{}), h <> List.reverse(&2, A, List.reverse(&2, A, t)),
          Equal.cong(List<&2, A>, List<&2, A>, w => List.reverse.go(&2, A, w, Nil{}), List.reverse.go(&2, A, t, [h]), List.append(&2, A, List.reverse.go(&2, A, t, Nil{}), [h]), M.rev_go(A, t, [h])),
          rev_go_append(A, List.reverse.go(&2, A, t, Nil{}), [h], Nil{})),
        Equal.cong(List<&2, A>, List<&2, A>, w => h <> w, List.reverse(&2, A, List.reverse(&2, A, t)), t, rev_rev(A, t)))
