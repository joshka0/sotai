import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/reachability.bend as RC
import ../kernel/seed.bend as Seed
import ../kernel/views.bend as V
import ../laws/support.bend as S
import ./logic.bend as L
import ./frame.bend as FR
import ./inv-groups-step.bend as GS
import ./seed-out.bend as SO
import ./ni-lib.bend as NL
import ./ni-reach.bend as NR
import ./ni-move.bend as NM
import ./ts-frame.bend as TF
import ./cu-lib.bend as CL
import ./cu-frame.bend as CF
import ./cu-cmd.bend as CC

def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, iv: {CL.CU(xs) == True{} : Bool}, ni: {NL.NI(xs) == True{} : Bool}, perm: {RC.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {CL.CU(R.evolve(xs, actor, cmd)) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.FirstSignIn{nu, sy, invt}), FR.frame(TF.TC(), xs, actor, T.FirstSignIn{nu, sy, invt}, {==}), iv)
    case T.Grant{+r, +g, +v}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.Grant{r, g, v}), FR.frame(TF.TC(), xs, actor, T.Grant{r, g, v}, {==}), iv)
    case T.Revoke{+r, +g}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.Revoke{r, g}), FR.frame(TF.TC(), xs, actor, T.Revoke{r, g}, {==}), iv)
    case T.Restrict{+r}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.Restrict{r}), FR.frame(TF.TC(), xs, actor, T.Restrict{r}, {==}), iv)
    case T.Unrestrict{+r}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.Unrestrict{r}), FR.frame(TF.TC(), xs, actor, T.Unrestrict{r}, {==}), iv)
    case T.Publish{+r}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.Publish{r}), FR.frame(TF.TC(), xs, actor, T.Publish{r}, {==}), iv)
    case T.Unpublish{+r}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.Unpublish{r}), FR.frame(TF.TC(), xs, actor, T.Unpublish{r}, {==}), iv)
    case T.CreateLink{+r, +e}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.CreateLink{r, e}), FR.frame(TF.TC(), xs, actor, T.CreateLink{r, e}, {==}), iv)
    case T.RevokeLink{+l}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.RevokeLink{l}), FR.frame(TF.TC(), xs, actor, T.RevokeLink{l}, {==}), iv)
    case T.CreateSpace{}:
      CC.cu_space(xs, R.actor_user(xs, actor), ni, iv)
    case T.CreateFolder{+p}:
      CF.cu_frame(F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), R.evolve(xs, actor, T.CreateFolder{p}), FR.folder_out(TF.TC(), F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), A.next_id(xs), actor, {==}), CC.cu_folder(xs, p, ni, iv))
    case T.CreatePage{+p}:
      CC.cu_page(xs, p, ni, iv)
    case T.DeleteResource{+r}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.DeleteResource{r}), FR.frame(TF.TC(), xs, actor, T.DeleteResource{r}, {==}), iv)
    case T.MoveResource{+r, +d}:
      CC.mvk(Nat.is_eq(r, 0n), F.exists(F.field(xs, T.Space{}, r)), F.exists(F.field(xs, T.Folder{}, r)), F.exists(F.field(xs, T.Page{}, r)), xs, r, d, {==}, {==}, {==}, NM.mv_dec(xs, actor, r, d, at, GS.perm_eq(C.decision(xs, actor, T.MoveResource{r, d}, at), perm)), iv)
    case T.CreateGroup{+g, +sy}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), FR.frame(TF.TC(), xs, actor, T.CreateGroup{g, sy}, {==}), iv)
    case T.RenameGroup{+g, +name}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.RenameGroup{g, name}), FR.frame(TF.TC(), xs, actor, T.RenameGroup{g, name}, {==}), iv)
    case T.DeleteGroup{+g}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.DeleteGroup{g}), FR.frame(TF.TC(), xs, actor, T.DeleteGroup{g}, {==}), iv)
    case T.SetMembers{+g, +ms}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.SetMembers{g, ms}), FR.frame(TF.TC(), xs, actor, T.SetMembers{g, ms}, {==}), iv)
    case T.AddMember{+g, +m}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.AddMember{g, m}), FR.frame(TF.TC(), xs, actor, T.AddMember{g, m}, {==}), iv)
    case T.RemoveMember{+g, +m}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.RemoveMember{g, m}), FR.frame(TF.TC(), xs, actor, T.RemoveMember{g, m}, {==}), iv)
    case T.AppointManager{+g, +v}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.AppointManager{g, v}), FR.frame(TF.TC(), xs, actor, T.AppointManager{g, v}, {==}), iv)
    case T.RemoveManager{+g, +v}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.RemoveManager{g, v}), FR.frame(TF.TC(), xs, actor, T.RemoveManager{g, v}, {==}), iv)
    case T.EnableUser{+v}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.EnableUser{v}), FR.frame(TF.TC(), xs, actor, T.EnableUser{v}, {==}), iv)
    case T.DisableUser{+v}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.DisableUser{v}), FR.frame(TF.TC(), xs, actor, T.DisableUser{v}, {==}), iv)
    case T.DeleteUser{+v}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.DeleteUser{v}), FR.frame(TF.TC(), xs, actor, T.DeleteUser{v}, {==}), iv)
    case T.AddAdmin{+v}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.AddAdmin{v}), FR.frame(TF.TC(), xs, actor, T.AddAdmin{v}, {==}), iv)
    case T.RemoveAdmin{+v}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.RemoveAdmin{v}), FR.frame(TF.TC(), xs, actor, T.RemoveAdmin{v}, {==}), iv)
    case T.GrantCreator{+g}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.GrantCreator{g}), FR.frame(TF.TC(), xs, actor, T.GrantCreator{g}, {==}), iv)
    case T.RevokeCreator{+g}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.RevokeCreator{g}), FR.frame(TF.TC(), xs, actor, T.RevokeCreator{g}, {==}), iv)
    case T.CreateAgent{+mx, +sc}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), FR.frame(TF.TC(), xs, actor, T.CreateAgent{mx, sc}, {==}), iv)
    case T.EditAgent{+ag, +mx, +sc}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), FR.frame(TF.TC(), xs, actor, T.EditAgent{ag, mx, sc}, {==}), iv)
    case T.RevokeAgent{+ag}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.RevokeAgent{ag}), FR.frame(TF.TC(), xs, actor, T.RevokeAgent{ag}, {==}), iv)
    case T.ProvisionUser{+nu, +active}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.ProvisionUser{nu, active}), FR.frame(TF.TC(), xs, actor, T.ProvisionUser{nu, active}, {==}), iv)
    case T.ConvertUser{+nu}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.ConvertUser{nu}), FR.frame(TF.TC(), xs, actor, T.ConvertUser{nu}, {==}), iv)
    case T.AdminBatch{+changes}:
      CF.cu_frame(xs, R.evolve(xs, actor, T.AdminBatch{changes}), FR.frame(TF.TC(), xs, actor, T.AdminBatch{changes}, {==}), iv)

