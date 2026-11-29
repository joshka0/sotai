import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/delegation.bend as D
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./has.bend as H
import ./proj.bend as P
import ./inv-users-new.bend as UN

def zcodes() -> List<&2, Nat>:
  [2n]

def aok(h: T.Fact) -> Bool:
  match h:
    case T.Fact{r, o, s, v}:
      Nat.is_eq(s, 0n) && Nat.is_eq(v, 0n)

def alla(xs: List<&2, T.Fact>) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case h <> t:
      aok(h) && alla(t)

# The admin invariant: an active admin exists and admin facts carry no fields.
def IA(+xs: List<&2, T.Fact>) -> Bool:
  S.has_admin(xs, xs) && alla(P.proj(zcodes(), xs))

def aok_at(+h: T.Fact, +x: T.Fact, e: {aok(h) == True{} : Bool}, he: {F.fact_eq(h, x) == True{} : Bool}) -> {aok(x) == True{} : Bool}:
  %FL.fact_eq_eq(h, x, he) : {aok(_) == True{} : Bool}
  e

def alla_mem(xs: List<&2, T.Fact>, +x: T.Fact, e: {alla(xs) == True{} : Bool}, m: {F.has(xs, x) == True{} : Bool}) -> {aok(x) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({aok(x) == True{} : Bool}, m)
    case +h <> +t:
      +e2 = e
      FL.or_elim(F.fact_eq(h, x), F.has(t, x), {aok(x) == True{} : Bool}, m, he => aok_at(h, x, L.and_l(aok(h), alla(t), e2), he), hr => alla_mem(t, x, L.and_r(aok(h), alla(t), e2), hr))

def adm_fact(+r: T.Relation, -o: Nat, -s: Nat, -v: Nat, e: {F.same_relation(r, T.Admin{}) == True{} : Bool}) -> {P.in_fact(zcodes(), T.Fact{r, o, s, v}) == True{} : Bool}:
  %Equal.sym(T.Relation, r, T.Admin{}, FL.code_inj(r, T.Admin{}, N.eq_of_is_eq(F.relation_code(r), F.relation_code(T.Admin{}), e))) : {P.in_fact(zcodes(), T.Fact{_, o, s, v}) == True{} : Bool}
  {==}


def adm_zero(+xs: List<&2, T.Fact>, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, z: {alla(P.proj(zcodes(), xs)) == True{} : Bool}, +m: {F.has(xs, T.Fact{r, o, s, v}) == True{} : Bool}, +ea: {F.same_relation(r, T.Admin{}) == True{} : Bool}) -> {F.has(xs, T.Fact{T.Admin{}, o, 0n, 0n}) == True{} : Bool}:
  +x : T.Fact = T.Fact{r, o, s, v}
  +mp = Equal.sym(Bool, F.has(P.proj(zcodes(), xs), x), F.has(xs, x) && P.in_fact(zcodes(), x), P.has_proj(zcodes(), xs, x))
  +zz = alla_mem(P.proj(zcodes(), xs), T.Fact{r, o, s, v}, z, %mp : {_ == True{} : Bool}
    Ox.and_true(F.has(xs, T.Fact{r, o, s, v}), P.in_fact(zcodes(), T.Fact{r, o, s, v}), m, adm_fact(r, o, s, v, ea)))
  %FL.code_inj(r, T.Admin{}, N.eq_of_is_eq(F.relation_code(r), F.relation_code(T.Admin{}), ea)) : {F.has(xs, T.Fact{_, o, 0n, 0n}) == True{} : Bool}
  %N.eq_of_is_eq(s, 0n, L.and_l(Nat.is_eq(s, 0n), Nat.is_eq(v, 0n), zz)) : {F.has(xs, T.Fact{r, o, _, 0n}) == True{} : Bool}
  %N.eq_of_is_eq(v, 0n, L.and_r(Nat.is_eq(s, 0n), Nat.is_eq(v, 0n), zz)) : {F.has(xs, T.Fact{r, o, s, _}) == True{} : Bool}
  m

def isadm(h: T.Fact) -> Bool:
  match h:
    case T.Fact{r, o, s, v}:
      F.same_relation(r, T.Admin{})

def aobj(h: T.Fact) -> Nat:
  match h:
    case T.Fact{r, o, s, v}:
      o

def AW(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>) -> Type:
  &h: T.Fact -> {F.has(scan, h) == True{} : Bool} & {isadm(h) && Sub.active(xs, aobj(h)) == True{} : Bool}

def aw_tail(+h0: T.Fact, +t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, w: AW(t, xs)) -> AW(h0 <> t, xs):
  match w:
    case (+h, p):
      match p:
        case (m, a):
          (h, (L.or_true_r2(F.fact_eq(h0, h), F.has(t, h), m), a))

# An existing active admin can be named.
def ha_wit(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, e: {S.has_admin(scan, xs) == True{} : Bool}) -> AW(scan, xs):
  match scan:
    case Nil{}:
      L.absurd_ft(AW(Nil{}, xs), e)
    case T.Fact{+r, +o, +s, +v} <> +t:
      FL.or_elim(Nat.is_eq(F.relation_code(r), F.relation_code(T.Admin{})) && Sub.active(xs, o), S.has_admin(t, xs), AW(T.Fact{r, o, s, v} <> t, xs), e, h1 => (T.Fact{r, o, s, v}, (UN.has_head(T.Fact{r, o, s, v}, t), h1)), h2 => aw_tail(T.Fact{r, o, s, v}, t, xs, ha_wit(t, xs, h2)))

def OW(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat) -> Type:
  &h: T.Fact -> {F.has(scan, h) == True{} : Bool} & {isadm(h) && Nat.is_ne(aobj(h), u) && Sub.active(xs, aobj(h)) == True{} : Bool}

def ow_tail(+h0: T.Fact, +t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, w: OW(t, xs, u)) -> OW(h0 <> t, xs, u):
  match w:
    case (+h, p):
      match p:
        case (m, a):
          (h, (L.or_true_r2(F.fact_eq(h0, h), F.has(t, h), m), a))

def oa_wit(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, e: {D.other_admin(scan, xs, u) == True{} : Bool}) -> OW(scan, xs, u):
  match scan:
    case Nil{}:
      L.absurd_ft(OW(Nil{}, xs, u), e)
    case T.Fact{+r, +o, +s, +v} <> +t:
      FL.or_elim(F.same_relation(r, T.Admin{}) && Nat.is_ne(o, u) && Sub.active(xs, o), D.other_admin(t, xs, u), OW(T.Fact{r, o, s, v} <> t, xs, u), e, h1 => (T.Fact{r, o, s, v}, (UN.has_head(T.Fact{r, o, s, v}, t), h1)), h2 => ow_tail(T.Fact{r, o, s, v}, t, xs, u, oa_wit(t, xs, u, h2)))

def ha_hit(+h: T.Fact, +t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +w: Nat, a: {Sub.active(xs, w) == True{} : Bool}, he: {F.fact_eq(h, T.Fact{T.Admin{}, w, 0n, 0n}) == True{} : Bool}) -> {S.has_admin(h <> t, xs) == True{} : Bool}:
  %Equal.sym(T.Fact, h, T.Fact{T.Admin{}, w, 0n, 0n}, FL.fact_eq_eq(h, T.Fact{T.Admin{}, w, 0n, 0n}, he)) : {S.has_admin(_ <> t, xs) == True{} : Bool}
  L.or_true_l(Nat.is_eq(F.relation_code(T.Admin{}), F.relation_code(T.Admin{})) && Sub.active(xs, w), S.has_admin(t, xs), a)

# An admin flag held by an active user gives an active admin.
def ha_intro(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +w: Nat, m: {F.has(scan, T.Fact{T.Admin{}, w, 0n, 0n}) == True{} : Bool}, +a: {Sub.active(xs, w) == True{} : Bool}) -> {S.has_admin(scan, xs) == True{} : Bool}:
  match scan:
    case Nil{}:
      L.absurd_ft({False{} == True{} : Bool}, m)
    case T.Fact{+r, +o, +s, +v} <> +t:
      FL.or_elim(F.fact_eq(T.Fact{r, o, s, v}, T.Fact{T.Admin{}, w, 0n, 0n}), F.has(t, T.Fact{T.Admin{}, w, 0n, 0n}), {S.has_admin(T.Fact{r, o, s, v} <> t, xs) == True{} : Bool}, m, he => ha_hit(T.Fact{r, o, s, v}, t, xs, w, a, he), hr => L.or_true_r2(Nat.is_eq(F.relation_code(r), F.relation_code(T.Admin{})) && Sub.active(xs, o), S.has_admin(t, xs), ha_intro(t, xs, w, hr, a)))
