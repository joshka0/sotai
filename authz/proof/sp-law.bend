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
import ../laws/admission.bend as Admission

# Identity commands change SyncedUser only for their target id.

def fes(+a: Nat, +b: Nat, ne: {Nat.is_eq(a, b) == False{} : Bool}) -> {F.fact_eq(T.Fact{T.SyncedUser{}, a, 0n, 0n}, T.Fact{T.SyncedUser{}, b, 0n, 0n}) == False{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(a, b), False{}, ne) : {(_ && True{}) && True{} == False{} : Bool}
  {==}

def kp_su(+xs: List<&2, T.Fact>, +v: Nat, +u: Nat) -> {F.has(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}) == F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}) : Bool}:
  Equal.trans(Bool, F.has(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.has(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}), H.has_put_other(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}, T.Fact{T.SyncedUser{}, u, 0n, 0n}, {==}, {==}), H.has_put_other(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}, T.Fact{T.SyncedUser{}, u, 0n, 0n}, {==}, {==}))

def acc_su(sy: Bool, +xs: List<&2, T.Fact>, +v: Nat, +u: Nat, +ne: {Nat.is_eq(v, u) == False{} : Bool}) -> {F.has(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.SyncedUser{}, v, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n})), T.Fact{T.SyncedUser{}, u, 0n, 0n}) == F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}) : Bool}:
  match sy:
    case True{}:
      Equal.trans(Bool, F.has(F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.SyncedUser{}, v, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.has(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}), H.has_put_other(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.SyncedUser{}, v, 0n, 0n}, T.Fact{T.SyncedUser{}, u, 0n, 0n}, fes(v, u, ne), fes(u, v, Equal.trans(Bool, Nat.is_eq(u, v), Nat.is_eq(v, u), False{}, N.is_eq_sym(u, v), ne))), kp_su(xs, v, u))
    case False{}:
      kp_su(xs, v, u)

def su_admit(+xs: List<&2, T.Fact>, +v: Nat, +sy: Bool, +inv: Maybe<&2, T.Invitation>, +u: Nat, ne: {Nat.is_eq(v, u) == False{} : Bool}) -> {F.has(Adm.admit(xs, v, sy, inv), T.Fact{T.SyncedUser{}, u, 0n, 0n}) == F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}) : Bool}:
  Equal.trans(Bool, F.has(Adm.admit(xs, v, sy, inv), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.has(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.SyncedUser{}, v, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n})), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}), AF.has_tr([30n], Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.SyncedUser{}, v, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n})), Adm.admit(xs, v, sy, inv), T.Fact{T.SyncedUser{}, u, 0n, 0n}, PG.proj_redeem([30n], xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.SyncedUser{}, v, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n})), v, inv, {==}, {==}, {==}, {==}), {==}), acc_su(sy, xs, v, u, ne))

def stale_su(+xs: List<&2, T.Fact>, +v: Nat, +u: Nat, ne: {Nat.is_eq(v, u) == False{} : Bool}) -> {LI.stale_user_fact(xs, v, T.Fact{T.SyncedUser{}, u, 0n, 0n}) == False{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(u, v), False{}, Equal.trans(Bool, Nat.is_eq(u, v), Nat.is_eq(v, u), False{}, N.is_eq_sym(u, v), ne)) : {(_ && True{}) || (Nat.is_eq(0n, v) && False{}) || (LI.owned(xs, u, v) && False{}) || False{} == False{} : Bool}
  DU.or4f(False{}, Nat.is_eq(0n, v), LI.owned(xs, u, v), LI.owned(xs, 0n, v))

def or_f(a: Bool, -G: Type, e: {a || False{} == True{} : Bool}, ea: {a == False{} : Bool}) -> G:
  match a:
    case True{}:
      L.absurd(G, ea)
    case False{}:
      L.absurd_ft(G, e)

def sd2(c: Bool, +xs: List<&2, T.Fact>, +v: Nat, +u: Nat, +ao: {U.uq(False{}, [18n], xs) == True{} : Bool}, ec: {F.has(Users.delete(xs, v), T.Fact{T.SyncedUser{}, u, 0n, 0n}) == c : Bool}, eb: {F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}) == False{} : Bool}) -> {c == False{} : Bool}:
  match c:
    case False{}:
      {==}
    case True{}:
      or_f(F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}), {True{} == False{} : Bool}, L.and_r(Bool.not(LI.stale_user_fact(xs, v, T.Fact{T.SyncedUser{}, u, 0n, 0n})), F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}) || LI.deletion_added_fact(xs, v, T.Fact{T.SyncedUser{}, u, 0n, 0n}), DF.part_a(xs, v, T.Fact{T.SyncedUser{}, u, 0n, 0n}, ao, ec)), eb)

