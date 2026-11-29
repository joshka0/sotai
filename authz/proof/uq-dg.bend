import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ni-lib2.bend as NL2
import ./uq-lib.bend as U
import ./uq-ops.bend as UO

def sko(b: Bool, +cs: List<&2, Nat>, +c1: Nat, +c2: Nat, -x2: Bool, -x3: Bool, eb: {Nat.is_eq(c1, c2) == b : Bool}, nf: {Sub.nat_member(cs, c1) == False{} : Bool}, hx: {Sub.nat_member(cs, c2) == True{} : Bool}) -> {Bool.not(b && x2 && x3) == True{} : Bool}:
  match b:
    case True{}:
      L.clash({Bool.not(True{} && x2 && x3) == True{} : Bool}, Sub.nat_member(cs, c1), NL2.nm_t(cs, c1, c2, N.eq_of_is_eq(c1, c2, eb), hx), nf)
    case False{}:
      {==}

# A fact outside the listed relations never shares a key with one inside.
def sk_out(+w: Bool, +cs: List<&2, Nat>, f: T.Fact, x: T.Fact, nf: {P.in_fact(cs, f) == False{} : Bool}, hx: {P.in_fact(cs, x) == True{} : Bool}) -> {Bool.not(U.sk(w, f, x)) == True{} : Bool}:
  match f x:
    case T.Fact{+r, +o, +s, +v} T.Fact{+r2, +o2, +s2, +v2}:
      sko(Nat.is_eq(F.relation_code(r), F.relation_code(r2)), cs, F.relation_code(r), F.relation_code(r2), Nat.is_eq(o, o2), Bool.not(w) || Nat.is_eq(s, s2), {==}, nf, hx)

def om2(IN: Bool, a: Bool, b: Bool, e: {Bool.not(IN) || a == True{} : Bool}, f: {IN == True{} : Bool} -> {a == True{} : Bool} -> {b == True{} : Bool}) -> {Bool.not(IN) || b == True{} : Bool}:
  match IN:
    case True{}:
      f({==}, e)
    case False{}:
      {==}

def nk_dg(+w: Bool, +cs: List<&2, Nat>, xs: List<&2, T.Fact>, +g: Nat, +x: T.Fact, +hx: {P.in_fact(cs, x) == True{} : Bool}, +n31: {Sub.nat_member(cs, 31n) == False{} : Bool}, e: {U.nk(w, xs, x) == True{} : Bool}) -> {U.nk(w, M.delete_group(xs, g), x) == True{} : Bool}:
  match xs:
    case Nil{}:
      Ox.and_true(Bool.not(U.sk(w, T.Fact{T.GroupDeleted{}, g, 0n, 0n}, x)), True{}, sk_out(w, cs, T.Fact{T.GroupDeleted{}, g, 0n, 0n}, x, n31, hx), {==})
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      U.nk_fp(w, T.Fact{r, o, u, v}, M.delete_group(t, g), Bool.not(((F.same_relation(r, T.LocalGroup{}) || F.same_relation(r, T.SyncedGroup{}) || F.same_relation(r, T.GroupManager{}) || F.same_relation(r, T.CreatorGroup{}) || F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.MemberGroup{})) && Nat.is_eq(o, g)) || ((F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.MemberGroup{})) && Nat.is_eq(u, g))), x, L.and_l(Bool.not(U.sk(w, T.Fact{r, o, u, v}, x)), U.nk(w, t, x), e2), nk_dg(w, cs, t, g, x, hx, n31, L.and_r(Bool.not(U.sk(w, T.Fact{r, o, u, v}, x)), U.nk(w, t, x), e2)))

def uq_dg(+w: Bool, +cs: List<&2, Nat>, xs: List<&2, T.Fact>, +g: Nat, +n31: {Sub.nat_member(cs, 31n) == False{} : Bool}, e: {U.uq(w, cs, xs) == True{} : Bool}) -> {U.uq(w, cs, M.delete_group(xs, g)) == True{} : Bool}:
  match xs:
    case Nil{}:
      UO.uq_out(w, cs, T.Fact{T.GroupDeleted{}, g, 0n, 0n}, Nil{}, n31, {==})
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      U.uq_fp(w, cs, T.Fact{r, o, u, v}, M.delete_group(t, g), Bool.not(((F.same_relation(r, T.LocalGroup{}) || F.same_relation(r, T.SyncedGroup{}) || F.same_relation(r, T.GroupManager{}) || F.same_relation(r, T.CreatorGroup{}) || F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.MemberGroup{})) && Nat.is_eq(o, g)) || ((F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.MemberGroup{})) && Nat.is_eq(u, g))), om2(P.in_fact(cs, T.Fact{r, o, u, v}), U.nk(w, t, T.Fact{r, o, u, v}), U.nk(w, M.delete_group(t, g), T.Fact{r, o, u, v}), L.and_l(Bool.not(P.in_fact(cs, T.Fact{r, o, u, v})) || U.nk(w, t, T.Fact{r, o, u, v}), U.uq(w, cs, t), e2), hin => y => nk_dg(w, cs, t, g, T.Fact{r, o, u, v}, hin, n31, y)), uq_dg(w, cs, t, g, n31, L.and_r(Bool.not(P.in_fact(cs, T.Fact{r, o, u, v})) || U.nk(w, t, T.Fact{r, o, u, v}), U.uq(w, cs, t), e2)))
