import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/allocation.bend as A
import ../kernel/users.bend as Users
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
import ./ao-ops.bend as AO

def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, +iv: {U.uq(False{}, [18n], xs) == True{} : Bool}, -perm: {RC.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {U.uq(False{}, [18n], R.evolve(xs, actor, cmd)) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.FirstSignIn{nu, sy, invt}), FR.frame([18n], xs, actor, T.FirstSignIn{nu, sy, invt}, {==}), iv)
    case T.Grant{+r, +g, +v}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.Grant{r, g, v}), FR.frame([18n], xs, actor, T.Grant{r, g, v}, {==}), iv)
    case T.Revoke{+r, +g}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.Revoke{r, g}), FR.frame([18n], xs, actor, T.Revoke{r, g}, {==}), iv)
    case T.Restrict{+r}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.Restrict{r}), FR.frame([18n], xs, actor, T.Restrict{r}, {==}), iv)
    case T.Unrestrict{+r}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.Unrestrict{r}), FR.frame([18n], xs, actor, T.Unrestrict{r}, {==}), iv)
    case T.Publish{+r}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.Publish{r}), FR.frame([18n], xs, actor, T.Publish{r}, {==}), iv)
    case T.Unpublish{+r}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.Unpublish{r}), FR.frame([18n], xs, actor, T.Unpublish{r}, {==}), iv)
    case T.CreateLink{+r, +e}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.CreateLink{r, e}), FR.frame([18n], xs, actor, T.CreateLink{r, e}, {==}), iv)
    case T.RevokeLink{+l}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.RevokeLink{l}), FR.frame([18n], xs, actor, T.RevokeLink{l}, {==}), iv)
    case T.CreateSpace{}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.CreateSpace{}), FR.frame([18n], xs, actor, T.CreateSpace{}, {==}), iv)
    case T.CreateFolder{+p}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.CreateFolder{p}), FR.frame([18n], xs, actor, T.CreateFolder{p}, {==}), iv)
    case T.CreatePage{+p}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.CreatePage{p}), FR.frame([18n], xs, actor, T.CreatePage{p}, {==}), iv)
    case T.DeleteResource{+r}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.DeleteResource{r}), FR.frame([18n], xs, actor, T.DeleteResource{r}, {==}), iv)
    case T.MoveResource{+r, +d}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.MoveResource{r, d}), FR.frame([18n], xs, actor, T.MoveResource{r, d}, {==}), iv)
    case T.CreateGroup{+g, +sy}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), FR.frame([18n], xs, actor, T.CreateGroup{g, sy}, {==}), iv)
    case T.RenameGroup{+g, +name}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.RenameGroup{g, name}), FR.frame([18n], xs, actor, T.RenameGroup{g, name}, {==}), iv)
    case T.DeleteGroup{+g}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.DeleteGroup{g}), FR.frame([18n], xs, actor, T.DeleteGroup{g}, {==}), iv)
    case T.SetMembers{+g, +ms}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.SetMembers{g, ms}), FR.frame([18n], xs, actor, T.SetMembers{g, ms}, {==}), iv)
    case T.AddMember{+g, +m}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.AddMember{g, m}), FR.frame([18n], xs, actor, T.AddMember{g, m}, {==}), iv)
    case T.RemoveMember{+g, +m}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.RemoveMember{g, m}), FR.frame([18n], xs, actor, T.RemoveMember{g, m}, {==}), iv)
    case T.AppointManager{+g, +v}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.AppointManager{g, v}), FR.frame([18n], xs, actor, T.AppointManager{g, v}, {==}), iv)
    case T.RemoveManager{+g, +v}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.RemoveManager{g, v}), FR.frame([18n], xs, actor, T.RemoveManager{g, v}, {==}), iv)
    case T.EnableUser{+v}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.EnableUser{v}), FR.frame([18n], xs, actor, T.EnableUser{v}, {==}), iv)
    case T.DisableUser{+v}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.DisableUser{v}), FR.frame([18n], xs, actor, T.DisableUser{v}, {==}), iv)
    case T.DeleteUser{+v}:
      UO.put_out(False{}, [18n], Users.reserve_agents(xs, v, Users.prune(xs, xs, v)), T.Fact{T.UserDeleted{}, v, 0n, 0n}, {==}, UO2.uq_ra(False{}, [18n], xs, v, Users.prune(xs, xs, v), {==}, UF.uq_pr(False{}, [18n], xs, xs, v, iv)))
    case T.AddAdmin{+v}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.AddAdmin{v}), FR.frame([18n], xs, actor, T.AddAdmin{v}, {==}), iv)
    case T.RemoveAdmin{+v}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.RemoveAdmin{v}), FR.frame([18n], xs, actor, T.RemoveAdmin{v}, {==}), iv)
    case T.GrantCreator{+g}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.GrantCreator{g}), FR.frame([18n], xs, actor, T.GrantCreator{g}, {==}), iv)
    case T.RevokeCreator{+g}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.RevokeCreator{g}), FR.frame([18n], xs, actor, T.RevokeCreator{g}, {==}), iv)
    case T.CreateAgent{+mx, +sc}:
      AO.ao_own(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), A.next_agent(xs), R.actor_user(xs, actor), AO.uq_app_out(False{}, [18n], R.scope_facts(A.next_agent(xs), sc), F.set_field(F.drop_field(F.drop_field(xs, T.AgentScope{}, A.next_agent(xs)), T.AgentBounded{}, A.next_agent(xs)), T.AgentMaximum{}, A.next_agent(xs), mx, 0n), AO.out_sf(A.next_agent(xs), sc), UO.uq_out(False{}, [18n], T.Fact{T.AgentMaximum{}, A.next_agent(xs), mx, 0n}, F.drop_field(F.drop_field(F.drop_field(xs, T.AgentScope{}, A.next_agent(xs)), T.AgentBounded{}, A.next_agent(xs)), T.AgentMaximum{}, A.next_agent(xs)), {==}, UF.uq_df(False{}, [18n], F.drop_field(F.drop_field(xs, T.AgentScope{}, A.next_agent(xs)), T.AgentBounded{}, A.next_agent(xs)), T.AgentMaximum{}, A.next_agent(xs), UF.uq_df(False{}, [18n], F.drop_field(xs, T.AgentScope{}, A.next_agent(xs)), T.AgentBounded{}, A.next_agent(xs), UF.uq_df(False{}, [18n], xs, T.AgentScope{}, A.next_agent(xs), iv))))))
    case T.EditAgent{+ag, +mx, +sc}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), FR.frame([18n], xs, actor, T.EditAgent{ag, mx, sc}, {==}), iv)
    case T.RevokeAgent{+ag}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.RevokeAgent{ag}), FR.frame([18n], xs, actor, T.RevokeAgent{ag}, {==}), iv)
    case T.ProvisionUser{+u, +active}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.ProvisionUser{u, active}), FR.frame([18n], xs, actor, T.ProvisionUser{u, active}, {==}), iv)
    case T.ConvertUser{+u}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.ConvertUser{u}), FR.frame([18n], xs, actor, T.ConvertUser{u}, {==}), iv)
    case T.AdminBatch{+changes}:
      UFr.uq_frame(False{}, [18n], xs, R.evolve(xs, actor, T.AdminBatch{changes}), FR.frame([18n], xs, actor, T.AdminBatch{changes}, {==}), iv)

def genesis(+a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, v: {Seed.seed_valid(seed, seed, a, users) == True{} : Bool}) -> {U.uq(False{}, [18n], R.snapshot(T.Genesis{a, users, seed})) == True{} : Bool}:
  UFr.uq_allout(False{}, [18n], R.snapshot(T.Genesis{a, users, seed}), SO.out_app([18n], R.directory_facts(users), seed, SO.dir_out([18n], users, {==}, {==}), SO.seed_out([18n], seed, seed, a, users, {==}, {==}, {==}, {==}, {==}, v)))

# Every reachable state has at most one owner fact per agent.
def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {U.uq(False{}, [18n], R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      genesis(a, users, seed, valid)
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      step(R.snapshot(before), actor, cmd, at, reach(before, L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))
