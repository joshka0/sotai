import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/reachability.bend as RC
import ./logic.bend as L
import ./proj.bend as P
import ./frame.bend as FR
import ./inv-admin.bend as IA
import ./admin-zero.bend as Z

def z_dg(xs: List<&2, T.Fact>, +g: Nat, z: {IA.alla(P.proj([5n, 6n], xs)) == True{} : Bool}) -> {IA.alla(P.proj([5n, 6n], M.delete_group(xs, g))) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +z2 = z
      Z.zf([5n, 6n], T.Fact{r, o, u, v}, M.delete_group(t, g), Bool.not(((F.same_relation(r, T.LocalGroup{}) || F.same_relation(r, T.SyncedGroup{}) || F.same_relation(r, T.GroupManager{}) || F.same_relation(r, T.CreatorGroup{}) || F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.MemberGroup{})) && Nat.is_eq(o, g)) || ((F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.MemberGroup{})) && Nat.is_eq(u, g))), Z.zs_h(T.Fact{r, o, u, v}, P.proj([5n, 6n], t), P.in_fact([5n, 6n], T.Fact{r, o, u, v}), z2), z_dg(t, g, Z.zs_t(T.Fact{r, o, u, v}, P.proj([5n, 6n], t), P.in_fact([5n, 6n], T.Fact{r, o, u, v}), z2)))

def z_cg(sy: Bool, +xs: List<&2, T.Fact>, +g: Nat, z: {IA.alla(P.proj([5n, 6n], xs)) == True{} : Bool}) -> {IA.alla(P.proj([5n, 6n], F.put(xs, T.Fact{Bool.pick(T.Relation, sy, T.SyncedGroup{}, T.LocalGroup{}), g, 0n, 0n}))) == True{} : Bool}:
  match sy:
    case True{}:
      Z.z_rm([5n, 6n], xs, T.Fact{T.SyncedGroup{}, g, 0n, 0n}, z)
    case False{}:
      Z.z_rm([5n, 6n], xs, T.Fact{T.LocalGroup{}, g, 0n, 0n}, z)

def z_fr(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, fr: {P.proj([5n, 6n], ys) == P.proj([5n, 6n], xs) : List<&2, T.Fact>}, z: {IA.alla(P.proj([5n, 6n], xs)) == True{} : Bool}) -> {IA.alla(P.proj([5n, 6n], ys)) == True{} : Bool}:
  %Equal.sym(List<&2, T.Fact>, P.proj([5n, 6n], ys), P.proj([5n, 6n], xs), fr) : {IA.alla(_) == True{} : Bool}
  z

