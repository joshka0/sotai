import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ../kernel/admission.bend as Adm
import ../laws/intent-admission.bend as IA
import ./logic.bend as L
import ./facts-lib.bend as FL
import ./inv-rank.bend as IR
import ./uk-lib.bend as UL
import ./fs-gv2.bend as G2
import ./fs-cg.bend as CGq

def st2(ga: Bool, b: Bool, -x: Nat, -rank: Nat, -y: Nat, wgeq: {x == Bool.pick(Nat, b, rank, y) : Nat}) -> {Bool.pick(Nat, ga, x, y) == Bool.pick(Nat, b && ga, rank, y) : Nat}:
  match ga b:
    case True{} True{}:
      wgeq
    case True{} False{}:
      wgeq
    case False{} True{}:
      {==}
    case False{} False{}:
      {==}

def gpk(c: Bool, -A1: List<&2, T.Fact>, -A0: List<&2, T.Fact>, +u: Nat, +r: Nat) -> {F.grant_value(Bool.pick(List<&2, T.Fact>, c, A1, A0), T.User{u}, r) == Bool.pick(Nat, c, F.grant_value(A1, T.User{u}, r), F.grant_value(A0, T.User{u}, r)) : Nat}:
  match c:
    case True{}:
      {==}
    case False{}:
      {==}

def stp(+xs: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +inviter: Nat, +u: Nat, +r: Nat, +rp: Nat, +rank: Nat, +ir: {IR.IR(xs) == True{} : Bool}) -> {F.grant_value(Bool.pick(List<&2, T.Fact>, Adm.can_give(xs, inviter, rp, rank), M.write_grant(acc, T.User{u}, rp, rank), acc), T.User{u}, r) == Bool.pick(Nat, Nat.is_eq(rp, r) && IA.grant_allowed(xs, inviter, rp, rank), rank, F.grant_value(acc, T.User{u}, r)) : Nat}:
  %Equal.sym(Bool, Adm.can_give(xs, inviter, rp, rank), IA.grant_allowed(xs, inviter, rp, rank), CGq.cg_eq(xs, inviter, rp, rank, ir)) : {F.grant_value(Bool.pick(List<&2, T.Fact>, _, M.write_grant(acc, T.User{u}, rp, rank), acc), T.User{u}, r) == Bool.pick(Nat, Nat.is_eq(rp, r) && IA.grant_allowed(xs, inviter, rp, rank), rank, F.grant_value(acc, T.User{u}, r)) : Nat}
  %Equal.sym(Nat, F.grant_value(Bool.pick(List<&2, T.Fact>, IA.grant_allowed(xs, inviter, rp, rank), M.write_grant(acc, T.User{u}, rp, rank), acc), T.User{u}, r), Bool.pick(Nat, IA.grant_allowed(xs, inviter, rp, rank), F.grant_value(M.write_grant(acc, T.User{u}, rp, rank), T.User{u}, r), F.grant_value(acc, T.User{u}, r)), gpk(IA.grant_allowed(xs, inviter, rp, rank), M.write_grant(acc, T.User{u}, rp, rank), acc, u, r)) : {_ == Bool.pick(Nat, Nat.is_eq(rp, r) && IA.grant_allowed(xs, inviter, rp, rank), rank, F.grant_value(acc, T.User{u}, r)) : Nat}
  st2(IA.grant_allowed(xs, inviter, rp, rank), Nat.is_eq(rp, r), F.grant_value(M.write_grant(acc, T.User{u}, rp, rank), T.User{u}, r), rank, F.grant_value(acc, T.User{u}, r), G2.gv_wg(acc, u, r, rp, rank))

def cong(entries: List<&2, T.InvitationGrant>, +xs: List<&2, T.Fact>, +inviter: Nat, +r: Nat, -a: Nat, -b: Nat, e: {a == b : Nat}) -> {IA.last_role(entries, xs, inviter, r, a) == IA.last_role(entries, xs, inviter, r, b) : Nat}:
  %e : {IA.last_role(entries, xs, inviter, r, a) == IA.last_role(entries, xs, inviter, r, _) : Nat}
  {==}

