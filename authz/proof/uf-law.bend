import Base
import ../Kernel.bend as Kn
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/admission.bend as Adm
import ../kernel/users.bend as Users
import ../laws/support.bend as S
import ../laws/intent-predicates.bend as P
import ../laws/lifecycle-invariants.bend as LI
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./decisions.bend as Dec
import ./nat.bend as N
import ./has.bend as H
import ./admin-facts.bend as AF
import ./frame.bend as FR
import ./proj-grants.bend as PG
import ./uq-lib.bend as U
import ./ao-reach.bend as AOR
import ./delete-user.bend as DU
import ./du-frame.bend as DF
import ./admin.bend as AP
import ./policy-law.bend as PL
import ./uf-lib.bend as UL
import ./uf-inv.bend as UI
import ./uf-keep.bend as UK

def LI.sync_user_deletion_succeeds(s, valid, at, u, known, synced, removable):
  Ox.accepted(s, T.Sync{}, T.DeleteUser{u}, at, AP.vt_permit(F.flag(R.snapshot(s), T.SyncedUser{}, u), D.removal(R.snapshot(s), u), synced, AP.removal_permit(R.snapshot(s), u, known, AP.last_eq(R.snapshot(s), u, removable))))

def last_true(+xs: List<&2, T.Fact>, +v: Nat, e: {P.last_admin(xs, v) == True{} : Bool}) -> {D.last_admin(xs, v) == True{} : Bool}:
  %Equal.sym(Bool, D.other_admin(xs, xs, v), P.another_admin(xs, xs, v), AP.other_eq(xs, xs, v)) : {Sub.admin(xs, v) && Bool.not(_) == True{} : Bool}
  e

def la_pick(+xs: List<&2, T.Fact>, +u: Nat, e: {D.last_admin(xs, u) == True{} : Bool}) -> {Ox.rej(Bool.pick(T.Decision, D.last_admin(xs, u), T.Reject{T.LastAdmin{}}, T.Permit{})) == True{} : Bool}:
  %Equal.sym(Bool, D.last_admin(xs, u), True{}, e) : {Ox.rej(Bool.pick(T.Decision, _, T.Reject{T.LastAdmin{}}, T.Permit{})) == True{} : Bool}
  {==}

# Sync deletion of a local identity or of the last active admin is rejected.
def rp(b: Bool, c: Bool, +xs: List<&2, T.Fact>, +u: Nat, ec: {P.last_admin(xs, u) == c : Bool}, h: {Bool.not(b) || c == True{} : Bool}) -> {Ox.rej(D.valid_then(b, D.removal(xs, u))) == True{} : Bool}:
  match b c:
    case True{} True{}:
      Dec.vt(True{}, D.removal(xs, u), Dec.vt(F.flag(xs, T.KnownUser{}, u), Bool.pick(T.Decision, D.last_admin(xs, u), T.Reject{T.LastAdmin{}}, T.Permit{}), la_pick(xs, u, last_true(xs, u, ec))))
    case True{} False{}:
      L.absurd_ft({Ox.rej(D.valid_then(True{}, D.removal(xs, u))) == True{} : Bool}, h)
    case False{} True{}:
      {==}
    case False{} False{}:
      {==}

def LI.sync_user_deletion_rejects_protected_targets(s, valid, at, u):
  L.impl_intro(Bool.not(F.flag(R.snapshot(s), T.SyncedUser{}, u)) || P.last_admin(R.snapshot(s), u), Bool.not(S.succeeds(Kn.apply(s, T.Sync{}, T.DeleteUser{u}, at))), h => L.not_false(S.succeeds(Kn.apply(s, T.Sync{}, T.DeleteUser{u}, at)), Ox.rejected(s, T.Sync{}, T.DeleteUser{u}, at, rp(F.flag(R.snapshot(s), T.SyncedUser{}, u), P.last_admin(R.snapshot(s), u), R.snapshot(s), u, {==}, h))))

