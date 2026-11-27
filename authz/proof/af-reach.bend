import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/reachability.bend as RC
import ../kernel/seed.bend as Seed
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./frame.bend as FR
import ./seed-out.bend as SO
import ./af-lib.bend as AL
import ./af-frame.bend as AFr
import ./af-cmd.bend as ACm
import ./af-cmd2.bend as AC2
import ./af-del2.bend as AD2
import ./af-dec.bend as ADc

def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, iv: {AL.AF(xs) == True{} : Bool}, perm: {RC.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {AL.AF(R.evolve(xs, actor, cmd)) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.FirstSignIn{nu, sy, invt}), FR.frame(AL.AGC(), xs, actor, T.FirstSignIn{nu, sy, invt}, {==}), iv)
    case T.Grant{+r, +g, +v}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.Grant{r, g, v}), FR.frame(AL.AGC(), xs, actor, T.Grant{r, g, v}, {==}), iv)
    case T.Revoke{+r, +g}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.Revoke{r, g}), FR.frame(AL.AGC(), xs, actor, T.Revoke{r, g}, {==}), iv)
    case T.Restrict{+r}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.Restrict{r}), FR.frame(AL.AGC(), xs, actor, T.Restrict{r}, {==}), iv)
    case T.Unrestrict{+r}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.Unrestrict{r}), FR.frame(AL.AGC(), xs, actor, T.Unrestrict{r}, {==}), iv)
    case T.Publish{+r}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.Publish{r}), FR.frame(AL.AGC(), xs, actor, T.Publish{r}, {==}), iv)
    case T.Unpublish{+r}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.Unpublish{r}), FR.frame(AL.AGC(), xs, actor, T.Unpublish{r}, {==}), iv)
    case T.CreateLink{+r, +e}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.CreateLink{r, e}), FR.frame(AL.AGC(), xs, actor, T.CreateLink{r, e}, {==}), iv)
    case T.RevokeLink{+l}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.RevokeLink{l}), FR.frame(AL.AGC(), xs, actor, T.RevokeLink{l}, {==}), iv)
    case T.CreateSpace{}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.CreateSpace{}), FR.frame(AL.AGC(), xs, actor, T.CreateSpace{}, {==}), iv)
    case T.CreateFolder{+p}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.CreateFolder{p}), FR.frame(AL.AGC(), xs, actor, T.CreateFolder{p}, {==}), iv)
    case T.CreatePage{+p}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.CreatePage{p}), FR.frame(AL.AGC(), xs, actor, T.CreatePage{p}, {==}), iv)
    case T.DeleteResource{+r}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.DeleteResource{r}), FR.frame(AL.AGC(), xs, actor, T.DeleteResource{r}, {==}), iv)
    case T.MoveResource{+r, +d}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.MoveResource{r, d}), FR.frame(AL.AGC(), xs, actor, T.MoveResource{r, d}, {==}), iv)
    case T.CreateGroup{+g, +sy}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), FR.frame(AL.AGC(), xs, actor, T.CreateGroup{g, sy}, {==}), iv)
    case T.RenameGroup{+g, +name}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.RenameGroup{g, name}), FR.frame(AL.AGC(), xs, actor, T.RenameGroup{g, name}, {==}), iv)
    case T.DeleteGroup{+g}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.DeleteGroup{g}), FR.frame(AL.AGC(), xs, actor, T.DeleteGroup{g}, {==}), iv)
    case T.SetMembers{+g, +ms}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.SetMembers{g, ms}), FR.frame(AL.AGC(), xs, actor, T.SetMembers{g, ms}, {==}), iv)
    case T.AddMember{+g, +m}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.AddMember{g, m}), FR.frame(AL.AGC(), xs, actor, T.AddMember{g, m}, {==}), iv)
    case T.RemoveMember{+g, +m}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.RemoveMember{g, m}), FR.frame(AL.AGC(), xs, actor, T.RemoveMember{g, m}, {==}), iv)
    case T.AppointManager{+g, +v}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.AppointManager{g, v}), FR.frame(AL.AGC(), xs, actor, T.AppointManager{g, v}, {==}), iv)
    case T.RemoveManager{+g, +v}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.RemoveManager{g, v}), FR.frame(AL.AGC(), xs, actor, T.RemoveManager{g, v}, {==}), iv)
    case T.EnableUser{+v}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.EnableUser{v}), FR.frame(AL.AGC(), xs, actor, T.EnableUser{v}, {==}), iv)
    case T.DisableUser{+v}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.DisableUser{v}), FR.frame(AL.AGC(), xs, actor, T.DisableUser{v}, {==}), iv)
    case T.DeleteUser{+v}:
      AD2.af_del(xs, v, iv)
    case T.AddAdmin{+v}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.AddAdmin{v}), FR.frame(AL.AGC(), xs, actor, T.AddAdmin{v}, {==}), iv)
    case T.RemoveAdmin{+v}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.RemoveAdmin{v}), FR.frame(AL.AGC(), xs, actor, T.RemoveAdmin{v}, {==}), iv)
    case T.GrantCreator{+g}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.GrantCreator{g}), FR.frame(AL.AGC(), xs, actor, T.GrantCreator{g}, {==}), iv)
    case T.RevokeCreator{+g}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.RevokeCreator{g}), FR.frame(AL.AGC(), xs, actor, T.RevokeCreator{g}, {==}), iv)
    case T.CreateAgent{+mx, +sc}:
      ACm.af_create(xs, R.actor_user(xs, actor), mx, sc, ADc.ca_owner(actor, xs, mx, sc, at, perm), FR.frame([18n], xs, actor, T.EditAgent{A.next_agent(xs), mx, sc}, {==}), FR.frame([22n], xs, actor, T.CreateAgent{mx, sc}, {==}), iv)
    case T.EditAgent{+ag, +mx, +sc}:
      AC2.af_edit(xs, actor, ag, mx, sc, ADc.ed_known(actor, xs, ag, mx, sc, at, perm), iv)
    case T.RevokeAgent{+ag}:
      AC2.af_rev(xs, actor, ag, iv)
    case T.ProvisionUser{+u, +active}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.ProvisionUser{u, active}), FR.frame(AL.AGC(), xs, actor, T.ProvisionUser{u, active}, {==}), iv)
    case T.ConvertUser{+u}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.ConvertUser{u}), FR.frame(AL.AGC(), xs, actor, T.ConvertUser{u}, {==}), iv)
    case T.AdminBatch{+changes}:
      AFr.af_frame(xs, R.evolve(xs, actor, T.AdminBatch{changes}), FR.frame(AL.AGC(), xs, actor, T.AdminBatch{changes}, {==}), iv)

