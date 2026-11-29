import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/reachability.bend as RC
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./frame.bend as FR
import ./proj-grants.bend as PG
import ./seed-out.bend as SO
import ./ni-lib.bend as NL
import ./ni-reach.bend as NR
import ./ts-frame.bend as TF
import ./pz-reach.bend as PZR
import ./ep-lib.bend as EL
import ./ep-lib2.bend as EL2
import ./ep-new2.bend as EN2
import ./ep-mv4.bend as EM4

def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, iv: {EL.EP(xs) == True{} : Bool}, ni: {NL.NI(xs) == True{} : Bool}, perm: {RC.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {EL.EP(R.evolve(xs, actor, cmd)) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.FirstSignIn{nu, sy, invt}), FR.frame(TF.TC(), xs, actor, T.FirstSignIn{nu, sy, invt}, {==}), iv)
    case T.Grant{+r, +g, +v}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.Grant{r, g, v}), FR.frame(TF.TC(), xs, actor, T.Grant{r, g, v}, {==}), iv)
    case T.Revoke{+r, +g}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.Revoke{r, g}), FR.frame(TF.TC(), xs, actor, T.Revoke{r, g}, {==}), iv)
    case T.Restrict{+r}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.Restrict{r}), FR.frame(TF.TC(), xs, actor, T.Restrict{r}, {==}), iv)
    case T.Unrestrict{+r}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.Unrestrict{r}), FR.frame(TF.TC(), xs, actor, T.Unrestrict{r}, {==}), iv)
    case T.Publish{+r}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.Publish{r}), FR.frame(TF.TC(), xs, actor, T.Publish{r}, {==}), iv)
    case T.Unpublish{+r}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.Unpublish{r}), FR.frame(TF.TC(), xs, actor, T.Unpublish{r}, {==}), iv)
    case T.CreateLink{+r, +e}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.CreateLink{r, e}), FR.frame(TF.TC(), xs, actor, T.CreateLink{r, e}, {==}), iv)
    case T.RevokeLink{+l}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.RevokeLink{l}), FR.frame(TF.TC(), xs, actor, T.RevokeLink{l}, {==}), iv)
    case T.CreateSpace{}:
      EL2.ep_frame(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), R.evolve(xs, actor, T.CreateSpace{}), PG.proj_manager_grant(TF.TC(), F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), R.actor_user(xs, actor), A.next_id(xs), False{}, {==}, {==}, {==}, {==}), EN2.ep_Space(xs, ni, iv))
    case T.CreateFolder{+p}:
      EL2.ep_frame(F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), R.evolve(xs, actor, T.CreateFolder{p}), FR.folder_out(TF.TC(), F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), A.next_id(xs), actor, {==}), EN2.ep_Folder(xs, p, ni, iv, L.and_l(Tree.alive(xs, p), Nat.is_eq(Tree.node_kind(xs, p), 2n) || Nat.is_eq(Tree.node_kind(xs, p), 3n) || (False{} && Nat.is_eq(Tree.node_kind(xs, p), 4n)), PZR.cpv(actor, xs, p, False{}, at, perm))))
    case T.CreatePage{+p}:
      EN2.ep_Page(xs, p, ni, iv, L.and_l(Tree.alive(xs, p), Nat.is_eq(Tree.node_kind(xs, p), 2n) || Nat.is_eq(Tree.node_kind(xs, p), 3n) || (True{} && Nat.is_eq(Tree.node_kind(xs, p), 4n)), PZR.cpv(actor, xs, p, True{}, at, perm)))
    case T.DeleteResource{+r}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.DeleteResource{r}), FR.frame(TF.TC(), xs, actor, T.DeleteResource{r}, {==}), iv)
    case T.MoveResource{+r, +d}:
      EM4.ep_move(actor, xs, r, d, at, perm, iv)
    case T.CreateGroup{+g, +sy}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), FR.frame(TF.TC(), xs, actor, T.CreateGroup{g, sy}, {==}), iv)
    case T.RenameGroup{+g, +name}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.RenameGroup{g, name}), FR.frame(TF.TC(), xs, actor, T.RenameGroup{g, name}, {==}), iv)
    case T.DeleteGroup{+g}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.DeleteGroup{g}), FR.frame(TF.TC(), xs, actor, T.DeleteGroup{g}, {==}), iv)
    case T.SetMembers{+g, +ms}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.SetMembers{g, ms}), FR.frame(TF.TC(), xs, actor, T.SetMembers{g, ms}, {==}), iv)
    case T.AddMember{+g, +m}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.AddMember{g, m}), FR.frame(TF.TC(), xs, actor, T.AddMember{g, m}, {==}), iv)
    case T.RemoveMember{+g, +m}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.RemoveMember{g, m}), FR.frame(TF.TC(), xs, actor, T.RemoveMember{g, m}, {==}), iv)
    case T.AppointManager{+g, +v}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.AppointManager{g, v}), FR.frame(TF.TC(), xs, actor, T.AppointManager{g, v}, {==}), iv)
    case T.RemoveManager{+g, +v}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.RemoveManager{g, v}), FR.frame(TF.TC(), xs, actor, T.RemoveManager{g, v}, {==}), iv)
    case T.EnableUser{+v}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.EnableUser{v}), FR.frame(TF.TC(), xs, actor, T.EnableUser{v}, {==}), iv)
    case T.DisableUser{+v}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.DisableUser{v}), FR.frame(TF.TC(), xs, actor, T.DisableUser{v}, {==}), iv)
    case T.DeleteUser{+v}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.DeleteUser{v}), FR.frame(TF.TC(), xs, actor, T.DeleteUser{v}, {==}), iv)
    case T.AddAdmin{+v}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.AddAdmin{v}), FR.frame(TF.TC(), xs, actor, T.AddAdmin{v}, {==}), iv)
    case T.RemoveAdmin{+v}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.RemoveAdmin{v}), FR.frame(TF.TC(), xs, actor, T.RemoveAdmin{v}, {==}), iv)
    case T.GrantCreator{+g}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.GrantCreator{g}), FR.frame(TF.TC(), xs, actor, T.GrantCreator{g}, {==}), iv)
    case T.RevokeCreator{+g}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.RevokeCreator{g}), FR.frame(TF.TC(), xs, actor, T.RevokeCreator{g}, {==}), iv)
    case T.CreateAgent{+mx, +sc}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), FR.frame(TF.TC(), xs, actor, T.CreateAgent{mx, sc}, {==}), iv)
    case T.EditAgent{+ag, +mx, +sc}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), FR.frame(TF.TC(), xs, actor, T.EditAgent{ag, mx, sc}, {==}), iv)
    case T.RevokeAgent{+ag}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.RevokeAgent{ag}), FR.frame(TF.TC(), xs, actor, T.RevokeAgent{ag}, {==}), iv)
    case T.ProvisionUser{+nu, +active}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.ProvisionUser{nu, active}), FR.frame(TF.TC(), xs, actor, T.ProvisionUser{nu, active}, {==}), iv)
    case T.ConvertUser{+nu}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.ConvertUser{nu}), FR.frame(TF.TC(), xs, actor, T.ConvertUser{nu}, {==}), iv)
    case T.AdminBatch{+changes}:
      EL2.ep_frame(xs, R.evolve(xs, actor, T.AdminBatch{changes}), FR.frame(TF.TC(), xs, actor, T.AdminBatch{changes}, {==}), iv)

