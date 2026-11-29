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
import ./proj.bend as P
import ./frame.bend as FR
import ./inv-groups-step.bend as GS
import ./uq-lib.bend as U
import ./rv-lib.bend as RV
import ./rv-frame.bend as RFr
import ./rv-filt.bend as RF
import ./rv-wg.bend as RW
import ./rv-del.bend as RD
import ./rv-rev.bend as RR
import ./rv-grant.bend as RG
import ./batch-rank.bend as BR
import ./outcomes.bend as O
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/delegation.bend as D

def si_acc(sy: Bool, +xs: List<&2, T.Fact>, +nu: Nat, +e: {RV.rv(xs, xs) == True{} : Bool}) -> {RV.rv(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), xs) == True{} : Bool}:
  match sy:
    case True{}:
      RF.rv_put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}, xs, {==}, RF.rv_put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}, xs, {==}, RF.rv_put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}, xs, {==}, e)))
    case False{}:
      RF.rv_put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}, xs, {==}, RF.rv_put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}, xs, {==}, e))

def rs_pick(b: Bool, +xs: List<&2, T.Fact>, +r: Nat, owner: Maybe<&2, Nat>, +e: {RV.rv(xs, xs) == True{} : Bool}) -> {RV.rv(Bool.pick(List<&2, T.Fact>, b, xs, M.manager_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), owner, r, True{})), xs) == True{} : Bool}:
  match b:
    case True{}:
      e
    case False{}:
      RW.rv_mg(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), owner, r, True{}, xs, RF.rv_put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}, xs, {==}, e))

def ur_pick(b: Bool, +xs: List<&2, T.Fact>, +r: Nat, +e: {RV.rv(xs, xs) == True{} : Bool}) -> {RV.rv(Bool.pick(List<&2, T.Fact>, b, M.unrestrict(xs, r), xs), xs) == True{} : Bool}:
  match b:
    case True{}:
      RW.rv_unr(xs, r, xs, e)
    case False{}:
      e

def sc(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, fr: {P.proj([22n], ys) == P.proj([22n], xs) : List<&2, T.Fact>}, e: {RV.rv(ys, xs) == True{} : Bool}) -> {RV.rv(ys, ys) == True{} : Bool}:
  RV.rv_L([22n], ys, ys, xs, {==}, fr, e)

def safe_grantee(+L0: List<&2, T.Fact>, +r: Nat, g: T.Subject, +v: Nat, e: {C.space_grantee(g) == True{} : Bool}) -> {RV.rok(L0, F.numbered_grant(g, r, v)) == True{} : Bool}:
  match g:
    case T.User{u}: {==}
    case T.Group{h}: {==}
    case T.Agent{a}: L.absurd_ft({RV.rok(L0, F.numbered_grant(T.Agent{a}, r, v)) == True{} : Bool}, e)
    case T.Anonymous{}: L.absurd_ft({RV.rok(L0, F.numbered_grant(T.Anonymous{}, r, v)) == True{} : Bool}, e)

def batch_rv(changes: List<&2, T.SpaceChange>, +prefix: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, +index: Nat, +iv: {RV.rv(xs, xs) == True{} : Bool}, e: {C.batch_verdict(C.refusals(changes, prefix, u, index)) == T.Permit{} : T.Decision}) -> {RV.rv(R.change_grants(changes, xs), R.change_grants(changes, xs)) == True{} : Bool}:
  match changes:
    case Nil{}: iv
    case T.SpaceGrant{+r, +g, +v} <> +rest:
      +c : T.SpaceChange = T.SpaceGrant{r, g, v}
      +d = C.masked(prefix, T.Person{u}, R.change_command(c), C.change_decision(prefix, u, c))
      +rs = C.refusals(rest, prefix, u, 1n+index)
      +proof = e
      +valid = BR.valid_then_inv(Nat.is_eq(Tree.node_kind(prefix, r), 2n) && C.space_grantee(g), D.grant_decision(prefix, u, r, g, v, False{}), BR.unmask(prefix, u, c, C.change_decision(prefix, u, c), BR.refused_head(index, d, rs, proof)))
      +next = M.write_grant(xs, g, r, v)
      batch_rv(rest, prefix, next, u, 1n+index, sc(xs, next, FR.frame([22n], xs, T.Person{u}, T.Grant{r, g, v}, {==}), RW.rv_wg(xs, g, r, v, xs, safe_grantee(xs, r, g, v, L.and_r(Nat.is_eq(Tree.node_kind(prefix, r), 2n), C.space_grantee(g), valid)), iv)), BR.refused_tail(index, d, rs, proof))
    case T.SpaceRevoke{+r, +g} <> +rest:
      +c : T.SpaceChange = T.SpaceRevoke{r, g}
      +d = C.masked(prefix, T.Person{u}, R.change_command(c), C.change_decision(prefix, u, c))
      +next = M.write_grant(xs, g, r, 0n)
      batch_rv(rest, prefix, next, u, 1n+index, sc(xs, next, FR.frame([22n], xs, T.Person{u}, T.Revoke{r, g}, {==}), RF.rv_dk(M.clear_origin(xs, g, r), F.numbered_grant(g, r, 0n), xs, RW.rv_co(xs, g, r, xs, iv))), BR.refused_tail(index, d, C.refusals(rest, prefix, u, 1n+index), e))