def af_out(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>, e: {SO.allout(AL.AFC(), scan) == True{} : Bool}) -> {AL.af(scan, L0) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      Ox.and_true(AL.afok(L0, T.Fact{r, o, s, v}), AL.af(t, L0), L.or_true_l(Bool.not(Sub.nat_member(AL.AFC(), F.relation_code(r))), AL.reg(L0, o), L.and_l(Bool.not(P.in_fact(AL.AFC(), T.Fact{r, o, s, v})), SO.allout(AL.AFC(), t), e2)), af_out(t, L0, L.and_r(Bool.not(P.in_fact(AL.AFC(), T.Fact{r, o, s, v})), SO.allout(AL.AFC(), t), e2)))

def genesis(+a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, v: {Seed.seed_valid(seed, seed, a, users) == True{} : Bool}) -> {AL.AF(R.snapshot(T.Genesis{a, users, seed})) == True{} : Bool}:
  af_out(R.snapshot(T.Genesis{a, users, seed}), R.snapshot(T.Genesis{a, users, seed}), SO.out_app(AL.AFC(), R.directory_facts(users), seed, SO.dir_out(AL.AFC(), users, {==}, {==}), SO.seed_out(AL.AFC(), seed, seed, a, users, {==}, {==}, {==}, {==}, {==}, v)))

# Every scope and ceiling fact of a reachable state names a registered agent.
def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {AL.AF(R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      genesis(a, users, seed, valid)
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      step(R.snapshot(before), actor, cmd, at, reach(before, L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))
