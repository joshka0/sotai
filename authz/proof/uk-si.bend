import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/admission.bend as Adm
import ./logic.bend as L
import ./has.bend as H
import ./ni-lib.bend as NL
import ./outcomes.bend as Ox
import ./proj-grants.bend as PG
import ./lm-gw.bend as LG
import ./lm-inh.bend as LI
import ./uk-lib.bend as UL
import ./uk-wg.bend as UW

def kb(sy: Bool, +xs: List<&2, T.Fact>, +nu: Nat, +w: Nat, +e: {F.has(xs, T.Fact{T.KnownUser{}, w, 0n, 0n}) == True{} : Bool}) -> {F.has(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), T.Fact{T.KnownUser{}, w, 0n, 0n}) == True{} : Bool}:
  match sy:
    case True{}:
      H.put_mono(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}, T.Fact{T.KnownUser{}, w, 0n, 0n}, H.put_mono(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}, T.Fact{T.KnownUser{}, w, 0n, 0n}, H.put_mono(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}, T.Fact{T.KnownUser{}, w, 0n, 0n}, e)))
    case False{}:
      H.put_mono(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}, T.Fact{T.KnownUser{}, w, 0n, 0n}, H.put_mono(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}, T.Fact{T.KnownUser{}, w, 0n, 0n}, e))

def kself(sy: Bool, +xs: List<&2, T.Fact>, +nu: Nat) -> {F.has(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), T.Fact{T.KnownUser{}, nu, 0n, 0n}) == True{} : Bool}:
  match sy:
    case True{}:
      H.put_mono(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}, T.Fact{T.KnownUser{}, nu, 0n, 0n}, H.put_mono(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}, T.Fact{T.KnownUser{}, nu, 0n, 0n}, H.put_self(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n})))
    case False{}:
      H.put_mono(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}, T.Fact{T.KnownUser{}, nu, 0n, 0n}, H.put_self(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}))

def ky(+sy: Bool, +xs: List<&2, T.Fact>, +nu: Nat, +invt: Maybe<&2, T.Invitation>, +w: Nat) -> {F.has(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), nu, invt), T.Fact{T.KnownUser{}, w, 0n, 0n}) == F.has(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), T.Fact{T.KnownUser{}, w, 0n, 0n}) : Bool}:
  LG.has_eq([0n], Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), nu, invt), Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), T.Fact{T.KnownUser{}, w, 0n, 0n}, {==}, PG.proj_redeem([0n], xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), nu, invt, {==}, {==}, {==}, {==}))

def ku_up(+sy: Bool, +xs: List<&2, T.Fact>, +nu: Nat, +invt: Maybe<&2, T.Invitation>, +w: Nat, e: {F.has(xs, T.Fact{T.KnownUser{}, w, 0n, 0n}) == True{} : Bool}) -> {F.has(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), nu, invt), T.Fact{T.KnownUser{}, w, 0n, 0n}) == True{} : Bool}:
  LI.tr_b(F.has(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), nu, invt), T.Fact{T.KnownUser{}, w, 0n, 0n}), F.has(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), T.Fact{T.KnownUser{}, w, 0n, 0n}), ky(sy, xs, nu, invt, w), kb(sy, xs, nu, w, e))

def uk_sup(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +nu: Nat, +sy: Bool, +invt: Maybe<&2, T.Invitation>, e: {UL.uk(scan, xs) == True{} : Bool}) -> {UL.uk(scan, Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), nu, invt)) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      Ox.and_true(UL.uok(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), nu, invt), T.Fact{r, o, s, v}), UL.uk(t, Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), nu, invt)), NL.om(Sub.nat_member(UL.UKC(), F.relation_code(r)), F.flag(xs, T.KnownUser{}, UL.who(r, o, s)), F.flag(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), nu, invt), T.KnownUser{}, UL.who(r, o, s)), L.and_l(UL.uok(xs, T.Fact{r, o, s, v}), UL.uk(t, xs), e2), x => ku_up(sy, xs, nu, invt, UL.who(r, o, s), x)), uk_sup(t, xs, nu, sy, invt, L.and_r(UL.uok(xs, T.Fact{r, o, s, v}), UL.uk(t, xs), e2)))

def uk_base(sy: Bool, +xs: List<&2, T.Fact>, +nu: Nat, +L0: List<&2, T.Fact>, ku: {F.flag(L0, T.KnownUser{}, nu) == True{} : Bool}, +e: {UL.uk(xs, L0) == True{} : Bool}) -> {UL.uk(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), L0) == True{} : Bool}:
  match sy:
    case True{}:
      UL.uk_put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}, L0, ku, UL.uk_put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}, L0, {==}, UL.uk_put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}, L0, {==}, e)))
    case False{}:
      UL.uk_put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}, L0, {==}, UL.uk_put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}, L0, {==}, e))

# First sign-in makes the new user known before granting to it.
def uk_si(+xs: List<&2, T.Fact>, +nu: Nat, +sy: Bool, +invt: Maybe<&2, T.Invitation>, e: {UL.UK(xs) == True{} : Bool}) -> {UL.UK(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), nu, invt)) == True{} : Bool}:
  +kn = LI.tr_b(F.has(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), nu, invt), T.Fact{T.KnownUser{}, nu, 0n, 0n}), F.has(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), T.Fact{T.KnownUser{}, nu, 0n, 0n}), ky(sy, xs, nu, invt, nu), kself(sy, xs, nu))
  UW.uk_redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), nu, invt, Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), nu, invt), kn, uk_base(sy, xs, nu, Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), nu, invt), kn, uk_sup(xs, xs, nu, sy, invt, e)))
