import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ./facts-lib.bend as FL
import ./has.bend as H
import ./proj.bend as Pj

def nm(xs: List<&2, T.Fact>, +g: T.Subject, +ob: Nat) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case T.Fact{+r, +o, +u, +v} <> t:
      Bool.not(F.has([T.Fact{r, o, u, v}], F.numbered_grant(g, ob, v))) && nm(t, g, ob)

# Without a matching grant tuple the grant value is zero.
def gv0(xs: List<&2, T.Fact>, +g: T.Subject, +ob: Nat, e: {nm(xs, g, ob) == True{} : Bool}) -> {F.grant_value(xs, g, ob) == 0n : Nat}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      %Equal.sym(Bool, F.has([T.Fact{r, o, u, v}], F.numbered_grant(g, ob, v)), False{}, L.not_true(F.has([T.Fact{r, o, u, v}], F.numbered_grant(g, ob, v)), L.and_l(Bool.not(F.has([T.Fact{r, o, u, v}], F.numbered_grant(g, ob, v))), nm(t, g, ob), e2))) : {Bool.pick(Nat, _, v, F.grant_value(t, g, ob)) == 0n : Nat}
      gv0(t, g, ob, L.and_r(Bool.not(F.has([T.Fact{r, o, u, v}], F.numbered_grant(g, ob, v))), nm(t, g, ob), e2))

def kd_self(g: T.Subject, +ob: Nat, -d: Nat) -> {H.keep_dk(F.numbered_grant(g, ob, 0n), F.numbered_grant(g, ob, d)) == False{} : Bool}:
  match g:
    case T.User{+u}:
      %Equal.sym(Bool, Nat.is_eq(ob, ob), True{}, N.is_eq_refl(ob)) : {Bool.not(Nat.is_eq(14n, 14n) && _ && Nat.is_eq(u, u)) == False{} : Bool}
      %Equal.sym(Bool, Nat.is_eq(u, u), True{}, N.is_eq_refl(u)) : {Bool.not(Nat.is_eq(14n, 14n) && True{} && _) == False{} : Bool}
      {==}
    case T.Group{+h}:
      %Equal.sym(Bool, Nat.is_eq(ob, ob), True{}, N.is_eq_refl(ob)) : {Bool.not(Nat.is_eq(15n, 15n) && _ && Nat.is_eq(h, h)) == False{} : Bool}
      %Equal.sym(Bool, Nat.is_eq(h, h), True{}, N.is_eq_refl(h)) : {Bool.not(Nat.is_eq(15n, 15n) && True{} && _) == False{} : Bool}
      {==}
    case T.Agent{+a}:
      %Equal.sym(Bool, Nat.is_eq(ob, ob), True{}, N.is_eq_refl(ob)) : {Bool.not(Nat.is_eq(27n, 27n) && _ && Nat.is_eq(a, a)) == False{} : Bool}
      %Equal.sym(Bool, Nat.is_eq(a, a), True{}, N.is_eq_refl(a)) : {Bool.not(Nat.is_eq(27n, 27n) && True{} && _) == False{} : Bool}
      {==}
    case T.Anonymous{}:
      %Equal.sym(Bool, Nat.is_eq(ob, ob), True{}, N.is_eq_refl(ob)) : {Bool.not(Nat.is_eq(14n, 14n) && _ && Nat.is_eq(0n, 0n)) == False{} : Bool}
      {==}

def ke(+h: T.Fact, +g: T.Subject, +ob: Nat, +d: Nat, ek: {H.keep_dk(F.numbered_grant(g, ob, 0n), h) == True{} : Bool}, he: {F.fact_eq(h, F.numbered_grant(g, ob, d)) == True{} : Bool}) -> {H.keep_dk(F.numbered_grant(g, ob, 0n), F.numbered_grant(g, ob, d)) == True{} : Bool}:
  %FL.fact_eq_eq(h, F.numbered_grant(g, ob, d), he) : {H.keep_dk(F.numbered_grant(g, ob, 0n), _) == True{} : Bool}
  ek

def not_has1(-h: T.Fact, -x: T.Fact, e: {F.fact_eq(h, x) == False{} : Bool}) -> {Bool.not(F.has([h], x)) == True{} : Bool}:
  %Equal.sym(Bool, F.fact_eq(h, x), False{}, e) : {Bool.not(_ || False{}) == True{} : Bool}
  {==}

