import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./proj-grants.bend as PG
import ./admin-facts.bend as AF
import ./uq-lib.bend as U
import ./rr-lib.bend as RR
import ./rr-filt.bend as RF
import ./rr-wg.bend as RW
import ./rr-norg.bend as NG
import ./rr-norg2.bend as N2
import ./rr-allsub.bend as AS
import ./rr-dk.bend as DK

def as_at(+xs: List<&2, T.Fact>, +r: Nat, +u: Nat, em: {F.field(xs, T.RestrictGrant{}, r) == Some{u} : Maybe<&2, Nat>}, e: {AS.allsub(xs, r, F.number(F.field(xs, T.RestrictGrant{}, r))) == True{} : Bool}) -> {AS.allsub(xs, r, u) == True{} : Bool}:
  %em : {AS.allsub(xs, r, F.number(_)) == True{} : Bool}
  e

def nn_at(+xs: List<&2, T.Fact>, +r: Nat, em: {F.field(xs, T.RestrictGrant{}, r) == None{} : Maybe<&2, Nat>}) -> {F.exists(F.field(xs, T.RestrictGrant{}, r)) == False{} : Bool}:
  %Equal.sym(Maybe<&2, Nat>, F.field(xs, T.RestrictGrant{}, r), None{}, em) : {F.exists(_) == False{} : Bool}
  {==}

def ro_norg(m: Maybe<&2, Nat>, +xs: List<&2, T.Fact>, +r: Nat, em: {F.field(xs, T.RestrictGrant{}, r) == m : Maybe<&2, Nat>}, uq: {U.uq(False{}, [28n], xs) == True{} : Bool}) -> {NG.norg(M.restore_origin(xs, r, m), r) == True{} : Bool}:
  match m:
    case None{}:
      NG.none_norg(xs, r, nn_at(xs, r, em))
    case Some{+u}:
      N2.wg_pick(Nat.is_eq(M.previous_role(xs, r, u), 0n), F.drop_key(M.clear_origin(xs, T.User{u}, r), T.Fact{T.GrantUser{}, r, u, M.previous_role(xs, r, u)}), T.User{u}, r, M.previous_role(xs, r, u), r, N2.ng_dk(M.clear_origin(xs, T.User{u}, r), T.Fact{T.GrantUser{}, r, u, M.previous_role(xs, r, u)}, r, DK.dk_norg(xs, r, u, as_at(xs, r, u, em, AS.as_of(xs, r, uq)))))

def fr_ro(+xs: List<&2, T.Fact>, +r: Nat, owner: Maybe<&2, Nat>) -> {P.proj([16n], M.restore_origin(xs, r, owner)) == P.proj([16n], xs) : List<&2, T.Fact>}:
  match owner:
    case None{}:
      {==}
    case Some{+u}:
      PG.proj_write_grant([16n], xs, T.User{u}, r, M.previous_role(xs, r, u), {==}, {==}, {==}, {==})

def ho(b: Bool, -x: Bool, eb: {b == True{} : Bool}, e: {Bool.not(b) || x == True{} : Bool}) -> {x == True{} : Bool}:
  match b:
    case True{}:
      e
    case False{}:
      L.absurd_ft({x == True{} : Bool}, eb)

def hl(+L0: List<&2, T.Fact>, +q: T.Relation, +o: Nat, -s: Nat, -v: Nat, eb: {F.same_relation(q, T.RestrictGrant{}) == True{} : Bool}, e: {RR.rrok(L0, T.Fact{q, o, s, v}) == True{} : Bool}) -> {F.has(L0, T.Fact{T.Restricted{}, o, 0n, 0n}) == True{} : Bool}:
  ho(F.same_relation(q, T.RestrictGrant{}), F.has(L0, T.Fact{T.Restricted{}, o, 0n, 0n}), eb, e)

def nt2(b: Bool, -x: Bool, eb: {b == True{} : Bool}, e: {Bool.not(b && x) == True{} : Bool}) -> {Bool.not(x) == True{} : Bool}:
  match b:
    case True{}:
      e
    case False{}:
      L.absurd_ft({Bool.not(x) == True{} : Bool}, eb)

def ne_of(+q: T.Relation, +o: Nat, +r: Nat, eb: {F.same_relation(q, T.RestrictGrant{}) == True{} : Bool}, nr: {Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)) == True{} : Bool}) -> {Nat.is_eq(o, r) == False{} : Bool}:
  L.not_true(Nat.is_eq(o, r), nt2(F.same_relation(q, T.RestrictGrant{}), Nat.is_eq(o, r), eb, nr))

def lr_pick(b: Bool, +L0: List<&2, T.Fact>, +q: T.Relation, +o: Nat, -s: Nat, -v: Nat, +r: Nat, eb: {F.same_relation(q, T.RestrictGrant{}) == b : Bool}, e: {RR.rrok(L0, T.Fact{q, o, s, v}) == True{} : Bool}, nr: {Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)) == True{} : Bool}) -> {RR.rrok(F.remove(L0, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{q, o, s, v}) == True{} : Bool}:
  match b:
    case True{}:
      +eb2 = eb
      %Equal.sym(Bool, F.same_relation(q, T.RestrictGrant{}), True{}, eb2) : {Bool.not(_) || F.has(F.remove(L0, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.Restricted{}, o, 0n, 0n}) == True{} : Bool}
      L.or_true_r2(False{}, F.has(F.remove(L0, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.Restricted{}, o, 0n, 0n}), AF.rm_keep(L0, T.Fact{T.Restricted{}, r, 0n, 0n}, T.Fact{T.Restricted{}, o, 0n, 0n}, hl(L0, q, o, s, v, eb2, e), AF.fe_ne(T.Restricted{}, o, r, ne_of(q, o, r, eb2, nr))))
    case False{}:
      %Equal.sym(Bool, F.same_relation(q, T.RestrictGrant{}), False{}, eb) : {Bool.not(_) || F.has(F.remove(L0, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.Restricted{}, o, 0n, 0n}) == True{} : Bool}
      {==}

# Unrestricting r removes only r's restriction, and no origin of r remains.
def rr_Lrm(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +r: Nat, e: {RR.rr(scan, L0) == True{} : Bool}, nr: {NG.norg(scan, r) == True{} : Bool}) -> {RR.rr(scan, F.remove(L0, T.Fact{T.Restricted{}, r, 0n, 0n})) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      +e2 = e
      +n2 = nr
      Ox.and_true(RR.rrok(F.remove(L0, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{q, o, s, v}), RR.rr(t, F.remove(L0, T.Fact{T.Restricted{}, r, 0n, 0n})), lr_pick(F.same_relation(q, T.RestrictGrant{}), L0, q, o, s, v, r, {==}, L.and_l(RR.rrok(L0, T.Fact{q, o, s, v}), RR.rr(t, L0), e2), L.and_l(Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)), NG.norg(t, r), n2)), rr_Lrm(t, L0, r, L.and_r(RR.rrok(L0, T.Fact{q, o, s, v}), RR.rr(t, L0), e2), L.and_r(Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)), NG.norg(t, r), n2)))
