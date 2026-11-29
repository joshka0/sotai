import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/allocation.bend as A
import ../kernel/users.bend as Users
import ../kernel/mutations.bend as M
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/reachability.bend as RC
import ./logic.bend as L
import ./has.bend as H
import ./proj.bend as P
import ./proj-grants.bend as PG
import ./frame.bend as FR
import ./uq-lib.bend as U
import ./rr-lib.bend as RR
import ./rr-frame.bend as RFr
import ./rr-filt.bend as RF
import ./rr-wg.bend as RW
import ./rr-norg2.bend as N2
import ./rr-unr.bend as UN
import ./rr-del.bend as RD

def sc16(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, fr: {P.proj([16n], ys) == P.proj([16n], xs) : List<&2, T.Fact>}, e: {RR.rr(ys, xs) == True{} : Bool}) -> {RR.rr(ys, ys) == True{} : Bool}:
  RR.rr_L([16n], ys, ys, xs, {==}, fr, e)

def si_acc(sy: Bool, +xs: List<&2, T.Fact>, +nu: Nat, +e: {RR.rr(xs, xs) == True{} : Bool}) -> {RR.rr(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), xs) == True{} : Bool}:
  match sy:
    case True{}:
      RF.rr_put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}, xs, {==}, RF.rr_put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}, xs, {==}, RF.rr_put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}, xs, {==}, e)))
    case False{}:
      RF.rr_put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}, xs, {==}, RF.rr_put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}, xs, {==}, e))

def rs_pick(b: Bool, +xs: List<&2, T.Fact>, +r: Nat, +owner: Maybe<&2, Nat>, +e: {RR.rr(xs, xs) == True{} : Bool}) -> {RR.rr(Bool.pick(List<&2, T.Fact>, b, xs, M.manager_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), owner, r, True{})), Bool.pick(List<&2, T.Fact>, b, xs, M.manager_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), owner, r, True{}))) == True{} : Bool}:
  match b:
    case True{}:
      e
    case False{}:
      RR.rr_L([16n], M.manager_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), owner, r, True{}), M.manager_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), owner, r, True{}), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), {==}, PG.proj_manager_grant([16n], F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), owner, r, True{}, {==}, {==}, {==}, {==}), RW.rr_mgt(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), owner, r, F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), H.put_self(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), RF.rr_put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}, F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), {==}, RR.rr_Lput(xs, xs, T.Fact{T.Restricted{}, r, 0n, 0n}, e))))

def ur_pick(b: Bool, +xs: List<&2, T.Fact>, +r: Nat, +e: {RR.rr(xs, xs) == True{} : Bool}, +uq: {U.uq(False{}, [28n], xs) == True{} : Bool}) -> {RR.rr(Bool.pick(List<&2, T.Fact>, b, M.unrestrict(xs, r), xs), Bool.pick(List<&2, T.Fact>, b, M.unrestrict(xs, r), xs)) == True{} : Bool}:
  match b:
    case True{}:
      UN.rr_Lrm(F.remove(M.restore_origin(xs, r, F.field(xs, T.RestrictGrant{}, r)), T.Fact{T.Restricted{}, r, 0n, 0n}), M.restore_origin(xs, r, F.field(xs, T.RestrictGrant{}, r)), r, RR.rr_L([16n], F.remove(M.restore_origin(xs, r, F.field(xs, T.RestrictGrant{}, r)), T.Fact{T.Restricted{}, r, 0n, 0n}), M.restore_origin(xs, r, F.field(xs, T.RestrictGrant{}, r)), xs, {==}, UN.fr_ro(xs, r, F.field(xs, T.RestrictGrant{}, r)), RF.rr_rm(M.restore_origin(xs, r, F.field(xs, T.RestrictGrant{}, r)), T.Fact{T.Restricted{}, r, 0n, 0n}, xs, RW.rr_ro(xs, r, F.field(xs, T.RestrictGrant{}, r), xs, e))), N2.ng_rm(M.restore_origin(xs, r, F.field(xs, T.RestrictGrant{}, r)), T.Fact{T.Restricted{}, r, 0n, 0n}, r, UN.ro_norg(F.field(xs, T.RestrictGrant{}, r), xs, r, {==}, uq)))
    case False{}:
      e