def batch_rv_step(+xs: List<&2, T.Fact>, actor: T.Actor, +changes: List<&2, T.SpaceChange>, +at: Nat, iv: {RV.rv(xs, xs) == True{} : Bool}, e: {C.decision(xs, actor, T.AdminBatch{changes}, at) == T.Permit{} : T.Decision}) -> {RV.rv(R.change_grants(changes, xs), R.change_grants(changes, xs)) == True{} : Bool}:
  match actor:
    case T.Person{+u}: batch_rv(changes, xs, xs, u, 0n, iv, BR.batch_permit(xs, u, changes, at, e))
    case T.Token{+a}: O.rp_absurd({RV.rv(R.change_grants(changes, xs), R.change_grants(changes, xs)) == True{} : Bool}, T.Forbidden{}, O.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.AdminBatch{changes}, at), T.Forbidden{}, e))
    case T.Sync{}: O.rp_absurd({RV.rv(R.change_grants(changes, xs), R.change_grants(changes, xs)) == True{} : Bool}, T.Forbidden{}, e)
    case T.SignIn{}: O.rp_absurd({RV.rv(R.change_grants(changes, xs), R.change_grants(changes, xs)) == True{} : Bool}, T.Forbidden{}, e)

# Every permitted command keeps revoked agents without grants.
def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, +iv: {RV.rv(xs, xs) == True{} : Bool}, ao: {U.uq(False{}, [18n], xs) == True{} : Bool}, perm: {RC.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {RV.rv(R.evolve(xs, actor, cmd), R.evolve(xs, actor, cmd)) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      sc(xs, R.evolve(xs, actor, T.FirstSignIn{nu, sy, invt}), FR.frame([22n], xs, actor, T.FirstSignIn{nu, sy, invt}, {==}), RW.rv_redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n}), T.Fact{T.SyncedUser{}, nu, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, nu, 0n, 0n}), T.Fact{T.Active{}, nu, 0n, 0n})), nu, invt, xs, si_acc(sy, xs, nu, iv)))
    case T.Grant{+r, +g, +v}:
      sc(xs, R.evolve(xs, actor, T.Grant{r, g, v}), FR.frame([22n], xs, actor, T.Grant{r, g, v}, {==}), RW.rv_wg(xs, g, r, v, xs, RG.gr_hg(xs, actor, r, g, v, at, GS.perm_eq(C.decision(xs, actor, T.Grant{r, g, v}, at), perm)), iv))
    case T.Revoke{+r, +g}:
      sc(xs, R.evolve(xs, actor, T.Revoke{r, g}), FR.frame([22n], xs, actor, T.Revoke{r, g}, {==}), RF.rv_dk(M.clear_origin(xs, g, r), F.numbered_grant(g, r, 0n), xs, RW.rv_co(xs, g, r, xs, iv)))
    case T.Restrict{+r}:
      sc(xs, R.evolve(xs, actor, T.Restrict{r}), FR.frame([22n], xs, actor, T.Restrict{r}, {==}), rs_pick(F.flag(xs, T.Restricted{}, r), xs, r, R.actor_user(xs, actor), iv))
    case T.Unrestrict{+r}:
      sc(xs, R.evolve(xs, actor, T.Unrestrict{r}), FR.frame([22n], xs, actor, T.Unrestrict{r}, {==}), ur_pick(F.flag(xs, T.Restricted{}, r), xs, r, iv))
    case T.Publish{+r}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.Publish{r}), FR.frame(RFr.RC(), xs, actor, T.Publish{r}, {==}), iv)
    case T.Unpublish{+r}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.Unpublish{r}), FR.frame(RFr.RC(), xs, actor, T.Unpublish{r}, {==}), iv)
    case T.CreateLink{+r, +e}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.CreateLink{r, e}), FR.frame(RFr.RC(), xs, actor, T.CreateLink{r, e}, {==}), iv)
    case T.RevokeLink{+l}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.RevokeLink{l}), FR.frame(RFr.RC(), xs, actor, T.RevokeLink{l}, {==}), iv)
    case T.CreateSpace{}:
      sc(xs, R.evolve(xs, actor, T.CreateSpace{}), FR.frame([22n], xs, actor, T.CreateSpace{}, {==}), RW.rv_mg(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), R.actor_user(xs, actor), A.next_id(xs), False{}, xs, RF.rv_put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}, xs, {==}, RF.rv_put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, xs, {==}, iv))))
    case T.CreateFolder{+p}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.CreateFolder{p}), FR.frame(RFr.RC(), xs, actor, T.CreateFolder{p}, {==}), iv)
    case T.CreatePage{+p}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.CreatePage{p}), FR.frame(RFr.RC(), xs, actor, T.CreatePage{p}, {==}), iv)
    case T.DeleteResource{+r}:
      sc(xs, R.evolve(xs, actor, T.DeleteResource{r}), FR.frame([22n], xs, actor, T.DeleteResource{r}, {==}), RF.rv_tb(xs, xs, r, M.prune_subtree(xs, xs, r), xs, RF.rv_pt(xs, xs, r, xs, iv)))
    case T.MoveResource{+r, +d}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.MoveResource{r, d}), FR.frame(RFr.RC(), xs, actor, T.MoveResource{r, d}, {==}), iv)
    case T.CreateGroup{+g, +sy}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), FR.frame(RFr.RC(), xs, actor, T.CreateGroup{g, sy}, {==}), iv)
    case T.RenameGroup{+g, +name}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.RenameGroup{g, name}), FR.frame(RFr.RC(), xs, actor, T.RenameGroup{g, name}, {==}), iv)
    case T.DeleteGroup{+g}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.DeleteGroup{g}), FR.frame(RFr.RC(), xs, actor, T.DeleteGroup{g}, {==}), iv)
    case T.SetMembers{+g, +ms}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.SetMembers{g, ms}), FR.frame(RFr.RC(), xs, actor, T.SetMembers{g, ms}, {==}), iv)
    case T.AddMember{+g, +m}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.AddMember{g, m}), FR.frame(RFr.RC(), xs, actor, T.AddMember{g, m}, {==}), iv)
    case T.RemoveMember{+g, +m}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.RemoveMember{g, m}), FR.frame(RFr.RC(), xs, actor, T.RemoveMember{g, m}, {==}), iv)
    case T.AppointManager{+g, +v}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.AppointManager{g, v}), FR.frame(RFr.RC(), xs, actor, T.AppointManager{g, v}, {==}), iv)
    case T.RemoveManager{+g, +v}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.RemoveManager{g, v}), FR.frame(RFr.RC(), xs, actor, T.RemoveManager{g, v}, {==}), iv)
    case T.EnableUser{+v}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.EnableUser{v}), FR.frame(RFr.RC(), xs, actor, T.EnableUser{v}, {==}), iv)
    case T.DisableUser{+v}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.DisableUser{v}), FR.frame(RFr.RC(), xs, actor, T.DisableUser{v}, {==}), iv)
    case T.DeleteUser{+v}:
      RD.rv_del(xs, v, ao, iv)
    case T.AddAdmin{+v}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.AddAdmin{v}), FR.frame(RFr.RC(), xs, actor, T.AddAdmin{v}, {==}), iv)
    case T.RemoveAdmin{+v}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.RemoveAdmin{v}), FR.frame(RFr.RC(), xs, actor, T.RemoveAdmin{v}, {==}), iv)
    case T.GrantCreator{+g}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.GrantCreator{g}), FR.frame(RFr.RC(), xs, actor, T.GrantCreator{g}, {==}), iv)
    case T.RevokeCreator{+g}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.RevokeCreator{g}), FR.frame(RFr.RC(), xs, actor, T.RevokeCreator{g}, {==}), iv)
    case T.CreateAgent{+mx, +sc}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), FR.frame(RFr.RC(), xs, actor, T.CreateAgent{mx, sc}, {==}), iv)
    case T.EditAgent{+ag, +mx, +sc}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), FR.frame(RFr.RC(), xs, actor, T.EditAgent{ag, mx, sc}, {==}), iv)
    case T.RevokeAgent{+ag}:
      RR.rv_rev(xs, ag, iv)
    case T.ProvisionUser{+u, +active}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.ProvisionUser{u, active}), FR.frame(RFr.RC(), xs, actor, T.ProvisionUser{u, active}, {==}), iv)
    case T.ConvertUser{+u}:
      RFr.rv_frame(xs, R.evolve(xs, actor, T.ConvertUser{u}), FR.frame(RFr.RC(), xs, actor, T.ConvertUser{u}, {==}), iv)

    case T.AdminBatch{+changes}:
      batch_rv_step(xs, actor, changes, at, iv, GS.perm_eq(C.decision(xs, actor, T.AdminBatch{changes}, at), perm))