def kd_nohit(+h: T.Fact, +g: T.Subject, +ob: Nat, +d: Nat, ek: {H.keep_dk(F.numbered_grant(g, ob, 0n), h) == True{} : Bool}) -> {Bool.not(F.has([h], F.numbered_grant(g, ob, d))) == True{} : Bool}:
  Pj.bcase(F.fact_eq(h, F.numbered_grant(g, ob, d)), {Bool.not(F.has([h], F.numbered_grant(g, ob, d))) == True{} : Bool}, ht => L.clash({Bool.not(F.has([h], F.numbered_grant(g, ob, d))) == True{} : Bool}, H.keep_dk(F.numbered_grant(g, ob, 0n), F.numbered_grant(g, ob, d)), ke(h, g, ob, d, ek, ht), kd_self(g, ob, d)), hf => not_has1(h, F.numbered_grant(g, ob, d), hf))


def nm_step(K: Bool, +a: T.Relation, +b: Nat, +c: Nat, +d: Nat, -D: List<&2, T.Fact>, +g: T.Subject, +ob: Nat, ek: {H.keep_dk(F.numbered_grant(g, ob, 0n), T.Fact{a, b, c, d}) == K : Bool}, ih: {nm(D, g, ob) == True{} : Bool}) -> {nm(List.filter.put(T.Fact, T.Fact{a, b, c, d}, D, K), g, ob) == True{} : Bool}:
  match K:
    case True{}:
      O.and_true(Bool.not(F.has([T.Fact{a, b, c, d}], F.numbered_grant(g, ob, d))), nm(D, g, ob), kd_nohit(T.Fact{a, b, c, d}, g, ob, d, ek), ih)
    case False{}:
      ih

def nm_u(ys: List<&2, T.Fact>, +u: Nat, +ob: Nat) -> {nm(F.drop_key(ys, T.Fact{T.GrantUser{}, ob, u, 0n}), T.User{u}, ob) == True{} : Bool}:
  match ys:
    case Nil{}:
      {==}
    case T.Fact{+a0, +b, +c, +d} <> +t:
      nm_step(H.keep_dk(T.Fact{T.GrantUser{}, ob, u, 0n}, T.Fact{a0, b, c, d}), a0, b, c, d, F.drop_key(t, T.Fact{T.GrantUser{}, ob, u, 0n}), T.User{u}, ob, {==}, nm_u(t, u, ob))

def nm_g(ys: List<&2, T.Fact>, +h: Nat, +ob: Nat) -> {nm(F.drop_key(ys, T.Fact{T.GrantGroup{}, ob, h, 0n}), T.Group{h}, ob) == True{} : Bool}:
  match ys:
    case Nil{}:
      {==}
    case T.Fact{+a0, +b, +c, +d} <> +t:
      nm_step(H.keep_dk(T.Fact{T.GrantGroup{}, ob, h, 0n}, T.Fact{a0, b, c, d}), a0, b, c, d, F.drop_key(t, T.Fact{T.GrantGroup{}, ob, h, 0n}), T.Group{h}, ob, {==}, nm_g(t, h, ob))

def nm_a(ys: List<&2, T.Fact>, +a: Nat, +ob: Nat) -> {nm(F.drop_key(ys, T.Fact{T.GrantAgent{}, ob, a, 0n}), T.Agent{a}, ob) == True{} : Bool}:
  match ys:
    case Nil{}:
      {==}
    case T.Fact{+a0, +b, +c, +d} <> +t:
      nm_step(H.keep_dk(T.Fact{T.GrantAgent{}, ob, a, 0n}, T.Fact{a0, b, c, d}), a0, b, c, d, F.drop_key(t, T.Fact{T.GrantAgent{}, ob, a, 0n}), T.Agent{a}, ob, {==}, nm_a(t, a, ob))

def nm_n(ys: List<&2, T.Fact>, +ob: Nat) -> {nm(F.drop_key(ys, T.Fact{T.GrantUser{}, ob, 0n, 0n}), T.Anonymous{}, ob) == True{} : Bool}:
  match ys:
    case Nil{}:
      {==}
    case T.Fact{+a0, +b, +c, +d} <> +t:
      nm_step(H.keep_dk(T.Fact{T.GrantUser{}, ob, 0n, 0n}, T.Fact{a0, b, c, d}), a0, b, c, d, F.drop_key(t, T.Fact{T.GrantUser{}, ob, 0n, 0n}), T.Anonymous{}, ob, {==}, nm_n(t, ob))

# Dropping a grant key removes every grant for that key.
def nm_dk(+ys: List<&2, T.Fact>, g: T.Subject, +ob: Nat) -> {nm(F.drop_key(ys, F.numbered_grant(g, ob, 0n)), g, ob) == True{} : Bool}:
  match g:
    case T.User{+u}:
      nm_u(ys, u, ob)
    case T.Group{+h}:
      nm_g(ys, h, ob)
    case T.Agent{+a}:
      nm_a(ys, a, ob)
    case T.Anonymous{}:
      nm_n(ys, ob)
