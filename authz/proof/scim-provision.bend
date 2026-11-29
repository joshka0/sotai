import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/users.bend as Users
import ../laws/sync-identity.bend as Identity
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./facts-lib.bend as FL
import ./has.bend as H
import ./proj.bend as P
import ./gm-law.bend as GM
import ./fs-parts.bend as FP
import ./fs-base.bend as FB
import ./uk-lib.bend as UL
import ./uk-si.bend as US
import ./subjects-groups.bend as G
import ../Kernel.bend as K
import ../kernel/replay.bend as R
import ./outcomes.bend as O
import ./fs-law0.bend as FS0
import ./uk-reach.bend as UR

def marker_self(+rel: T.Relation, +u: Nat, e: {F.same_relation(rel, T.KnownUser{}) || F.same_relation(rel, T.Active{}) || F.same_relation(rel, T.SyncedUser{}) || F.same_relation(rel, T.SyncDisabled{}) == True{} : Bool}) -> {Identity.provisioning_fact(T.Fact{rel, u, 0n, 0n}, u) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(u, u), True{}, N.is_eq_refl(u)) : {((_ && True{}) && True{}) && (F.same_relation(rel, T.KnownUser{}) || F.same_relation(rel, T.Active{}) || F.same_relation(rel, T.SyncedUser{}) || F.same_relation(rel, T.SyncDisabled{})) == True{} : Bool}
  e

def marker_equal(+fact: T.Fact, +u: Nat, +rel: T.Relation, eq: {F.fact_eq(fact, T.Fact{rel, u, 0n, 0n}) == True{} : Bool}, e: {F.same_relation(rel, T.KnownUser{}) || F.same_relation(rel, T.Active{}) || F.same_relation(rel, T.SyncedUser{}) || F.same_relation(rel, T.SyncDisabled{}) == True{} : Bool}) -> {Identity.provisioning_fact(fact, u) == True{} : Bool}:
  %Equal.sym(T.Fact, fact, T.Fact{rel, u, 0n, 0n}, FL.fact_eq_eq(fact, T.Fact{rel, u, 0n, 0n}, eq)) : {Identity.provisioning_fact(_, u) == True{} : Bool}
  marker_self(rel, u, e)

def nonmatch(+fact: T.Fact, +u: Nat, +rel: T.Relation, +no: {Identity.provisioning_fact(fact, u) == False{} : Bool}, +e: {F.same_relation(rel, T.KnownUser{}) || F.same_relation(rel, T.Active{}) || F.same_relation(rel, T.SyncedUser{}) || F.same_relation(rel, T.SyncDisabled{}) == True{} : Bool}) -> {F.fact_eq(fact, T.Fact{rel, u, 0n, 0n}) == False{} : Bool}:
  P.bcase(F.fact_eq(fact, T.Fact{rel, u, 0n, 0n}), {F.fact_eq(fact, T.Fact{rel, u, 0n, 0n}) == False{} : Bool}, yes => L.clash({F.fact_eq(fact, T.Fact{rel, u, 0n, 0n}) == False{} : Bool}, Identity.provisioning_fact(fact, u), marker_equal(fact, u, rel, yes, e), no), neq => neq)

def nonmatch_rev(+fact: T.Fact, +u: Nat, +rel: T.Relation, no: {Identity.provisioning_fact(fact, u) == False{} : Bool}, e: {F.same_relation(rel, T.KnownUser{}) || F.same_relation(rel, T.Active{}) || F.same_relation(rel, T.SyncedUser{}) || F.same_relation(rel, T.SyncDisabled{}) == True{} : Bool}) -> {F.fact_eq(T.Fact{rel, u, 0n, 0n}, fact) == False{} : Bool}:
  Equal.trans(Bool, F.fact_eq(T.Fact{rel, u, 0n, 0n}, fact), F.fact_eq(fact, T.Fact{rel, u, 0n, 0n}), False{}, FL.fact_eq_sym(T.Fact{rel, u, 0n, 0n}, fact), nonmatch(fact, u, rel, no, e))

def frame_base(+xs: List<&2, T.Fact>, +u: Nat, +fact: T.Fact, +no: {Identity.provisioning_fact(fact, u) == False{} : Bool}) -> {F.has(Users.provision(xs, u, True{}), fact) == F.has(xs, fact) : Bool}:
  FP.nb(True{}, xs, u, fact, nonmatch_rev(fact, u, T.KnownUser{}, no, {==}), nonmatch(fact, u, T.KnownUser{}, no, {==}), nonmatch_rev(fact, u, T.Active{}, no, {==}), nonmatch(fact, u, T.Active{}, no, {==}), nonmatch_rev(fact, u, T.SyncedUser{}, no, {==}), nonmatch(fact, u, T.SyncedUser{}, no, {==}))

