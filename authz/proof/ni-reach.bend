import Base
import ../kernel/types.bend as T
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/reachability.bend as RC
import ./logic.bend as L
import ./frame.bend as FR
import ./inv-groups-step.bend as GS
import ./ni-lib.bend as NL
import ./ni-lib2.bend as NL2
import ./ni-cmd.bend as NC
import ./ni-del.bend as ND
import ./ni-move.bend as NM
import ./ni-gen.bend as NG

def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, +iv: {NL.NI(xs) == True{} : Bool}, perm: {RC.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {NL.NI(R.evolve(xs, actor, cmd)) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.FirstSignIn{nu, sy, invt}), FR.frame(NL.NC(), xs, actor, T.FirstSignIn{nu, sy, invt}, {==}), iv)
    case T.Grant{+r, +g, +v}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.Grant{r, g, v}), FR.frame(NL.NC(), xs, actor, T.Grant{r, g, v}, {==}), iv)
    case T.Revoke{+r, +g}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.Revoke{r, g}), FR.frame(NL.NC(), xs, actor, T.Revoke{r, g}, {==}), iv)
    case T.Restrict{+r}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.Restrict{r}), FR.frame(NL.NC(), xs, actor, T.Restrict{r}, {==}), iv)
    case T.Unrestrict{+r}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.Unrestrict{r}), FR.frame(NL.NC(), xs, actor, T.Unrestrict{r}, {==}), iv)
    case T.Publish{+r}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.Publish{r}), FR.frame(NL.NC(), xs, actor, T.Publish{r}, {==}), iv)
    case T.Unpublish{+r}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.Unpublish{r}), FR.frame(NL.NC(), xs, actor, T.Unpublish{r}, {==}), iv)
    case T.CreateLink{+r, +e}:
      NC.ni_link(xs, r, R.actor_user(xs, actor), e, iv)
    case T.RevokeLink{+l}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.RevokeLink{l}), FR.frame(NL.NC(), xs, actor, T.RevokeLink{l}, {==}), iv)
    case T.CreateSpace{}:
      NC.ni_space(xs, R.actor_user(xs, actor), iv)
    case T.CreateFolder{+p}:
      NC.ni_folder_creator(xs, p, actor, iv)
    case T.CreatePage{+p}:
      NC.ni_page(xs, p, iv)
    case T.DeleteResource{+r}:
      ND.ni_del(xs, r, FR.frame([29n], xs, actor, T.DeleteResource{r}, {==}), iv)
    case T.MoveResource{+r, +d}:
      NM.ni_move(xs, r, d, NM.mv_dec(xs, actor, r, d, at, GS.perm_eq(C.decision(xs, actor, T.MoveResource{r, d}, at), perm)), FR.frame([29n], xs, actor, T.MoveResource{r, d}, {==}), iv)
    case T.CreateGroup{+g, +sy}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), FR.frame(NL.NC(), xs, actor, T.CreateGroup{g, sy}, {==}), iv)
    case T.RenameGroup{+g, +name}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.RenameGroup{g, name}), FR.frame(NL.NC(), xs, actor, T.RenameGroup{g, name}, {==}), iv)
    case T.DeleteGroup{+g}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.DeleteGroup{g}), FR.frame(NL.NC(), xs, actor, T.DeleteGroup{g}, {==}), iv)
    case T.SetMembers{+g, +ms}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.SetMembers{g, ms}), FR.frame(NL.NC(), xs, actor, T.SetMembers{g, ms}, {==}), iv)
    case T.AddMember{+g, +m}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.AddMember{g, m}), FR.frame(NL.NC(), xs, actor, T.AddMember{g, m}, {==}), iv)
    case T.RemoveMember{+g, +m}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.RemoveMember{g, m}), FR.frame(NL.NC(), xs, actor, T.RemoveMember{g, m}, {==}), iv)
    case T.AppointManager{+g, +v}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.AppointManager{g, v}), FR.frame(NL.NC(), xs, actor, T.AppointManager{g, v}, {==}), iv)
    case T.RemoveManager{+g, +v}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.RemoveManager{g, v}), FR.frame(NL.NC(), xs, actor, T.RemoveManager{g, v}, {==}), iv)
    case T.EnableUser{+v}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.EnableUser{v}), FR.frame(NL.NC(), xs, actor, T.EnableUser{v}, {==}), iv)
    case T.DisableUser{+v}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.DisableUser{v}), FR.frame(NL.NC(), xs, actor, T.DisableUser{v}, {==}), iv)
    case T.DeleteUser{+v}:
      ND.ni_user(xs, v, FR.frame([29n], xs, actor, T.DeleteUser{v}, {==}), iv)
    case T.AddAdmin{+v}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.AddAdmin{v}), FR.frame(NL.NC(), xs, actor, T.AddAdmin{v}, {==}), iv)
    case T.RemoveAdmin{+v}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.RemoveAdmin{v}), FR.frame(NL.NC(), xs, actor, T.RemoveAdmin{v}, {==}), iv)
    case T.GrantCreator{+g}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.GrantCreator{g}), FR.frame(NL.NC(), xs, actor, T.GrantCreator{g}, {==}), iv)
    case T.RevokeCreator{+g}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.RevokeCreator{g}), FR.frame(NL.NC(), xs, actor, T.RevokeCreator{g}, {==}), iv)
    case T.CreateAgent{+mx, +sc}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), FR.frame(NL.NC(), xs, actor, T.CreateAgent{mx, sc}, {==}), iv)
    case T.EditAgent{+ag, +mx, +sc}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), FR.frame(NL.NC(), xs, actor, T.EditAgent{ag, mx, sc}, {==}), iv)
    case T.RevokeAgent{+ag}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.RevokeAgent{ag}), FR.frame(NL.NC(), xs, actor, T.RevokeAgent{ag}, {==}), iv)
    case T.ProvisionUser{+nu, +active}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.ProvisionUser{nu, active}), FR.frame(NL.NC(), xs, actor, T.ProvisionUser{nu, active}, {==}), iv)
    case T.ConvertUser{+nu}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.ConvertUser{nu}), FR.frame(NL.NC(), xs, actor, T.ConvertUser{nu}, {==}), iv)

    case T.AdminBatch{+changes}:
      NL2.ni_frame(xs, R.evolve(xs, actor, T.AdminBatch{changes}), FR.frame(NL.NC(), xs, actor, T.AdminBatch{changes}, {==}), iv)

# Every reachable state keeps node ids below the next free id.
def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {NL.NI(R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      NG.ni_genesis(a, users, seed, valid)
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      step(R.snapshot(before), actor, cmd, at, reach(before, L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))
