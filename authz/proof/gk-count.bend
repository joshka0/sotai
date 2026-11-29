import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../laws/support.bend as S
import ../laws/transition-effects.bend as Effects
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./proj.bend as P
import ./gk.bend as GK
import ./uq-lib.bend as U
import ./uq-reach.bend as UR
import ./gl-lib.bend as GL
import ./rv-lib.bend as RV
import ./rv-reach.bend as RVR

def skf(f: T.Fact, +rel: T.Relation, +r: Nat, +x: Nat, +v1: Nat, +v2: Nat) -> {U.sk(True{}, f, T.Fact{rel, r, x, v1}) == U.sk(True{}, f, T.Fact{rel, r, x, v2}) : Bool}:
  match f:
    case T.Fact{a, b, c, d}:
      {==}

def skv(g: T.Subject, +r: Nat, +f: T.Fact, +v1: Nat, +v2: Nat) -> {U.sk(True{}, f, F.numbered_grant(g, r, v1)) == U.sk(True{}, f, F.numbered_grant(g, r, v2)) : Bool}:
  match g:
    case T.User{+u}:
      skf(f, T.GrantUser{}, r, u, v1, v2)
    case T.Group{+h}:
      skf(f, T.GrantGroup{}, r, h, v1, v2)
    case T.Agent{+a}:
      skf(f, T.GrantAgent{}, r, a, v1, v2)
    case T.Anonymous{}:
      skf(f, T.GrantUser{}, r, 0n, v1, v2)

def in_ng(g: T.Subject, -r: Nat, -v: Nat) -> {P.in_fact(GK.GC(), F.numbered_grant(g, r, v)) == True{} : Bool}:
  match g:
    case T.User{u}:
      {==}
    case T.Group{h}:
      {==}
    case T.Agent{a}:
      {==}
    case T.Anonymous{}:
      {==}

def ns_v(+g: T.Subject, +r: Nat, +f: T.Fact, +v: Nat, +w0: Nat, e: {Bool.not(U.sk(True{}, f, F.numbered_grant(g, r, w0))) == True{} : Bool}) -> {Bool.not(U.sk(True{}, f, F.numbered_grant(g, r, v))) == True{} : Bool}:
  %skv(g, r, f, w0, v) : {Bool.not(_) == True{} : Bool}
  e

# Nothing after a unique grant shares its key.
def cnt0(t: List<&2, T.Fact>, +g: T.Subject, +r: Nat, +w0: Nat, e: {U.nk(True{}, t, F.numbered_grant(g, r, w0)) == True{} : Bool}) -> {Effects.grant_count(t, g, r) == 0n : Nat}:
  match t:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +u, +v} <> +t2:
      +e2 = e
      %Equal.sym(Bool, F.fact_eq(T.Fact{q, o, u, v}, F.numbered_grant(g, r, v)), False{}, GL.fe_false(T.Fact{q, o, u, v}, F.numbered_grant(g, r, v), ns_v(g, r, T.Fact{q, o, u, v}, v, w0, L.and_l(Bool.not(U.sk(True{}, T.Fact{q, o, u, v}, F.numbered_grant(g, r, w0))), U.nk(True{}, t2, F.numbered_grant(g, r, w0)), e2)))) : {(Bool.pick(Nat, _ || False{}, 1n, 0n) + Effects.grant_count(t2, g, r) : Nat) == 0n : Nat}
      cnt0(t2, g, r, w0, L.and_r(Bool.not(U.sk(True{}, T.Fact{q, o, u, v}, F.numbered_grant(g, r, w0))), U.nk(True{}, t2, F.numbered_grant(g, r, w0)), e2))

def tr_hd(-h: T.Fact, -x: T.Fact, -t: List<&2, T.Fact>, e: {h == x : T.Fact}, hd: {Bool.not(P.in_fact(GK.GC(), h)) || U.nk(True{}, t, h) == True{} : Bool}) -> {Bool.not(P.in_fact(GK.GC(), x)) || U.nk(True{}, t, x) == True{} : Bool}:
  %e : {Bool.not(P.in_fact(GK.GC(), _)) || U.nk(True{}, t, _) == True{} : Bool}
  hd

def ont2(IN: Bool, x: Bool, e: {Bool.not(IN) || x == True{} : Bool}, ein: {IN == True{} : Bool}) -> {x == True{} : Bool}:
  match IN:
    case True{}:
      e
    case False{}:
      L.absurd_ft({x == True{} : Bool}, ein)

def cl_pick(m: Bool, +q: T.Relation, +o: Nat, +u: Nat, +v: Nat, +t: List<&2, T.Fact>, +g: T.Subject, +r: Nat, em: {F.fact_eq(T.Fact{q, o, u, v}, F.numbered_grant(g, r, v)) == m : Bool}, hd: {Bool.not(P.in_fact(GK.GC(), T.Fact{q, o, u, v})) || U.nk(True{}, t, T.Fact{q, o, u, v}) == True{} : Bool}, ih: {Nat.is_le(Effects.grant_count(t, g, r), 1n) == True{} : Bool}) -> {Nat.is_le((Bool.pick(Nat, F.has([T.Fact{q, o, u, v}], F.numbered_grant(g, r, v)), 1n, 0n) + Effects.grant_count(t, g, r) : Nat), 1n) == True{} : Bool}:
  match m:
    case True{}:
      +em2 = em
      %Equal.sym(Bool, F.fact_eq(T.Fact{q, o, u, v}, F.numbered_grant(g, r, v)), True{}, em2) : {Nat.is_le((Bool.pick(Nat, _ || False{}, 1n, 0n) + Effects.grant_count(t, g, r) : Nat), 1n) == True{} : Bool}
      %Equal.sym(Nat, Effects.grant_count(t, g, r), 0n, cnt0(t, g, r, v, ont2(P.in_fact(GK.GC(), F.numbered_grant(g, r, v)), U.nk(True{}, t, F.numbered_grant(g, r, v)), tr_hd(T.Fact{q, o, u, v}, F.numbered_grant(g, r, v), t, FL.fact_eq_eq(T.Fact{q, o, u, v}, F.numbered_grant(g, r, v), em2), hd), in_ng(g, r, v)))) : {Nat.is_le((1n + _ : Nat), 1n) == True{} : Bool}
      {==}
    case False{}:
      %Equal.sym(Bool, F.fact_eq(T.Fact{q, o, u, v}, F.numbered_grant(g, r, v)), False{}, em) : {Nat.is_le((Bool.pick(Nat, _ || False{}, 1n, 0n) + Effects.grant_count(t, g, r) : Nat), 1n) == True{} : Bool}
      ih

# Distinct keys allow at most one grant per subject and resource.
def count_le(xs: List<&2, T.Fact>, +g: T.Subject, +r: Nat, e: {U.uq(True{}, GK.GC(), xs) == True{} : Bool}) -> {Nat.is_le(Effects.grant_count(xs, g, r), 1n) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +u, +v} <> +t:
      +e2 = e
      cl_pick(F.fact_eq(T.Fact{q, o, u, v}, F.numbered_grant(g, r, v)), q, o, u, v, t, g, r, {==}, L.and_l(Bool.not(P.in_fact(GK.GC(), T.Fact{q, o, u, v})) || U.nk(True{}, t, T.Fact{q, o, u, v}), U.uq(True{}, GK.GC(), t), e2), count_le(t, g, r, L.and_r(Bool.not(P.in_fact(GK.GC(), T.Fact{q, o, u, v})) || U.nk(True{}, t, T.Fact{q, o, u, v}), U.uq(True{}, GK.GC(), t), e2)))