def frame_eq(+xs: List<&2, T.Fact>, +u: Nat, active: Bool, +fact: T.Fact, +no: {Identity.provisioning_fact(fact, u) == False{} : Bool}) -> {F.has(Users.provision(xs, u, active), fact) == F.has(xs, fact) : Bool}:
  match active:
    case True{}:
      frame_base(xs, u, fact, no)
    case False{}:
      Equal.trans(Bool, F.has(Users.provision(xs, u, False{}), fact), F.has(Users.provision(xs, u, True{}), fact), F.has(xs, fact), H.has_put_other(Users.provision(xs, u, True{}), T.Fact{T.SyncDisabled{}, u, 0n, 0n}, fact, nonmatch_rev(fact, u, T.SyncDisabled{}, no, {==}), nonmatch(fact, u, T.SyncDisabled{}, no, {==})), frame_base(xs, u, fact, no))

def frame(+xs: List<&2, T.Fact>, +u: Nat, +active: Bool, +fact: T.Fact) -> {S.implies(Bool.not(Identity.provisioning_fact(fact, u)), S.bool_same(F.has(Users.provision(xs, u, active), fact), F.has(xs, fact))) == True{} : Bool}:
  L.impl_intro(Bool.not(Identity.provisioning_fact(fact, u)), S.bool_same(F.has(Users.provision(xs, u, active), fact), F.has(xs, fact)), h => GM.bs_eq(F.has(Users.provision(xs, u, active), fact), F.has(xs, fact), frame_eq(xs, u, active, fact, L.not_true(Identity.provisioning_fact(fact, u), h))))

def fresh_known(+xs: List<&2, T.Fact>, +u: Nat, good: {Identity.unused_user(xs, u) == True{} : Bool}) -> {F.flag(xs, T.KnownUser{}, u) == False{} : Bool}:
  L.or_false_l(F.flag(xs, T.KnownUser{}, u), F.flag(xs, T.UserDeleted{}, u), L.not_true(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u), L.and_r(Nat.is_gt(u, 0n), Bool.not(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u)), good)))

def known_after(+xs: List<&2, T.Fact>, +u: Nat, active: Bool) -> {F.flag(Users.provision(xs, u, active), T.KnownUser{}, u) == True{} : Bool}:
  match active:
    case True{}:
      US.kself(True{}, xs, u)
    case False{}:
      H.put_mono(Users.provision(xs, u, True{}), T.Fact{T.SyncDisabled{}, u, 0n, 0n}, T.Fact{T.KnownUser{}, u, 0n, 0n}, US.kself(True{}, xs, u))

def synced_after(+xs: List<&2, T.Fact>, +u: Nat, active: Bool) -> {F.flag(Users.provision(xs, u, active), T.SyncedUser{}, u) == True{} : Bool}:
  match active:
    case True{}:
      H.put_self(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n})
    case False{}:
      H.put_mono(Users.provision(xs, u, True{}), T.Fact{T.SyncDisabled{}, u, 0n, 0n}, T.Fact{T.SyncedUser{}, u, 0n, 0n}, H.put_self(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}))

def sync_status(+xs: List<&2, T.Fact>, +u: Nat, active: Bool, +ukx: {UL.UK(xs) == True{} : Bool}, +nk: {F.flag(xs, T.KnownUser{}, u) == False{} : Bool}) -> {F.flag(Users.provision(xs, u, active), T.SyncDisabled{}, u) == Bool.not(active) : Bool}:
  match active:
    case True{}:
      FP.tf2(F.flag(Users.provision(xs, u, True{}), T.SyncDisabled{}, u), F.flag(xs, T.SyncDisabled{}, u), FP.nb(True{}, xs, u, T.Fact{T.SyncDisabled{}, u, 0n, 0n}, {==}, {==}, {==}, {==}, {==}, {==}), FB.no_has(xs, xs, T.Fact{T.SyncDisabled{}, u, 0n, 0n}, nk, ukx))
    case False{}:
      H.put_self(Users.provision(xs, u, True{}), T.Fact{T.SyncDisabled{}, u, 0n, 0n})

def not_of_true(-b: Bool, e: {b == True{} : Bool}) -> {Bool.not(b) == False{} : Bool}:
  %Equal.sym(Bool, b, True{}, e) : {Bool.not(_) == False{} : Bool}
  {==}

def active_status(+xs: List<&2, T.Fact>, +u: Nat, active: Bool, +ukx: {UL.UK(xs) == True{} : Bool}, +nk: {F.flag(xs, T.KnownUser{}, u) == False{} : Bool}) -> {Sub.active(Users.provision(xs, u, active), u) == active : Bool}:
  match active:
    case True{}:
      FP.act_b(True{}, xs, u, ukx, nk)
    case False{}:
      L.and_false_r(F.flag(Users.provision(xs, u, False{}), T.KnownUser{}, u) && F.flag(Users.provision(xs, u, False{}), T.Active{}, u), Bool.not(F.flag(Users.provision(xs, u, False{}), T.SyncDisabled{}, u) || F.flag(Users.provision(xs, u, False{}), T.LocalDisabled{}, u)), not_of_true(F.flag(Users.provision(xs, u, False{}), T.SyncDisabled{}, u) || F.flag(Users.provision(xs, u, False{}), T.LocalDisabled{}, u), L.or_true_l(F.flag(Users.provision(xs, u, False{}), T.SyncDisabled{}, u), F.flag(Users.provision(xs, u, False{}), T.LocalDisabled{}, u), sync_status(xs, u, False{}, ukx, nk))))