# Every permitted command keeps group facts field-free.
def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, -at: Nat, +iv: {IA.alla(P.proj([5n, 6n], xs)) == True{} : Bool}, -perm: {RC.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {IA.alla(P.proj([5n, 6n], R.evolve(xs, actor, cmd))) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      z_fr(xs, R.evolve(xs, actor, T.FirstSignIn{nu, sy, invt}), FR.frame([5n, 6n], xs, actor, T.FirstSignIn{nu, sy, invt}, {==}), iv)
    case T.Grant{+r, +g, +v}:
      z_fr(xs, R.evolve(xs, actor, T.Grant{r, g, v}), FR.frame([5n, 6n], xs, actor, T.Grant{r, g, v}, {==}), iv)
    case T.Revoke{+r, +g}:
      z_fr(xs, R.evolve(xs, actor, T.Revoke{r, g}), FR.frame([5n, 6n], xs, actor, T.Revoke{r, g}, {==}), iv)
    case T.Restrict{+r}:
      z_fr(xs, R.evolve(xs, actor, T.Restrict{r}), FR.frame([5n, 6n], xs, actor, T.Restrict{r}, {==}), iv)
    case T.Unrestrict{+r}:
      z_fr(xs, R.evolve(xs, actor, T.Unrestrict{r}), FR.frame([5n, 6n], xs, actor, T.Unrestrict{r}, {==}), iv)
    case T.Publish{+r}:
      z_fr(xs, R.evolve(xs, actor, T.Publish{r}), FR.frame([5n, 6n], xs, actor, T.Publish{r}, {==}), iv)
    case T.Unpublish{+r}:
      z_fr(xs, R.evolve(xs, actor, T.Unpublish{r}), FR.frame([5n, 6n], xs, actor, T.Unpublish{r}, {==}), iv)
    case T.CreateLink{+r, +e}:
      z_fr(xs, R.evolve(xs, actor, T.CreateLink{r, e}), FR.frame([5n, 6n], xs, actor, T.CreateLink{r, e}, {==}), iv)
    case T.RevokeLink{+l}:
      z_fr(xs, R.evolve(xs, actor, T.RevokeLink{l}), FR.frame([5n, 6n], xs, actor, T.RevokeLink{l}, {==}), iv)
    case T.CreateSpace{}:
      z_fr(xs, R.evolve(xs, actor, T.CreateSpace{}), FR.frame([5n, 6n], xs, actor, T.CreateSpace{}, {==}), iv)
    case T.CreateFolder{+p}:
      z_fr(xs, R.evolve(xs, actor, T.CreateFolder{p}), FR.frame([5n, 6n], xs, actor, T.CreateFolder{p}, {==}), iv)
    case T.CreatePage{+p}:
      z_fr(xs, R.evolve(xs, actor, T.CreatePage{p}), FR.frame([5n, 6n], xs, actor, T.CreatePage{p}, {==}), iv)
    case T.DeleteResource{+r}:
      z_fr(xs, R.evolve(xs, actor, T.DeleteResource{r}), FR.frame([5n, 6n], xs, actor, T.DeleteResource{r}, {==}), iv)
    case T.MoveResource{+r, +d}:
      z_fr(xs, R.evolve(xs, actor, T.MoveResource{r, d}), FR.frame([5n, 6n], xs, actor, T.MoveResource{r, d}, {==}), iv)
    case T.CreateGroup{+g, +sy}:
      z_cg(sy, xs, g, iv)
    case T.RenameGroup{+g, +name}:
      z_fr(xs, R.evolve(xs, actor, T.RenameGroup{g, name}), FR.frame([5n, 6n], xs, actor, T.RenameGroup{g, name}, {==}), iv)
    case T.DeleteGroup{+g}:
      z_dg(xs, g, iv)
    case T.SetMembers{+g, +ms}:
      z_fr(xs, R.evolve(xs, actor, T.SetMembers{g, ms}), FR.frame([5n, 6n], xs, actor, T.SetMembers{g, ms}, {==}), iv)
    case T.AddMember{+g, +m}:
      z_fr(xs, R.evolve(xs, actor, T.AddMember{g, m}), FR.frame([5n, 6n], xs, actor, T.AddMember{g, m}, {==}), iv)
    case T.RemoveMember{+g, +m}:
      z_fr(xs, R.evolve(xs, actor, T.RemoveMember{g, m}), FR.frame([5n, 6n], xs, actor, T.RemoveMember{g, m}, {==}), iv)
    case T.AppointManager{+g, +v}:
      z_fr(xs, R.evolve(xs, actor, T.AppointManager{g, v}), FR.frame([5n, 6n], xs, actor, T.AppointManager{g, v}, {==}), iv)
    case T.RemoveManager{+g, +v}:
      z_fr(xs, R.evolve(xs, actor, T.RemoveManager{g, v}), FR.frame([5n, 6n], xs, actor, T.RemoveManager{g, v}, {==}), iv)
    case T.EnableUser{+v}:
      z_fr(xs, R.evolve(xs, actor, T.EnableUser{v}), FR.frame([5n, 6n], xs, actor, T.EnableUser{v}, {==}), iv)
    case T.DisableUser{+v}:
      z_fr(xs, R.evolve(xs, actor, T.DisableUser{v}), FR.frame([5n, 6n], xs, actor, T.DisableUser{v}, {==}), iv)
    case T.DeleteUser{+v}:
      z_fr(xs, R.evolve(xs, actor, T.DeleteUser{v}), FR.frame([5n, 6n], xs, actor, T.DeleteUser{v}, {==}), iv)
    case T.AddAdmin{+v}:
      z_fr(xs, R.evolve(xs, actor, T.AddAdmin{v}), FR.frame([5n, 6n], xs, actor, T.AddAdmin{v}, {==}), iv)
    case T.RemoveAdmin{+v}:
      z_fr(xs, R.evolve(xs, actor, T.RemoveAdmin{v}), FR.frame([5n, 6n], xs, actor, T.RemoveAdmin{v}, {==}), iv)
    case T.GrantCreator{+g}:
      z_fr(xs, R.evolve(xs, actor, T.GrantCreator{g}), FR.frame([5n, 6n], xs, actor, T.GrantCreator{g}, {==}), iv)
    case T.RevokeCreator{+g}:
      z_fr(xs, R.evolve(xs, actor, T.RevokeCreator{g}), FR.frame([5n, 6n], xs, actor, T.RevokeCreator{g}, {==}), iv)
    case T.CreateAgent{+mx, +sc}:
      z_fr(xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), FR.frame([5n, 6n], xs, actor, T.CreateAgent{mx, sc}, {==}), iv)
    case T.EditAgent{+ag, +mx, +sc}:
      z_fr(xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), FR.frame([5n, 6n], xs, actor, T.EditAgent{ag, mx, sc}, {==}), iv)
    case T.RevokeAgent{+ag}:
      z_fr(xs, R.evolve(xs, actor, T.RevokeAgent{ag}), FR.frame([5n, 6n], xs, actor, T.RevokeAgent{ag}, {==}), iv)
    case T.ProvisionUser{+nu, +active}:
      z_fr(xs, R.evolve(xs, actor, T.ProvisionUser{nu, active}), FR.frame([5n, 6n], xs, actor, T.ProvisionUser{nu, active}, {==}), iv)
    case T.ConvertUser{+nu}:
      z_fr(xs, R.evolve(xs, actor, T.ConvertUser{nu}), FR.frame([5n, 6n], xs, actor, T.ConvertUser{nu}, {==}), iv)
    case T.AdminBatch{+changes}:
      z_fr(xs, R.evolve(xs, actor, T.AdminBatch{changes}), FR.frame([5n, 6n], xs, actor, T.AdminBatch{changes}, {==}), iv)