def ep_out(scan: List<&2, T.Fact>, +N0: List<&2, T.Fact>, e: {SO.allout(TF.TC(), scan) == True{} : Bool}) -> {EL.ep(scan, N0) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      Ox.and_true(EL.epok(N0, T.Fact{r, o, s, v}), EL.ep(t, N0), L.or_true_l(Bool.not(P.in_fact(TF.TC(), T.Fact{r, o, s, v})), Tree.alive_path(1n+List.length(&2, T.Fact, N0), N0, o), L.and_l(Bool.not(P.in_fact(TF.TC(), T.Fact{r, o, s, v})), SO.allout(TF.TC(), t), e2)), ep_out(t, N0, L.and_r(Bool.not(P.in_fact(TF.TC(), T.Fact{r, o, s, v})), SO.allout(TF.TC(), t), e2)))

# Every node of a reachable state has a finite chain, ignoring tombstones.
def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {EL.EP(R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      ep_out(R.snapshot(T.Genesis{a, users, seed}), P.proj(TF.TC(), R.snapshot(T.Genesis{a, users, seed})), SO.out_app(TF.TC(), R.directory_facts(users), seed, SO.dir_out(TF.TC(), users, {==}, {==}), SO.seed_out(TF.TC(), seed, seed, a, users, {==}, {==}, {==}, {==}, {==}, valid)))
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      +vb = L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)
      step(R.snapshot(before), actor, cmd, at, reach(before, vb), NR.reach(before, vb), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))