# Deleting another user keeps this user's provenance flag, true or false.
def sd(b: Bool, +xs: List<&2, T.Fact>, +v: Nat, +u: Nat, +ao: {U.uq(False{}, [18n], xs) == True{} : Bool}, +ne: {Nat.is_eq(v, u) == False{} : Bool}, eb: {F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}) == b : Bool}) -> {F.has(Users.delete(xs, v), T.Fact{T.SyncedUser{}, u, 0n, 0n}) == b : Bool}:
  match b:
    case True{}:
      DF.part_b(xs, v, T.Fact{T.SyncedUser{}, u, 0n, 0n}, Ox.and_true(Bool.not(LI.stale_user_fact(xs, v, T.Fact{T.SyncedUser{}, u, 0n, 0n})), F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}), L.not_false(LI.stale_user_fact(xs, v, T.Fact{T.SyncedUser{}, u, 0n, 0n}), stale_su(xs, v, u, ne)), eb))
    case False{}:
      sd2(F.has(Users.delete(xs, v), T.Fact{T.SyncedUser{}, u, 0n, 0n}), xs, v, u, ao, {==}, eb)

def provision_su(+xs: List<&2, T.Fact>, +v: Nat, active: Bool, +u: Nat, +ne: {Nat.is_eq(v, u) == False{} : Bool}) -> {F.flag(Users.provision(xs, v, active), T.SyncedUser{}, u) == F.flag(xs, T.SyncedUser{}, u) : Bool}:
  match active:
    case True{}:
      acc_su(True{}, xs, v, u, ne)
    case False{}:
      Equal.trans(Bool, F.flag(Users.provision(xs, v, False{}), T.SyncedUser{}, u), F.flag(Users.provision(xs, v, True{}), T.SyncedUser{}, u), F.flag(xs, T.SyncedUser{}, u), H.has_put_other(Users.provision(xs, v, True{}), T.Fact{T.SyncDisabled{}, v, 0n, 0n}, T.Fact{T.SyncedUser{}, u, 0n, 0n}, {==}, {==}), acc_su(True{}, xs, v, u, ne))