# Deleting a user removes that user's KnownUser fact.
def kg(c: Bool, +xs: List<&2, T.Fact>, +u: Nat, +ao: {U.uq(False{}, [18n], xs) == True{} : Bool}, ec: {F.has(Users.delete(xs, u), T.Fact{T.KnownUser{}, u, 0n, 0n}) == c : Bool}) -> {c == False{} : Bool}:
  match c:
    case False{}:
      {==}
    case True{}:
      L.clash({True{} == False{} : Bool}, Nat.is_eq(u, u), N.is_eq_refl(u), UL.s1(Nat.is_eq(u, u), Nat.is_eq(0n, u), LI.owned(xs, u, u), L.not_true(LI.stale_user_fact(xs, u, T.Fact{T.KnownUser{}, u, 0n, 0n}), L.and_l(Bool.not(LI.stale_user_fact(xs, u, T.Fact{T.KnownUser{}, u, 0n, 0n})), F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}) || LI.deletion_added_fact(xs, u, T.Fact{T.KnownUser{}, u, 0n, 0n}), DF.part_a(xs, u, T.Fact{T.KnownUser{}, u, 0n, 0n}, ao, ec)))))

def LI.sync_user_deletion_matches_admin(s, valid, at, u, admin, administrator, accepted):
  +adm = administrator
  Ox.and_true(S.succeeds(Kn.apply(s, T.Person{admin}, T.DeleteUser{u}, at)) && S.same_facts(Users.delete(R.snapshot(s), u), Users.delete(R.snapshot(s), u)) && F.flag(Users.delete(R.snapshot(s), u), T.UserDeleted{}, u), Bool.not(F.flag(Users.delete(R.snapshot(s), u), T.KnownUser{}, u)), Ox.and_true(S.succeeds(Kn.apply(s, T.Person{admin}, T.DeleteUser{u}, at)) && S.same_facts(Users.delete(R.snapshot(s), u), Users.delete(R.snapshot(s), u)), F.flag(Users.delete(R.snapshot(s), u), T.UserDeleted{}, u), Ox.and_true(S.succeeds(Kn.apply(s, T.Person{admin}, T.DeleteUser{u}, at)), S.same_facts(Users.delete(R.snapshot(s), u), Users.delete(R.snapshot(s), u)), Ox.succeeds_of(s, T.Person{admin}, T.DeleteUser{u}, at, Ox.accepted(s, T.Person{admin}, T.DeleteUser{u}, at, Dec.gate_permit(Sub.active(R.snapshot(s), admin), Bool.pick(T.Decision, Sub.admin(R.snapshot(s), admin), D.removal(R.snapshot(s), u), T.Reject{T.Forbidden{}}), T.Forbidden{}, L.and_l(Sub.active(R.snapshot(s), admin), F.flag(R.snapshot(s), T.Admin{}, admin), adm), Dec.gate_permit(Sub.admin(R.snapshot(s), admin), D.removal(R.snapshot(s), u), T.Forbidden{}, adm, Ox.gate_inv(F.flag(R.snapshot(s), T.SyncedUser{}, u), D.removal(R.snapshot(s), u), T.Invalid{}, Ox.dec_of_succ(s, T.Sync{}, T.DeleteUser{u}, at, accepted)))))), PL.sf_refl(Users.delete(R.snapshot(s), u))), H.put_self(Users.reserve_agents(R.snapshot(s), u, Users.prune(R.snapshot(s), R.snapshot(s), u)), T.Fact{T.UserDeleted{}, u, 0n, 0n})), L.not_false(F.flag(Users.delete(R.snapshot(s), u), T.KnownUser{}, u), kg(F.has(Users.delete(R.snapshot(s), u), T.Fact{T.KnownUser{}, u, 0n, 0n}), R.snapshot(s), u, AOR.reach(s, valid), {==})))

def nt_true(x: Bool, e: {x == True{} : Bool}) -> {Bool.not(x) == False{} : Bool}:
  match x:
    case True{}:
      {==}
    case False{}:
      L.absurd_ft({Bool.not(False{}) == False{} : Bool}, e)

def nact(+xs: List<&2, T.Fact>, +u: Nat, kf: {F.flag(xs, T.KnownUser{}, u) == False{} : Bool}) -> {Bool.not(Sub.active(xs, u)) == True{} : Bool}:
  %Equal.sym(Bool, F.flag(xs, T.KnownUser{}, u), False{}, kf) : {Bool.not(_ && F.flag(xs, T.Active{}, u) && Bool.not(F.flag(xs, T.SyncDisabled{}, u) || F.flag(xs, T.LocalDisabled{}, u))) == True{} : Bool}
  {==}