def co(r: T.Relation, -o: Nat, -s: Nat, -v: Nat, -t: List<&2, T.Fact>, e: {SO.allout(TF.TC(), T.Fact{r, o, s, v} <> t) == True{} : Bool}, ih: {SO.allout(TF.TC(), t) == True{} : Bool} -> {V.candidates(t) == Nil{} : List<&2, Nat>}) -> {V.candidates(T.Fact{r, o, s, v} <> t) == Nil{} : List<&2, Nat>}:
  match r:
    case T.KnownUser{}:
      ih(e)
    case T.Active{}:
      ih(e)
    case T.Admin{}:
      ih(e)
    case T.CreatorUser{}:
      ih(e)
    case T.CreatorGroup{}:
      ih(e)
    case T.LocalGroup{}:
      ih(e)
    case T.SyncedGroup{}:
      ih(e)
    case T.MemberUser{}:
      ih(e)
    case T.MemberGroup{}:
      ih(e)
    case T.GroupManager{}:
      ih(e)
    case T.Space{}:
      L.absurd_ft({V.candidates(T.Fact{T.Space{}, o, s, v} <> t) == Nil{} : List<&2, Nat>}, e)
    case T.Folder{}:
      L.absurd_ft({V.candidates(T.Fact{T.Folder{}, o, s, v} <> t) == Nil{} : List<&2, Nat>}, e)
    case T.Page{}:
      L.absurd_ft({V.candidates(T.Fact{T.Page{}, o, s, v} <> t) == Nil{} : List<&2, Nat>}, e)
    case T.Tombstone{}:
      ih(e)
    case T.GrantUser{}:
      ih(e)
    case T.GrantGroup{}:
      ih(e)
    case T.Restricted{}:
      ih(e)
    case T.Published{}:
      ih(e)
    case T.AgentOwner{}:
      ih(e)
    case T.AgentMaximum{}:
      ih(e)
    case T.AgentScope{}:
      ih(e)
    case T.AgentBounded{}:
      ih(e)
    case T.AgentRevoked{}:
      ih(e)
    case T.LinkTarget{}:
      ih(e)
    case T.LinkCreator{}:
      ih(e)
    case T.LinkExpiry{}:
      ih(e)
    case T.LinkRevoked{}:
      ih(e)
    case T.FolderCreator{}:
      ih(e)
    case T.GrantAgent{}:
      ih(e)
    case T.RestrictGrant{}:
      ih(e)
    case T.UsedId{}:
      ih(e)
    case T.SyncedUser{}:
      ih(e)
    case T.GroupDeleted{}:
      ih(e)
    case T.SyncDisabled{}:
      ih(e)
    case T.LocalDisabled{}:
      ih(e)
    case T.UserDeleted{}:
      ih(e)

def c_out(xs: List<&2, T.Fact>, e: {SO.allout(TF.TC(), xs) == True{} : Bool}) -> {V.candidates(xs) == Nil{} : List<&2, Nat>}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      co(r, o, s, v, t, e, x => c_out(t, x))

def genesis(+a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, v: {Seed.seed_valid(seed, seed, a, users) == True{} : Bool}) -> {CL.CU(R.snapshot(T.Genesis{a, users, seed})) == True{} : Bool}:
  %Equal.sym(List<&2, Nat>, V.candidates(R.snapshot(T.Genesis{a, users, seed})), Nil{}, c_out(R.snapshot(T.Genesis{a, users, seed}), SO.out_app(TF.TC(), R.directory_facts(users), seed, SO.dir_out(TF.TC(), users, {==}, {==}), SO.seed_out(TF.TC(), seed, seed, a, users, {==}, {==}, {==}, {==}, {==}, v)))) : {S.unique_ids(0n <> _) == True{} : Bool}
  {==}

# Every reachable state lists each candidate id once, and never the instance id.
def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {CL.CU(R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      genesis(a, users, seed, valid)
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      +vb = L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)
      step(R.snapshot(before), actor, cmd, at, reach(before, vb), NR.reach(before, vb), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))
