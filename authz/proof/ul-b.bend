import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ../kernel/replay.bend as R
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./nat.bend as N
import ./rr-lib.bend as RR
import ./rr-norg.bend as NG
import ./rr-norg2.bend as N2
import ./ul-gv.bend as G1
import ./ul-gv2.bend as G2

def fl_c(fl: Bool, +Y: List<&2, T.Fact>, +u: Nat, +r: Nat, +rank: Nat, +unr: T.Actor, ef: {F.flag(M.write_grant(Y, T.User{u}, r, rank), T.Restricted{}, r) == fl : Bool}, nr: {NG.norg(M.write_grant(Y, T.User{u}, r, rank), r) == True{} : Bool}, nz: {Nat.is_eq(rank, 0n) == False{} : Bool}) -> {Nat.is_eq(F.grant_value(Bool.pick(List<&2, T.Fact>, fl, M.unrestrict(M.write_grant(Y, T.User{u}, r, rank), r), M.write_grant(Y, T.User{u}, r, rank)), T.User{u}, r), rank) == True{} : Bool}:
  match fl:
    case True{}:
      %Equal.sym(Maybe<&2, Nat>, F.field(M.write_grant(Y, T.User{u}, r, rank), T.RestrictGrant{}, r), None{}, NG.norg_none(M.write_grant(Y, T.User{u}, r, rank), r, nr)) : {Nat.is_eq(F.grant_value(F.remove(M.restore_origin(M.write_grant(Y, T.User{u}, r, rank), r, _), T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), rank) == True{} : Bool}
      %Equal.sym(Bool, Nat.is_eq(rank, 0n), False{}, nz) : {Nat.is_eq(F.grant_value(F.remove(Bool.pick(List<&2, T.Fact>, _, F.drop_key(M.clear_origin(Y, T.User{u}, r), T.Fact{T.GrantUser{}, r, u, rank}), F.put(F.drop_key(M.clear_origin(Y, T.User{u}, r), T.Fact{T.GrantUser{}, r, u, rank}), T.Fact{T.GrantUser{}, r, u, rank})), T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), rank) == True{} : Bool}
      %Equal.sym(Nat, F.grant_value(T.Fact{T.GrantUser{}, r, u, rank} <> F.remove(F.remove(F.drop_key(M.clear_origin(Y, T.User{u}, r), T.Fact{T.GrantUser{}, r, u, rank}), T.Fact{T.GrantUser{}, r, u, rank}), T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), rank, G1.gv_head(F.remove(F.remove(F.drop_key(M.clear_origin(Y, T.User{u}, r), T.Fact{T.GrantUser{}, r, u, rank}), T.Fact{T.GrantUser{}, r, u, rank}), T.Fact{T.Restricted{}, r, 0n, 0n}), u, r, rank)) : {Nat.is_eq(_, rank) == True{} : Bool}
      N.is_eq_refl(rank)
    case False{}:
      %Equal.sym(Bool, Nat.is_eq(rank, 0n), False{}, nz) : {Nat.is_eq(F.grant_value(Bool.pick(List<&2, T.Fact>, _, F.drop_key(M.clear_origin(Y, T.User{u}, r), T.Fact{T.GrantUser{}, r, u, rank}), F.put(F.drop_key(M.clear_origin(Y, T.User{u}, r), T.Fact{T.GrantUser{}, r, u, rank}), T.Fact{T.GrantUser{}, r, u, rank})), T.User{u}, r), rank) == True{} : Bool}
      %Equal.sym(Nat, F.grant_value(T.Fact{T.GrantUser{}, r, u, rank} <> F.remove(F.drop_key(M.clear_origin(Y, T.User{u}, r), T.Fact{T.GrantUser{}, r, u, rank}), T.Fact{T.GrantUser{}, r, u, rank}), T.User{u}, r), rank, G1.gv_head(F.remove(F.drop_key(M.clear_origin(Y, T.User{u}, r), T.Fact{T.GrantUser{}, r, u, rank}), T.Fact{T.GrantUser{}, r, u, rank}), u, r, rank)) : {Nat.is_eq(_, rank) == True{} : Bool}
      N.is_eq_refl(rank)

# A grant written after restriction survives unrestriction.
def fin(+Y: List<&2, T.Fact>, +u: Nat, +r: Nat, +rank: Nat, +unr: T.Actor, nr: {NG.norg(M.write_grant(Y, T.User{u}, r, rank), r) == True{} : Bool}, nz: {Nat.is_eq(rank, 0n) == False{} : Bool}) -> {Nat.is_eq(F.grant_value(R.evolve(M.write_grant(Y, T.User{u}, r, rank), unr, T.Unrestrict{r}), T.User{u}, r), rank) == True{} : Bool}:
  fl_c(F.flag(M.write_grant(Y, T.User{u}, r, rank), T.Restricted{}, r), Y, u, r, rank, unr, {==}, nr, nz)

def rh2(b: Bool, -x: Bool, eb: {b == True{} : Bool}, e: {Bool.not(b) || x == True{} : Bool}) -> {x == True{} : Bool}:
  match b:
    case True{}:
      e
    case False{}:
      L.absurd_ft({x == True{} : Bool}, eb)

def rh(+L0: List<&2, T.Fact>, +q: T.Relation, +o: Nat, -s: Nat, -v: Nat, eb: {F.same_relation(q, T.RestrictGrant{}) == True{} : Bool}, e: {RR.rrok(L0, T.Fact{q, o, s, v}) == True{} : Bool}) -> {F.has(L0, T.Fact{T.Restricted{}, o, 0n, 0n}) == True{} : Bool}:
  rh2(F.same_relation(q, T.RestrictGrant{}), F.has(L0, T.Fact{T.Restricted{}, o, 0n, 0n}), eb, e)

def hr_at(+L0: List<&2, T.Fact>, -o: Nat, -r: Nat, e: {o == r : Nat}, h: {F.has(L0, T.Fact{T.Restricted{}, o, 0n, 0n}) == True{} : Bool}) -> {F.has(L0, T.Fact{T.Restricted{}, r, 0n, 0n}) == True{} : Bool}:
  %e : {F.has(L0, T.Fact{T.Restricted{}, _, 0n, 0n}) == True{} : Bool}
  h

def ne_r(+L0: List<&2, T.Fact>, +o: Nat, +r: Nat, h: {F.has(L0, T.Fact{T.Restricted{}, o, 0n, 0n}) == True{} : Bool}, nf: {F.has(L0, T.Fact{T.Restricted{}, r, 0n, 0n}) == False{} : Bool}, b: Bool, eb: {Nat.is_eq(o, r) == b : Bool}) -> {Nat.is_eq(o, r) == False{} : Bool}:
  match b:
    case True{}:
      L.clash({Nat.is_eq(o, r) == False{} : Bool}, F.has(L0, T.Fact{T.Restricted{}, r, 0n, 0n}), hr_at(L0, o, r, N.eq_of_is_eq(o, r, eb), h), nf)
    case False{}:
      eb

def nb_hd(b: Bool, +L0: List<&2, T.Fact>, +q: T.Relation, +o: Nat, -s: Nat, -v: Nat, +r: Nat, eb: {F.same_relation(q, T.RestrictGrant{}) == b : Bool}, e: {RR.rrok(L0, T.Fact{q, o, s, v}) == True{} : Bool}, nf: {F.has(L0, T.Fact{T.Restricted{}, r, 0n, 0n}) == False{} : Bool}) -> {Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)) == True{} : Bool}:
  match b:
    case True{}:
      +eb2 = eb
      %Equal.sym(Bool, F.same_relation(q, T.RestrictGrant{}), True{}, eb2) : {Bool.not(_ && Nat.is_eq(o, r)) == True{} : Bool}
      L.not_false(Nat.is_eq(o, r), ne_r(L0, o, r, rh(L0, q, o, s, v, eb2, e), nf, Nat.is_eq(o, r), {==}))
    case False{}:
      %Equal.sym(Bool, F.same_relation(q, T.RestrictGrant{}), False{}, eb) : {Bool.not(_ && Nat.is_eq(o, r)) == True{} : Bool}
      {==}

# An open resource has no origin.
def norg_rr(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +r: Nat, e: {RR.rr(scan, L0) == True{} : Bool}, +nf: {F.has(L0, T.Fact{T.Restricted{}, r, 0n, 0n}) == False{} : Bool}) -> {NG.norg(scan, r) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      +e2 = e
      Ox.and_true(Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)), NG.norg(t, r), nb_hd(F.same_relation(q, T.RestrictGrant{}), L0, q, o, s, v, r, {==}, L.and_l(RR.rrok(L0, T.Fact{q, o, s, v}), RR.rr(t, L0), e2), nf), norg_rr(t, L0, r, L.and_r(RR.rrok(L0, T.Fact{q, o, s, v}), RR.rr(t, L0), e2), nf))
