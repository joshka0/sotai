import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/allocation.bend as A
import ../kernel/users.bend as Users
import ../kernel/mutations.bend as M
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/reachability.bend as RC
import ../kernel/seed.bend as Seed
import ./logic.bend as L
import ./frame.bend as FR
import ./uq-lib.bend as U
import ./uq-filt.bend as UF
import ./uq-ops.bend as UO
import ./uq-ops2.bend as UO2
import ./uq-frame.bend as UFr
import ./seed-out.bend as SO
import ./ru-wg.bend as RW

def si_acc(sy: Bool, +xs: List<&2, T.Fact>, +nu: Nat, +e: {U.uq(False{}, [28n], xs) == True{} : Bool}) -> {U.uq(False{}, [28n], Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}))) == True{} : Bool}:
  match sy:
    case True{}:
      UO.put_out(False{}, [28n], F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}, {==}, UO.put_out(False{}, [28n], F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}, {==}, UO.put_out(False{}, [28n], xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}, {==}, e)))
    case False{}:
      UO.put_out(False{}, [28n], F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}, {==}, UO.put_out(False{}, [28n], xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}, {==}, e))

def rs_pick(b: Bool, +xs: List<&2, T.Fact>, +r: Nat, owner: Maybe<&2, Nat>, +e: {U.uq(False{}, [28n], xs) == True{} : Bool}) -> {U.uq(False{}, [28n], Bool.pick(List<&2, T.Fact>, b, xs, M.manager_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), owner, r, True{}))) == True{} : Bool}:
  match b:
    case True{}:
      e
    case False{}:
      RW.ru_mg(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), owner, r, True{}, UO.put_out(False{}, [28n], xs, T.Fact{T.Restricted{}, r, 0n, 0n}, {==}, e))

def ur_pick(b: Bool, +xs: List<&2, T.Fact>, +r: Nat, +e: {U.uq(False{}, [28n], xs) == True{} : Bool}) -> {U.uq(False{}, [28n], Bool.pick(List<&2, T.Fact>, b, M.unrestrict(xs, r), xs)) == True{} : Bool}:
  match b:
    case True{}:
      UF.uq_rm(False{}, [28n], M.restore_origin(xs, r, F.field(xs, T.RestrictGrant{}, r)), T.Fact{T.Restricted{}, r, 0n, 0n}, RW.ru_ro(xs, r, F.field(xs, T.RestrictGrant{}, r), e))
    case False{}:
      e

def batch_uq(changes: List<&2, T.SpaceChange>, +xs: List<&2, T.Fact>, iv: {U.uq(False{}, [28n], xs) == True{} : Bool}) -> {U.uq(False{}, [28n], R.change_grants(changes, xs)) == True{} : Bool}:
  match changes:
    case Nil{}: iv
    case T.SpaceGrant{+r, +g, +v} <> rest:
      batch_uq(rest, M.write_grant(xs, g, r, v), RW.ru_wg(xs, g, r, v, iv))
    case T.SpaceRevoke{+r, +g} <> rest:
      batch_uq(rest, M.write_grant(xs, g, r, 0n), RW.ru_wg(xs, g, r, 0n, iv))