def walk_off(fuel: Nat, +xs: List<&2, T.Fact>, frontier: List<&2, Nat>, +seen: List<&2, Nat>, +u: Nat, +off: {Sub.active(xs, u) == False{} : Bool}) -> {Sub.group_walk(fuel, xs, frontier, seen, u, True{}) == False{} : Bool}:
  match fuel frontier:
    case 0n _:
      {==}
    case 1n+p Nil{}:
      {==}
    case 1n+p +g <> rest:
      %Equal.sym(Bool, Sub.active(xs, u), False{}, off) : {(_ && (Nat.is_eq(g, 0n) || F.has(xs, T.Fact{T.MemberUser{}, g, u, 0n}))) || Sub.group_walk(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, u, True{}) == False{} : Bool}
      walk_off(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, u, off)

def member_status(+xs: List<&2, T.Fact>, +u: Nat, active: Bool, +ukx: {UL.UK(xs) == True{} : Bool}, +nk: {F.flag(xs, T.KnownUser{}, u) == False{} : Bool}) -> {Sub.member(Users.provision(xs, u, active), 0n, u) == active : Bool}:
  match active:
    case True{}:
      G.hit_zero(Users.provision(xs, u, True{}), u, Sub.group_walk(List.length(&2, T.Fact, Users.provision(xs, u, True{})), Users.provision(xs, u, True{}), Sub.fresh_ids(List.append(&2, Nat, [], Sub.group_children(Sub.member_edges(Users.provision(xs, u, True{}), 0n))), [0n]), [0n], u, True{}), active_status(xs, u, True{}, ukx, nk))
    case False{}:
      walk_off(1n+List.length(&2, T.Fact, Users.provision(xs, u, False{})), Users.provision(xs, u, False{}), [0n], [], u, active_status(xs, u, False{}, ukx, nk))

def Identity.sync_provisioning_adds_a_new_synced_user(s, valid, at, u, active, fact, unused):
  +good = unused
  +xs = R.snapshot(s)
  +ys = Users.provision(xs, u, active)
  +ukx = UR.reach(s, valid)
  +nk = fresh_known(xs, u, good)
  O.and_true(S.succeeds(K.apply(s, T.Sync{}, T.ProvisionUser{u, active}, at)) && F.flag(ys, T.KnownUser{}, u) && F.flag(ys, T.SyncedUser{}, u) && S.bool_same(F.flag(ys, T.SyncDisabled{}, u), Bool.not(active)) && S.bool_same(Sub.active(ys, u), active) && S.bool_same(Sub.member(ys, 0n, u), active), S.implies(Bool.not(Identity.provisioning_fact(fact, u)), S.bool_same(F.has(ys, fact), F.has(xs, fact))), O.and_true(S.succeeds(K.apply(s, T.Sync{}, T.ProvisionUser{u, active}, at)) && F.flag(ys, T.KnownUser{}, u) && F.flag(ys, T.SyncedUser{}, u) && S.bool_same(F.flag(ys, T.SyncDisabled{}, u), Bool.not(active)) && S.bool_same(Sub.active(ys, u), active), S.bool_same(Sub.member(ys, 0n, u), active), O.and_true(S.succeeds(K.apply(s, T.Sync{}, T.ProvisionUser{u, active}, at)) && F.flag(ys, T.KnownUser{}, u) && F.flag(ys, T.SyncedUser{}, u) && S.bool_same(F.flag(ys, T.SyncDisabled{}, u), Bool.not(active)), S.bool_same(Sub.active(ys, u), active), O.and_true(S.succeeds(K.apply(s, T.Sync{}, T.ProvisionUser{u, active}, at)) && F.flag(ys, T.KnownUser{}, u) && F.flag(ys, T.SyncedUser{}, u), S.bool_same(F.flag(ys, T.SyncDisabled{}, u), Bool.not(active)), O.and_true(S.succeeds(K.apply(s, T.Sync{}, T.ProvisionUser{u, active}, at)) && F.flag(ys, T.KnownUser{}, u), F.flag(ys, T.SyncedUser{}, u), O.and_true(S.succeeds(K.apply(s, T.Sync{}, T.ProvisionUser{u, active}, at)), F.flag(ys, T.KnownUser{}, u), O.succeeds_of(s, T.Sync{}, T.ProvisionUser{u, active}, at, O.accepted(s, T.Sync{}, T.ProvisionUser{u, active}, at, FS0.pp(Identity.unused_user(xs, u), good))), known_after(xs, u, active)), synced_after(xs, u, active)), GM.bs_eq(F.flag(ys, T.SyncDisabled{}, u), Bool.not(active), sync_status(xs, u, active, ukx, nk))), GM.bs_eq(Sub.active(ys, u), active, active_status(xs, u, active, ukx, nk))), GM.bs_eq(Sub.member(ys, 0n, u), active, member_status(xs, u, active, ukx, nk))), frame(xs, u, active, fact))
