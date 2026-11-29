import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./nat.bend as N
import ./rc-inh.bend as RI
import ./ph-cnt.bend as PN
import ./tm-inv.bend as TI

# Member edges whose child group is not yet seen.
def mc(xs: List<&2, T.Fact>, +S: List<&2, Nat>) -> Nat:
  match xs:
    case Nil{}:
      0n
    case T.Fact{+r, o, +s, v} <> t:
      (Bool.pick(Nat, Nat.is_eq(F.relation_code(r), 8n) && Bool.not(Sub.nat_member(S, s)), 1n, 0n) + mc(t, S) : Nat)

def mc_le(xs: List<&2, T.Fact>, +S: List<&2, Nat>) -> {Nat.is_ge(List.length(&2, T.Fact, xs), mc(xs, S)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      PN.cl_pk(Nat.is_eq(F.relation_code(r), 8n) && Bool.not(Sub.nat_member(S, s)), List.length(&2, T.Fact, t), mc(t, S), mc_le(t, S))

def im(c: Bool, a: Bool, m: Bool, +X: Nat, +Y: Nat, e: {Nat.is_ge(X, Y) == True{} : Bool}) -> {Nat.is_ge((Bool.pick(Nat, c && Bool.not(m), 1n, 0n) + X : Nat), (Bool.pick(Nat, c && Bool.not(a || m), 1n, 0n) + Y : Nat)) == True{} : Bool}:
  match c a m:
    case True{} True{} True{}:
      e
    case True{} True{} False{}:
      N.ge_trans(1n+X, X, Y, RI.ge_s1(X), e)
    case True{} False{} True{}:
      e
    case True{} False{} False{}:
      e
    case False{} _ _:
      e

def mono(xs: List<&2, T.Fact>, +S: List<&2, Nat>, +g: Nat) -> {Nat.is_ge(mc(xs, S), mc(xs, g <> S)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      im(Nat.is_eq(F.relation_code(r), 8n), Nat.is_eq(g, s), Sub.nat_member(S, s), mc(t, S), mc(t, g <> S), mono(t, S, g))

def tn(+S: List<&2, Nat>, -g: Nat, -s: Nat, e: {g == s : Nat}, ng: {Sub.nat_member(S, g) == False{} : Bool}) -> {Sub.nat_member(S, s) == False{} : Bool}:
  %e : {Sub.nat_member(S, _) == False{} : Bool}
  ng

def mdb(c: Bool, a: Bool, m: Bool, +S: List<&2, Nat>, +g: Nat, +s: Nat, +t: List<&2, T.Fact>, ea: {Nat.is_eq(g, s) == a : Bool}, em: {Sub.nat_member(S, s) == m : Bool}, eg: {(c && a) || TI.es(t, g) == True{} : Bool}, ng: {Sub.nat_member(S, g) == False{} : Bool}, mo: {Nat.is_ge(mc(t, S), mc(t, g <> S)) == True{} : Bool}, ih: {TI.es(t, g) == True{} : Bool} -> {Nat.is_ge(mc(t, S), 1n+mc(t, g <> S)) == True{} : Bool}) -> {Nat.is_ge((Bool.pick(Nat, c && Bool.not(m), 1n, 0n) + mc(t, S) : Nat), 1n+(Bool.pick(Nat, c && Bool.not(a || m), 1n, 0n) + mc(t, g <> S) : Nat)) == True{} : Bool}:
  match c a m:
    case True{} True{} True{}:
      L.clash({Nat.is_ge(mc(t, S), 1n+mc(t, g <> S)) == True{} : Bool}, Sub.nat_member(S, s), em, tn(S, g, s, N.eq_of_is_eq(g, s, ea), ng))
    case True{} True{} False{}:
      mo
    case True{} False{} True{}:
      ih(eg)
    case True{} False{} False{}:
      ih(eg)
    case False{} _ _:
      ih(eg)

# Visiting an unseen child group lowers the count.
def md(xs: List<&2, T.Fact>, +S: List<&2, Nat>, +g: Nat, +ng: {Sub.nat_member(S, g) == False{} : Bool}, eg: {TI.es(xs, g) == True{} : Bool}) -> {Nat.is_ge(mc(xs, S), 1n+mc(xs, g <> S)) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({Nat.is_ge(0n, 1n+mc(Nil{}, g <> S)) == True{} : Bool}, eg)
    case T.Fact{+r, +o, +s, +v} <> +t:
      mdb(Nat.is_eq(F.relation_code(r), 8n), Nat.is_eq(g, s), Sub.nat_member(S, s), S, g, s, t, {==}, {==}, eg, ng, mono(t, S, g), x => md(t, S, g, ng, x))