def sp(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +u: Nat, +ao: {U.uq(False{}, [18n], xs) == True{} : Bool}, +nt: {Admission.provenance_target(cmd, u) == False{} : Bool}) -> {F.flag(R.evolve(xs, actor, cmd), T.SyncedUser{}, u) == F.flag(xs, T.SyncedUser{}, u) : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      su_admit(xs, nu, sy, invt, u, nt)
    case T.Grant{+r, +g, +v}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.Grant{r, g, v}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.Grant{r, g, v}, {==}), {==})
    case T.Revoke{+r, +g}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.Revoke{r, g}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.Revoke{r, g}, {==}), {==})
    case T.Restrict{+r}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.Restrict{r}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.Restrict{r}, {==}), {==})
    case T.Unrestrict{+r}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.Unrestrict{r}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.Unrestrict{r}, {==}), {==})
    case T.Publish{+r}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.Publish{r}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.Publish{r}, {==}), {==})
    case T.Unpublish{+r}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.Unpublish{r}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.Unpublish{r}, {==}), {==})
    case T.CreateLink{+r, +e}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.CreateLink{r, e}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.CreateLink{r, e}, {==}), {==})
    case T.RevokeLink{+l}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.RevokeLink{l}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.RevokeLink{l}, {==}), {==})
    case T.CreateSpace{}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.CreateSpace{}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.CreateSpace{}, {==}), {==})
    case T.CreateFolder{+p}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.CreateFolder{p}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.CreateFolder{p}, {==}), {==})
    case T.CreatePage{+p}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.CreatePage{p}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.CreatePage{p}, {==}), {==})
    case T.DeleteResource{+r}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.DeleteResource{r}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.DeleteResource{r}, {==}), {==})
    case T.MoveResource{+r, +dst}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.MoveResource{r, dst}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.MoveResource{r, dst}, {==}), {==})
    case T.CreateGroup{+g, +sy}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.CreateGroup{g, sy}, {==}), {==})
    case T.RenameGroup{+g, +name}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.RenameGroup{g, name}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.RenameGroup{g, name}, {==}), {==})
    case T.DeleteGroup{+g}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.DeleteGroup{g}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.DeleteGroup{g}, {==}), {==})
    case T.SetMembers{+g, +ms}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.SetMembers{g, ms}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.SetMembers{g, ms}, {==}), {==})
    case T.AddMember{+g, +m}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.AddMember{g, m}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.AddMember{g, m}, {==}), {==})
    case T.RemoveMember{+g, +m}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.RemoveMember{g, m}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.RemoveMember{g, m}, {==}), {==})
    case T.AppointManager{+g, +v}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.AppointManager{g, v}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.AppointManager{g, v}, {==}), {==})
    case T.RemoveManager{+g, +v}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.RemoveManager{g, v}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.RemoveManager{g, v}, {==}), {==})
    case T.EnableUser{+v}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.EnableUser{v}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.EnableUser{v}, {==}), {==})
    case T.DisableUser{+v}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.DisableUser{v}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.DisableUser{v}, {==}), {==})
    case T.DeleteUser{+v}:
      sd(F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}), xs, v, u, ao, nt, {==})
    case T.AddAdmin{+v}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.AddAdmin{v}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.AddAdmin{v}, {==}), {==})
    case T.RemoveAdmin{+v}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.RemoveAdmin{v}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.RemoveAdmin{v}, {==}), {==})
    case T.GrantCreator{+g}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.GrantCreator{g}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.GrantCreator{g}, {==}), {==})
    case T.RevokeCreator{+g}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.RevokeCreator{g}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.RevokeCreator{g}, {==}), {==})
    case T.CreateAgent{+mx, +sc}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.CreateAgent{mx, sc}, {==}), {==})
    case T.EditAgent{+ag, +mx, +sc}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.EditAgent{ag, mx, sc}, {==}), {==})
    case T.RevokeAgent{+ag}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.RevokeAgent{ag}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.RevokeAgent{ag}, {==}), {==})

    case T.ProvisionUser{+nu, +active}:
      provision_su(xs, nu, active, u, nt)
    case T.ConvertUser{+nu}:
      H.has_put_other(xs, T.Fact{T.SyncedUser{}, nu, 0n, 0n}, T.Fact{T.SyncedUser{}, u, 0n, 0n}, fes(nu, u, nt), fes(u, nu, Equal.trans(Bool, Nat.is_eq(u, nu), Nat.is_eq(nu, u), False{}, N.is_eq_sym(u, nu), nt)))
    case T.AdminBatch{+changes}:
      AF.has_tr([30n], xs, R.evolve(xs, actor, T.AdminBatch{changes}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, FR.frame([30n], xs, actor, T.AdminBatch{changes}, {==}), {==})

def Admission.synced_provenance_is_fixed(s, valid, at, actor, cmd, u, accepted, unchanged_target):
  sp(R.snapshot(s), actor, cmd, u, AOR.reach(s, valid), unchanged_target)