# Invitation grants leave the last currently allowed role per resource.
def gv_fold(entries: List<&2, T.InvitationGrant>, +xs: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +inviter: Nat, +u: Nat, +r: Nat, +ir: {IR.IR(xs) == True{} : Bool}) -> {F.grant_value(Adm.grants(entries, xs, acc, inviter, u), T.User{u}, r) == IA.last_role(entries, xs, inviter, r, F.grant_value(acc, T.User{u}, r)) : Nat}:
  match entries:
    case Nil{}:
      {==}
    case T.InvitationGrant{+rp, +rank} <> +rest:
      G2.trn(F.grant_value(Adm.grants(rest, xs, Bool.pick(List<&2, T.Fact>, Adm.can_give(xs, inviter, rp, rank), M.write_grant(acc, T.User{u}, rp, rank), acc), inviter, u), T.User{u}, r), IA.last_role(rest, xs, inviter, r, F.grant_value(Bool.pick(List<&2, T.Fact>, Adm.can_give(xs, inviter, rp, rank), M.write_grant(acc, T.User{u}, rp, rank), acc), T.User{u}, r)), IA.last_role(rest, xs, inviter, r, Bool.pick(Nat, Nat.is_eq(rp, r) && IA.grant_allowed(xs, inviter, rp, rank), rank, F.grant_value(acc, T.User{u}, r))), gv_fold(rest, xs, Bool.pick(List<&2, T.Fact>, Adm.can_give(xs, inviter, rp, rank), M.write_grant(acc, T.User{u}, rp, rank), acc), inviter, u, r, ir), cong(rest, xs, inviter, r, F.grant_value(Bool.pick(List<&2, T.Fact>, Adm.can_give(xs, inviter, rp, rank), M.write_grant(acc, T.User{u}, rp, rank), acc), T.User{u}, r), Bool.pick(Nat, Nat.is_eq(rp, r) && IA.grant_allowed(xs, inviter, rp, rank), rank, F.grant_value(acc, T.User{u}, r)), stp(xs, acc, inviter, u, r, rp, rank, ir)))

def uat(+L0: List<&2, T.Fact>, +h: T.Fact, +g: T.Fact, eq: {h == g : T.Fact}, e: {UL.uok(L0, h) == True{} : Bool}) -> {UL.uok(L0, g) == True{} : Bool}:
  %eq : {UL.uok(L0, _) == True{} : Bool}
  e

def mbv(mv: Bool, +a: T.Relation, +b: Nat, +c: Nat, +d: Nat, +t: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +u: Nat, +r: Nat, emv: {G2.mm(u, r, T.Fact{a, b, c, d}) == mv : Bool}, ok: {UL.uok(L0, T.Fact{a, b, c, d}) == True{} : Bool}, nk: {F.flag(L0, T.KnownUser{}, u) == False{} : Bool}, ih: {F.grant_value(t, T.User{u}, r) == 0n : Nat}) -> {Bool.pick(Nat, mv, d, F.grant_value(t, T.User{u}, r)) == 0n : Nat}:
  match mv:
    case True{}:
      L.clash({d == 0n : Nat}, F.flag(L0, T.KnownUser{}, u), uat(L0, T.Fact{a, b, c, d}, T.Fact{T.GrantUser{}, r, u, d}, FL.fact_eq_eq(T.Fact{a, b, c, d}, T.Fact{T.GrantUser{}, r, u, d}, FL.or_elim(F.fact_eq(T.Fact{a, b, c, d}, T.Fact{T.GrantUser{}, r, u, d}), False{}, {F.fact_eq(T.Fact{a, b, c, d}, T.Fact{T.GrantUser{}, r, u, d}) == True{} : Bool}, emv, x => x, y => L.absurd_ft({F.fact_eq(T.Fact{a, b, c, d}, T.Fact{T.GrantUser{}, r, u, d}) == True{} : Bool}, y))), ok), nk)
    case False{}:
      ih

# A user unknown to the invariant holds no grant.
def gv0(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +u: Nat, +r: Nat, e: {UL.uk(scan, L0) == True{} : Bool}, +nk: {F.flag(L0, T.KnownUser{}, u) == False{} : Bool}) -> {F.grant_value(scan, T.User{u}, r) == 0n : Nat}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t:
      +e2 = e
      mbv(G2.mm(u, r, T.Fact{a, b, c, d}), a, b, c, d, t, L0, u, r, {==}, L.and_l(UL.uok(L0, T.Fact{a, b, c, d}), UL.uk(t, L0), e2), nk, gv0(t, L0, u, r, L.and_r(UL.uok(L0, T.Fact{a, b, c, d}), UL.uk(t, L0), e2), nk))