def batch_rr(changes: List<&2, T.SpaceChange>, +xs: List<&2, T.Fact>, +iv: {RR.rr(xs, xs) == True{} : Bool}) -> {RR.rr(R.change_grants(changes, xs), R.change_grants(changes, xs)) == True{} : Bool}:
  match changes:
    case Nil{}: iv
    case T.SpaceGrant{+r, +g, +v} <> rest:
      batch_rr(rest, M.write_grant(xs, g, r, v), sc16(xs, M.write_grant(xs, g, r, v), FR.frame([16n], xs, T.Sync{}, T.Grant{r, g, v}, {==}), RW.rr_wg(xs, g, r, v, xs, iv)))
    case T.SpaceRevoke{+r, +g} <> rest:
      batch_rr(rest, M.write_grant(xs, g, r, 0n), sc16(xs, M.write_grant(xs, g, r, 0n), FR.frame([16n], xs, T.Sync{}, T.Revoke{r, g}, {==}), RW.rr_wg(xs, g, r, 0n, xs, iv)))

# Every permitted command keeps origins on restricted resources only.
def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, +iv: {RR.rr(xs, xs) == True{} : Bool}, +uq: {U.uq(False{}, [28n], xs) == True{} : Bool}, -perm: {RC.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {RR.rr(R.evolve(xs, actor, cmd), R.evolve(xs, actor, cmd)) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      sc16(xs, R.evolve(xs, actor, T.FirstSignIn{nu, sy, invt}), FR.frame([16n], xs, actor, T.FirstSignIn{nu, sy, invt}, {==}), RW.rr_redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), nu, invt, xs, si_acc(sy, xs, nu, iv)))
    case T.Grant{+r, +g, +v}:
      sc16(xs, R.evolve(xs, actor, T.Grant{r, g, v}), FR.frame([16n], xs, actor, T.Grant{r, g, v}, {==}), RW.rr_wg(xs, g, r, v, xs, iv))
    case T.Revoke{+r, +g}:
      sc16(xs, R.evolve(xs, actor, T.Revoke{r, g}), FR.frame([16n], xs, actor, T.Revoke{r, g}, {==}), RW.rr_wg(xs, g, r, 0n, xs, iv))
    case T.Restrict{+r}:
      rs_pick(F.flag(xs, T.Restricted{}, r), xs, r, R.actor_user(xs, actor), iv)
    case T.Unrestrict{+r}:
      ur_pick(F.flag(xs, T.Restricted{}, r), xs, r, iv, uq)
    case T.Publish{+r}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.Publish{r}), FR.frame(RFr.RRC(), xs, actor, T.Publish{r}, {==}), iv)
    case T.Unpublish{+r}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.Unpublish{r}), FR.frame(RFr.RRC(), xs, actor, T.Unpublish{r}, {==}), iv)
    case T.CreateLink{+r, +e}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.CreateLink{r, e}), FR.frame(RFr.RRC(), xs, actor, T.CreateLink{r, e}, {==}), iv)
    case T.RevokeLink{+l}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.RevokeLink{l}), FR.frame(RFr.RRC(), xs, actor, T.RevokeLink{l}, {==}), iv)
    case T.CreateSpace{}:
      sc16(xs, R.evolve(xs, actor, T.CreateSpace{}), FR.frame([16n], xs, actor, T.CreateSpace{}, {==}), RW.rr_mgf(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), R.actor_user(xs, actor), A.next_id(xs), xs, RF.rr_put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}, xs, {==}, RF.rr_put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, xs, {==}, iv))))
    case T.CreateFolder{+p}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.CreateFolder{p}), FR.frame(RFr.RRC(), xs, actor, T.CreateFolder{p}, {==}), iv)
    case T.CreatePage{+p}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.CreatePage{p}), FR.frame(RFr.RRC(), xs, actor, T.CreatePage{p}, {==}), iv)
    case T.DeleteResource{+r}:
      RD.rr_del(xs, r, iv)
    case T.MoveResource{+r, +d}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.MoveResource{r, d}), FR.frame(RFr.RRC(), xs, actor, T.MoveResource{r, d}, {==}), iv)
    case T.CreateGroup{+g, +sy}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), FR.frame(RFr.RRC(), xs, actor, T.CreateGroup{g, sy}, {==}), iv)
    case T.RenameGroup{+g, +name}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.RenameGroup{g, name}), FR.frame(RFr.RRC(), xs, actor, T.RenameGroup{g, name}, {==}), iv)
    case T.DeleteGroup{+g}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.DeleteGroup{g}), FR.frame(RFr.RRC(), xs, actor, T.DeleteGroup{g}, {==}), iv)
    case T.SetMembers{+g, +ms}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.SetMembers{g, ms}), FR.frame(RFr.RRC(), xs, actor, T.SetMembers{g, ms}, {==}), iv)
    case T.AddMember{+g, +m}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.AddMember{g, m}), FR.frame(RFr.RRC(), xs, actor, T.AddMember{g, m}, {==}), iv)
    case T.RemoveMember{+g, +m}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.RemoveMember{g, m}), FR.frame(RFr.RRC(), xs, actor, T.RemoveMember{g, m}, {==}), iv)
    case T.AppointManager{+g, +v}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.AppointManager{g, v}), FR.frame(RFr.RRC(), xs, actor, T.AppointManager{g, v}, {==}), iv)
    case T.RemoveManager{+g, +v}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.RemoveManager{g, v}), FR.frame(RFr.RRC(), xs, actor, T.RemoveManager{g, v}, {==}), iv)
    case T.EnableUser{+v}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.EnableUser{v}), FR.frame(RFr.RRC(), xs, actor, T.EnableUser{v}, {==}), iv)
    case T.DisableUser{+v}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.DisableUser{v}), FR.frame(RFr.RRC(), xs, actor, T.DisableUser{v}, {==}), iv)
    case T.DeleteUser{+v}:
      sc16(xs, R.evolve(xs, actor, T.DeleteUser{v}), FR.frame([16n], xs, actor, T.DeleteUser{v}, {==}), RF.rr_put(Users.reserve_agents(xs, v, Users.prune(xs, xs, v)), T.Fact{T.UserDeleted{}, v, 0n, 0n}, xs, {==}, RF.rr_ra(xs, v, Users.prune(xs, xs, v), xs, RF.rr_pr(xs, xs, v, xs, iv))))
    case T.AddAdmin{+v}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.AddAdmin{v}), FR.frame(RFr.RRC(), xs, actor, T.AddAdmin{v}, {==}), iv)
    case T.RemoveAdmin{+v}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.RemoveAdmin{v}), FR.frame(RFr.RRC(), xs, actor, T.RemoveAdmin{v}, {==}), iv)
    case T.GrantCreator{+g}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.GrantCreator{g}), FR.frame(RFr.RRC(), xs, actor, T.GrantCreator{g}, {==}), iv)
    case T.RevokeCreator{+g}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.RevokeCreator{g}), FR.frame(RFr.RRC(), xs, actor, T.RevokeCreator{g}, {==}), iv)
    case T.CreateAgent{+mx, +sc}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), FR.frame(RFr.RRC(), xs, actor, T.CreateAgent{mx, sc}, {==}), iv)
    case T.EditAgent{+ag, +mx, +sc}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), FR.frame(RFr.RRC(), xs, actor, T.EditAgent{ag, mx, sc}, {==}), iv)
    case T.RevokeAgent{+ag}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.RevokeAgent{ag}), FR.frame(RFr.RRC(), xs, actor, T.RevokeAgent{ag}, {==}), iv)
    case T.ProvisionUser{+nu, +active}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.ProvisionUser{nu, active}), FR.frame(RFr.RRC(), xs, actor, T.ProvisionUser{nu, active}, {==}), iv)
    case T.ConvertUser{+nu}:
      RFr.rr_frame(xs, R.evolve(xs, actor, T.ConvertUser{nu}), FR.frame(RFr.RRC(), xs, actor, T.ConvertUser{nu}, {==}), iv)

    case T.AdminBatch{+changes}:
      batch_rr(changes, xs, iv)