def and6(-a: Bool, -b: Bool, -c: Bool, -d: Bool, -e: Bool, -f: Bool, ea: {a == True{} : Bool}, eb: {b == True{} : Bool}, ec: {c == True{} : Bool}, ed: {d == True{} : Bool}, ee: {e == True{} : Bool}, ef: {f == True{} : Bool}) -> {a && b && c && d && e && f == True{} : Bool}:
  Ox.and_true(a && b && c && d && e, f, Ox.and_true(a && b && c && d, e, Ox.and_true(a && b && c, d, Ox.and_true(a && b, c, Ox.and_true(a, b, ea, eb), ec), ed), ee), ef)

def LI.deleted_user_is_final(s, valid, at, u, person, synced, invite, actor, cmd, deleted):
  +d = deleted
  +kf = UL.atf(F.has(R.snapshot(s), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(R.snapshot(s), T.Fact{T.KnownUser{}, u, 0n, 0n}), d, UI.reach(s, valid, u))
  and6(Bool.not(F.flag(R.snapshot(s), T.KnownUser{}, u)), Bool.not(Sub.active(R.snapshot(s), u)), Bool.not(S.succeeds(Kn.apply(s, T.Person{person}, T.EnableUser{u}, at))), Bool.not(S.succeeds(Kn.apply(s, T.Sync{}, T.EnableUser{u}, at))), Bool.not(S.succeeds(Kn.apply(s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at))), S.implies(S.succeeds(Kn.apply(s, actor, cmd, at)), F.flag(R.evolve(R.snapshot(s), actor, cmd), T.UserDeleted{}, u)), L.not_false(F.flag(R.snapshot(s), T.KnownUser{}, u), kf), nact(R.snapshot(s), u, kf), L.not_false(S.succeeds(Kn.apply(s, T.Person{person}, T.EnableUser{u}, at)), Ox.rejected(s, T.Person{person}, T.EnableUser{u}, at, Dec.gate(Sub.active(R.snapshot(s), person), D.valid_then(F.flag(R.snapshot(s), T.KnownUser{}, u), D.require(Sub.admin(R.snapshot(s), person) && Bool.not(F.flag(R.snapshot(s), T.SyncDisabled{}, u)))), T.Forbidden{}, Dec.vt_off(F.flag(R.snapshot(s), T.KnownUser{}, u), D.require(Sub.admin(R.snapshot(s), person) && Bool.not(F.flag(R.snapshot(s), T.SyncDisabled{}, u))), kf)))), L.not_false(S.succeeds(Kn.apply(s, T.Sync{}, T.EnableUser{u}, at)), Ox.rejected(s, T.Sync{}, T.EnableUser{u}, at, Dec.vt_off(F.flag(R.snapshot(s), T.KnownUser{}, u) && F.flag(R.snapshot(s), T.SyncedUser{}, u), T.Permit{}, L.and_false_l(F.flag(R.snapshot(s), T.KnownUser{}, u), F.flag(R.snapshot(s), T.SyncedUser{}, u), kf)))), L.not_false(S.succeeds(Kn.apply(s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at)), Ox.rejected(s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at, Dec.gate_off(Nat.is_gt(u, 0n) && Bool.not(F.flag(R.snapshot(s), T.KnownUser{}, u) || F.flag(R.snapshot(s), T.UserDeleted{}, u)) && Adm.invitation_valid(R.snapshot(s), invite), T.Permit{}, T.Invalid{}, L.and_false_l(Nat.is_gt(u, 0n) && Bool.not(F.flag(R.snapshot(s), T.KnownUser{}, u) || F.flag(R.snapshot(s), T.UserDeleted{}, u)), Adm.invitation_valid(R.snapshot(s), invite), L.and_false_r(Nat.is_gt(u, 0n), Bool.not(F.flag(R.snapshot(s), T.KnownUser{}, u) || F.flag(R.snapshot(s), T.UserDeleted{}, u)), nt_true(F.flag(R.snapshot(s), T.KnownUser{}, u) || F.flag(R.snapshot(s), T.UserDeleted{}, u), L.or_true_r2(F.flag(R.snapshot(s), T.KnownUser{}, u), F.flag(R.snapshot(s), T.UserDeleted{}, u), d))))))), L.or_true_r2(Bool.not(S.succeeds(Kn.apply(s, actor, cmd, at))), F.flag(R.evolve(R.snapshot(s), actor, cmd), T.UserDeleted{}, u), UK.ud_keep(R.snapshot(s), actor, cmd, u, d)))