def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, +iv: {U.uq(False{}, [28n], xs) == True{} : Bool}, -perm: {RC.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {U.uq(False{}, [28n], R.evolve(xs, actor, cmd)) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      RW.ru_redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), nu, invt, si_acc(sy, xs, nu, iv))
    case T.Grant{+r, +g, +v}:
      RW.ru_wg(xs, g, r, v, iv)
    case T.Revoke{+r, +g}:
      RW.ru_wg(xs, g, r, 0n, iv)
    case T.Restrict{+r}:
      rs_pick(F.flag(xs, T.Restricted{}, r), xs, r, R.actor_user(xs, actor), iv)
    case T.Unrestrict{+r}:
      ur_pick(F.flag(xs, T.Restricted{}, r), xs, r, iv)
    case T.Publish{+r}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.Publish{r}), FR.frame([28n], xs, actor, T.Publish{r}, {==}), iv)
    case T.Unpublish{+r}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.Unpublish{r}), FR.frame([28n], xs, actor, T.Unpublish{r}, {==}), iv)
    case T.CreateLink{+r, +e}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.CreateLink{r, e}), FR.frame([28n], xs, actor, T.CreateLink{r, e}, {==}), iv)
    case T.RevokeLink{+l}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.RevokeLink{l}), FR.frame([28n], xs, actor, T.RevokeLink{l}, {==}), iv)
    case T.CreateSpace{}:
      RW.ru_mg(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), R.actor_user(xs, actor), A.next_id(xs), False{}, UO.put_out(False{}, [28n], F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}, {==}, UO.put_out(False{}, [28n], xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, {==}, iv)))
    case T.CreateFolder{+p}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.CreateFolder{p}), FR.frame([28n], xs, actor, T.CreateFolder{p}, {==}), iv)
    case T.CreatePage{+p}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.CreatePage{p}), FR.frame([28n], xs, actor, T.CreatePage{p}, {==}), iv)
    case T.DeleteResource{+r}:
      UO2.uq_tb(False{}, [28n], xs, xs, r, M.prune_subtree(xs, xs, r), {==}, UF.uq_pt(False{}, [28n], xs, xs, r, iv))
    case T.MoveResource{+r, +d}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.MoveResource{r, d}), FR.frame([28n], xs, actor, T.MoveResource{r, d}, {==}), iv)
    case T.CreateGroup{+g, +sy}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), FR.frame([28n], xs, actor, T.CreateGroup{g, sy}, {==}), iv)
    case T.RenameGroup{+g, +name}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.RenameGroup{g, name}), FR.frame([28n], xs, actor, T.RenameGroup{g, name}, {==}), iv)
    case T.DeleteGroup{+g}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.DeleteGroup{g}), FR.frame([28n], xs, actor, T.DeleteGroup{g}, {==}), iv)
    case T.SetMembers{+g, +ms}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.SetMembers{g, ms}), FR.frame([28n], xs, actor, T.SetMembers{g, ms}, {==}), iv)
    case T.AddMember{+g, +m}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.AddMember{g, m}), FR.frame([28n], xs, actor, T.AddMember{g, m}, {==}), iv)
    case T.RemoveMember{+g, +m}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.RemoveMember{g, m}), FR.frame([28n], xs, actor, T.RemoveMember{g, m}, {==}), iv)
    case T.AppointManager{+g, +v}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.AppointManager{g, v}), FR.frame([28n], xs, actor, T.AppointManager{g, v}, {==}), iv)
    case T.RemoveManager{+g, +v}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.RemoveManager{g, v}), FR.frame([28n], xs, actor, T.RemoveManager{g, v}, {==}), iv)
    case T.EnableUser{+v}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.EnableUser{v}), FR.frame([28n], xs, actor, T.EnableUser{v}, {==}), iv)
    case T.DisableUser{+v}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.DisableUser{v}), FR.frame([28n], xs, actor, T.DisableUser{v}, {==}), iv)
    case T.DeleteUser{+v}:
      UO.put_out(False{}, [28n], Users.reserve_agents(xs, v, Users.prune(xs, xs, v)), T.Fact{T.UserDeleted{}, v, 0n, 0n}, {==}, UO2.uq_ra(False{}, [28n], xs, v, Users.prune(xs, xs, v), {==}, UF.uq_pr(False{}, [28n], xs, xs, v, iv)))
    case T.AddAdmin{+v}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.AddAdmin{v}), FR.frame([28n], xs, actor, T.AddAdmin{v}, {==}), iv)
    case T.RemoveAdmin{+v}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.RemoveAdmin{v}), FR.frame([28n], xs, actor, T.RemoveAdmin{v}, {==}), iv)
    case T.GrantCreator{+g}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.GrantCreator{g}), FR.frame([28n], xs, actor, T.GrantCreator{g}, {==}), iv)
    case T.RevokeCreator{+g}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.RevokeCreator{g}), FR.frame([28n], xs, actor, T.RevokeCreator{g}, {==}), iv)
    case T.CreateAgent{+mx, +sc}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), FR.frame([28n], xs, actor, T.CreateAgent{mx, sc}, {==}), iv)
    case T.EditAgent{+ag, +mx, +sc}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), FR.frame([28n], xs, actor, T.EditAgent{ag, mx, sc}, {==}), iv)
    case T.RevokeAgent{+ag}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.RevokeAgent{ag}), FR.frame([28n], xs, actor, T.RevokeAgent{ag}, {==}), iv)
    case T.ProvisionUser{+nu, +active}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.ProvisionUser{nu, active}), FR.frame([28n], xs, actor, T.ProvisionUser{nu, active}, {==}), iv)
    case T.ConvertUser{+nu}:
      UFr.uq_frame(False{}, [28n], xs, R.evolve(xs, actor, T.ConvertUser{nu}), FR.frame([28n], xs, actor, T.ConvertUser{nu}, {==}), iv)

    case T.AdminBatch{+changes}:
      batch_uq(changes, xs, iv)

def genesis(+a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, v: {Seed.seed_valid(seed, seed, a, users) == True{} : Bool}) -> {U.uq(False{}, [28n], R.snapshot(T.Genesis{a, users, seed})) == True{} : Bool}:
  UFr.uq_allout(False{}, [28n], R.snapshot(T.Genesis{a, users, seed}), SO.out_app([28n], R.directory_facts(users), seed, SO.dir_out([28n], users, {==}, {==}), SO.seed_out([28n], seed, seed, a, users, {==}, {==}, {==}, {==}, {==}, v)))

# Every reachable state has at most one restriction origin per resource.
def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {U.uq(False{}, [28n], R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      genesis(a, users, seed, valid)
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      step(R.snapshot(before), actor, cmd, at, reach(before, L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))
