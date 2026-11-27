import Base
import ../Kernel.bend as K
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S

def sub_cons(+h: Nat, +t: List<&2, Nat>, +ys: List<&2, Nat>, +a: {K.has(ys, h) == True{} : Bool}, +b: {K.subset(t, ys) == True{} : Bool}) -> {K.subset(h <> t, ys) == True{} : Bool}:
  L.and_i(K.has(ys, h), K.subset(t, ys), a, b)

def subset_cons_r(+xs: List<&2, Nat>, +ys: List<&2, Nat>, +y: Nat, +s: {K.subset(xs, ys) == True{} : Bool}) -> {K.subset(xs, y <> ys) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      sub_cons(h, t, y <> ys, S.has_there(y, ys, h, L.and_l(K.has(ys, h), K.subset(t, ys), s)), subset_cons_r(t, ys, y, L.and_r(K.has(ys, h), K.subset(t, ys), s)))

def subset_refl(+xs: List<&2, Nat>) -> {K.subset(xs, xs) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      sub_cons(h, t, h <> t, S.has_here(h, t, h, N.is_eq_refl(h)), subset_cons_r(t, t, h, subset_refl(t)))

def subset_trans(+xs: List<&2, Nat>, +ys: List<&2, Nat>, +zs: List<&2, Nat>, +a: {K.subset(xs, ys) == True{} : Bool}, +b: {K.subset(ys, zs) == True{} : Bool}) -> {K.subset(xs, zs) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      sub_cons(h, t, zs, S.subset_has(ys, zs, h, b, L.and_l(K.has(ys, h), K.subset(t, ys), a)), subset_trans(t, ys, zs, L.and_r(K.has(ys, h), K.subset(t, ys), a), b))

def del(ys: List<&2, Nat>, +x: Nat) -> List<&2, Nat>:
  match ys:
    case Nil{}:
      Nil{}
    case +h <> +t:
      Bool.pick(Unit -> List<&2, Nat>, Nat.is_eq(h, x), u => t, u => h <> del(t, x))(Unit{})

def len_del_t(+h: Nat, +t: List<&2, Nat>, +x: Nat, c: Bool, +e: {c == True{} : Bool}) -> {Bool.pick(Unit -> List<&2, Nat>, c, u => t, u => h <> del(t, x))(Unit{}) == t : List<&2, Nat>}:
  match c:
    case True{}:
      {==}
    case False{}:
      L.absurd_ft({Bool.pick(Unit -> List<&2, Nat>, False{}, u => t, u => h <> del(t, x))(Unit{}) == t : List<&2, Nat>}, e)

def del_here(+h: Nat, +t: List<&2, Nat>, +x: Nat, +e: {Nat.is_eq(h, x) == True{} : Bool}) -> {del(h <> t, x) == t : List<&2, Nat>}:
  len_del_t(h, t, x, Nat.is_eq(h, x), e)

def del_skip_c(+h: Nat, +t: List<&2, Nat>, +x: Nat, c: Bool, +e: {c == False{} : Bool}) -> {Bool.pick(Unit -> List<&2, Nat>, c, u => t, u => h <> del(t, x))(Unit{}) == h <> del(t, x) : List<&2, Nat>}:
  match c:
    case True{}:
      L.absurd({Bool.pick(Unit -> List<&2, Nat>, True{}, u => t, u => h <> del(t, x))(Unit{}) == h <> del(t, x) : List<&2, Nat>}, e)
    case False{}:
      {==}

def del_skip(+h: Nat, +t: List<&2, Nat>, +x: Nat, +e: {Nat.is_eq(h, x) == False{} : Bool}) -> {del(h <> t, x) == h <> del(t, x) : List<&2, Nat>}:
  del_skip_c(h, t, x, Nat.is_eq(h, x), e)

def len_del_here(+h: Nat, +t: List<&2, Nat>, +x: Nat, +y: {Nat.is_eq(h, x) == True{} : Bool}) -> {List.length(&2, Nat, h <> t) == 1n+List.length(&2, Nat, del(h <> t, x)) : Nat}:
  %Equal.sym(List<&2, Nat>, del(h <> t, x), t, del_here(h, t, x, y)) : {List.length(&2, Nat, h <> t) == 1n+List.length(&2, Nat, _) : Nat}
  {==}

def len_del_skip(+h: Nat, +t: List<&2, Nat>, +x: Nat, +n: {Nat.is_eq(h, x) == False{} : Bool}, +ih: {List.length(&2, Nat, t) == 1n+List.length(&2, Nat, del(t, x)) : Nat}) -> {List.length(&2, Nat, h <> t) == 1n+List.length(&2, Nat, del(h <> t, x)) : Nat}:
  %Equal.sym(List<&2, Nat>, del(h <> t, x), h <> del(t, x), del_skip(h, t, x, n)) : {List.length(&2, Nat, h <> t) == 1n+List.length(&2, Nat, _) : Nat}
  %ih : {1n+List.length(&2, Nat, t) == 1n+_ : Nat}
  {==}

def len_del(+ys: List<&2, Nat>, +x: Nat, +e: {K.has(ys, x) == True{} : Bool}) -> {List.length(&2, Nat, ys) == 1n+List.length(&2, Nat, del(ys, x)) : Nat}:
  match ys:
    case Nil{}:
      L.absurd_ft({List.length(&2, Nat, Nil{}) == 1n+List.length(&2, Nat, del(Nil{}, x)) : Nat}, e)
    case +h <> +t:
      N.eq_dec({List.length(&2, Nat, h <> t) == 1n+List.length(&2, Nat, del(h <> t, x)) : Nat}, h, x, +y => len_del_here(h, t, x, y), +n => len_del_skip(h, t, x, n, len_del(t, x, Equal.trans(Bool, K.has(t, x), K.has(h <> t, x), True{}, Equal.sym(Bool, K.has(h <> t, x), K.has(t, x), S.has_skip(h, t, x, n)), e))))

def hx_clash(+h: Nat, +x: Nat, +y: Nat, +yes: {Nat.is_eq(h, x) == True{} : Bool}, +hy: {Nat.is_eq(h, y) == True{} : Bool}, +n: {Nat.is_eq(y, x) == False{} : Bool}) -> {True{} == False{} : Bool}:
  L.clash({True{} == False{} : Bool}, Nat.is_eq(y, x), L.subst(Nat, h, y, w => {Nat.is_eq(w, x) == True{} : Bool}, N.eq_of_is_eq(h, y, hy), yes), n)

def has_del_head(+h: Nat, +t: List<&2, Nat>, +x: Nat, +y: Nat, +hy: {Nat.is_eq(h, y) == True{} : Bool}, +n: {Nat.is_eq(y, x) == False{} : Bool}) -> {K.has(del(h <> t, x), y) == True{} : Bool}:
  N.eq_dec({K.has(del(h <> t, x), y) == True{} : Bool}, h, x,
    +yes => L.absurd({K.has(del(h <> t, x), y) == True{} : Bool}, hx_clash(h, x, y, yes, hy, n)),
    +no => L.subst(List<&2, Nat>, h <> del(t, x), del(h <> t, x), w => {K.has(w, y) == True{} : Bool}, Equal.sym(List<&2, Nat>, del(h <> t, x), h <> del(t, x), del_skip(h, t, x, no)), S.has_here(h, del(t, x), y, hy)))

def has_del_tail(+h: Nat, +t: List<&2, Nat>, +x: Nat, +y: Nat, +r: {K.has(t, y) == True{} : Bool}, +ih: {K.has(del(t, x), y) == True{} : Bool}) -> {K.has(del(h <> t, x), y) == True{} : Bool}:
  N.eq_dec({K.has(del(h <> t, x), y) == True{} : Bool}, h, x,
    +yes => L.subst(List<&2, Nat>, t, del(h <> t, x), w => {K.has(w, y) == True{} : Bool}, Equal.sym(List<&2, Nat>, del(h <> t, x), t, del_here(h, t, x, yes)), r),
    +no => L.subst(List<&2, Nat>, h <> del(t, x), del(h <> t, x), w => {K.has(w, y) == True{} : Bool}, Equal.sym(List<&2, Nat>, del(h <> t, x), h <> del(t, x), del_skip(h, t, x, no)), S.has_there(h, del(t, x), y, ih)))

def has_del(+ys: List<&2, Nat>, +x: Nat, +y: Nat, +e: {K.has(ys, y) == True{} : Bool}, +n: {Nat.is_eq(y, x) == False{} : Bool}) -> {K.has(del(ys, x), y) == True{} : Bool}:
  match ys:
    case Nil{}:
      L.absurd_ft({K.has(del(Nil{}, x), y) == True{} : Bool}, e)
    case +h <> +t:
      S.has_split({K.has(del(h <> t, x), y) == True{} : Bool}, h, t, y, e,
        +hy => has_del_head(h, t, x, y, hy, n),
        +r => has_del_tail(h, t, x, y, r, has_del(t, x, y, r, n)))
