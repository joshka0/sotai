import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/admission.bend as Adm
import ../laws/intent-admission.bend as IA
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./has.bend as H
import ./facts-lib.bend as FL
import ./uk-lib.bend as UL
import ./fs-gv2.bend as G2

def ev_eq(+xs: List<&2, T.Fact>, entries: List<&2, T.InvitationGrant>) -> {Adm.entries_valid(xs, entries) == IA.valid_entries(xs, entries) : Bool}:
  match entries:
    case Nil{}:
      {==}
    case T.InvitationGrant{+r, +rank} <> +rest:
      %Equal.sym(Bool, Adm.entries_valid(xs, rest), IA.valid_entries(xs, rest), ev_eq(xs, rest)) : {Nat.is_ge(Tree.node_kind(xs, r), 2n) && Nat.is_ge(rank, 1n) && Nat.is_le(rank, 4n) && _ == Nat.is_ge(Tree.node_kind(xs, r), 2n) && Nat.is_ge(rank, 1n) && Nat.is_le(rank, 4n) && IA.valid_entries(xs, rest) : Bool}
      {==}

def iv_eq(+xs: List<&2, T.Fact>, invite: Maybe<&2, T.Invitation>) -> {Adm.invitation_valid(xs, invite) == IA.valid_invite(xs, invite) : Bool}:
  match invite:
    case None{}:
      {==}
    case Some{T.Invitation{+inviter, +entries}}:
      %Equal.sym(Bool, Adm.entries_valid(xs, entries), IA.valid_entries(xs, entries), ev_eq(xs, entries)) : {Nat.is_gt(inviter, 0n) && _ == Nat.is_gt(inviter, 0n) && IA.valid_entries(xs, entries) : Bool}
      {==}

def gvp(+Y: List<&2, T.Fact>, +a: T.Relation, +b: Nat, +c: Nat, +d: Nat, +u: Nat, +r: Nat, +mf: {G2.mm(u, r, T.Fact{a, b, c, d}) == False{} : Bool}, e: {F.grant_value(Y, T.User{u}, r) == 0n : Nat}) -> {F.grant_value(F.put(Y, T.Fact{a, b, c, d}), T.User{u}, r) == 0n : Nat}:
  %Equal.sym(Bool, G2.mm(u, r, T.Fact{a, b, c, d}), False{}, mf) : {Bool.pick(Nat, _, d, F.grant_value(F.remove(Y, T.Fact{a, b, c, d}), T.User{u}, r)) == 0n : Nat}
  G2.trn(F.grant_value(F.remove(Y, T.Fact{a, b, c, d}), T.User{u}, r), F.grant_value(Y, T.User{u}, r), 0n, G2.gv_rm(Y, T.Fact{a, b, c, d}, u, r, mf), e)

# The new user's base state holds no grant.
def gv_base(sy: Bool, +xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +e: {F.grant_value(xs, T.User{u}, r) == 0n : Nat}) -> {F.grant_value(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), T.User{u}, r) == 0n : Nat}:
  match sy:
    case True{}:
      gvp(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.SyncedUser{}, u, 0n, 0n, u, r, {==}, gvp(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Active{}, u, 0n, 0n, u, r, {==}, gvp(xs, T.KnownUser{}, u, 0n, 0n, u, r, {==}, e)))
    case False{}:
      gvp(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Active{}, u, 0n, 0n, u, r, {==}, gvp(xs, T.KnownUser{}, u, 0n, 0n, u, r, {==}, e))

def uat(+L0: List<&2, T.Fact>, +h: T.Fact, +g: T.Fact, eq: {h == g : T.Fact}, e: {UL.uok(L0, h) == True{} : Bool}) -> {UL.uok(L0, g) == True{} : Bool}:
  %eq : {UL.uok(L0, _) == True{} : Bool}
  e

def nfe(fe: Bool, +L0: List<&2, T.Fact>, +h: T.Fact, +f: T.Fact, efe: {F.fact_eq(h, f) == fe : Bool}, ok: {UL.uok(L0, h) == True{} : Bool}, nf: {UL.uok(L0, f) == False{} : Bool}) -> {fe == False{} : Bool}:
  match fe:
    case True{}:
      L.clash({True{} == False{} : Bool}, UL.uok(L0, f), uat(L0, h, f, FL.fact_eq_eq(h, f, efe), ok), nf)
    case False{}:
      {==}

# A fact the invariant forbids is absent.
def no_has(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +f: T.Fact, +nf: {UL.uok(L0, f) == False{} : Bool}, e: {UL.uk(scan, L0) == True{} : Bool}) -> {F.has(scan, f) == False{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      Ox.or_false(F.fact_eq(h, f), F.has(t, f), nfe(F.fact_eq(h, f), L0, h, f, {==}, L.and_l(UL.uok(L0, h), UL.uk(t, L0), e2), nf), no_has(t, L0, f, nf, L.and_r(UL.uok(L0, h), UL.uk(t, L0), e2)))
