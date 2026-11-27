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

# Only DeleteUser writes UserDeleted, and it never removes a tombstone.
def ud_keep(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +u: Nat, +d: {F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}) == True{} : Bool}) -> {F.has(R.evolve(xs, actor, cmd), T.Fact{T.UserDeleted{}, u, 0n, 0n}) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.FirstSignIn{nu, sy, invt}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.FirstSignIn{nu, sy, invt}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.FirstSignIn{nu, sy, invt}, {==}), {==}), d)
    case T.Grant{+r, +g, +v}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.Grant{r, g, v}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.Grant{r, g, v}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.Grant{r, g, v}, {==}), {==}), d)
    case T.Revoke{+r, +g}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.Revoke{r, g}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.Revoke{r, g}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.Revoke{r, g}, {==}), {==}), d)
    case T.Restrict{+r}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.Restrict{r}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.Restrict{r}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.Restrict{r}, {==}), {==}), d)
    case T.Unrestrict{+r}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.Unrestrict{r}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.Unrestrict{r}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.Unrestrict{r}, {==}), {==}), d)
    case T.Publish{+r}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.Publish{r}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.Publish{r}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.Publish{r}, {==}), {==}), d)
    case T.Unpublish{+r}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.Unpublish{r}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.Unpublish{r}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.Unpublish{r}, {==}), {==}), d)
    case T.CreateLink{+r, +e}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.CreateLink{r, e}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.CreateLink{r, e}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.CreateLink{r, e}, {==}), {==}), d)
    case T.RevokeLink{+l}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.RevokeLink{l}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.RevokeLink{l}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.RevokeLink{l}, {==}), {==}), d)
    case T.CreateSpace{}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.CreateSpace{}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.CreateSpace{}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.CreateSpace{}, {==}), {==}), d)
    case T.CreateFolder{+p}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.CreateFolder{p}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.CreateFolder{p}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.CreateFolder{p}, {==}), {==}), d)
    case T.CreatePage{+p}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.CreatePage{p}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.CreatePage{p}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.CreatePage{p}, {==}), {==}), d)
    case T.DeleteResource{+r}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.DeleteResource{r}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.DeleteResource{r}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.DeleteResource{r}, {==}), {==}), d)
    case T.MoveResource{+r, +dst}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.MoveResource{r, dst}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.MoveResource{r, dst}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.MoveResource{r, dst}, {==}), {==}), d)
    case T.CreateGroup{+g, +sy}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.CreateGroup{g, sy}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.CreateGroup{g, sy}, {==}), {==}), d)
    case T.RenameGroup{+g, +name}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.RenameGroup{g, name}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.RenameGroup{g, name}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.RenameGroup{g, name}, {==}), {==}), d)
    case T.DeleteGroup{+g}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.DeleteGroup{g}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.DeleteGroup{g}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.DeleteGroup{g}, {==}), {==}), d)
    case T.SetMembers{+g, +ms}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.SetMembers{g, ms}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.SetMembers{g, ms}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.SetMembers{g, ms}, {==}), {==}), d)
    case T.AddMember{+g, +m}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.AddMember{g, m}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.AddMember{g, m}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.AddMember{g, m}, {==}), {==}), d)
    case T.RemoveMember{+g, +m}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.RemoveMember{g, m}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.RemoveMember{g, m}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.RemoveMember{g, m}, {==}), {==}), d)
    case T.AppointManager{+g, +v}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.AppointManager{g, v}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.AppointManager{g, v}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.AppointManager{g, v}, {==}), {==}), d)
    case T.RemoveManager{+g, +v}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.RemoveManager{g, v}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.RemoveManager{g, v}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.RemoveManager{g, v}, {==}), {==}), d)
    case T.EnableUser{+v}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.EnableUser{v}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.EnableUser{v}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.EnableUser{v}, {==}), {==}), d)
    case T.DisableUser{+v}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.DisableUser{v}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.DisableUser{v}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.DisableUser{v}, {==}), {==}), d)
    case T.DeleteUser{+v}:
      DF.part_b(xs, v, T.Fact{T.UserDeleted{}, u, 0n, 0n}, Ox.and_true(Bool.not(LI.stale_user_fact(xs, v, T.Fact{T.UserDeleted{}, u, 0n, 0n})), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), L.not_false(LI.stale_user_fact(xs, v, T.Fact{T.UserDeleted{}, u, 0n, 0n}), DU.or4f(Nat.is_eq(u, v), Nat.is_eq(0n, v), LI.owned(xs, u, v), LI.owned(xs, 0n, v))), d))
    case T.AddAdmin{+v}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.AddAdmin{v}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.AddAdmin{v}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.AddAdmin{v}, {==}), {==}), d)
    case T.RemoveAdmin{+v}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.RemoveAdmin{v}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.RemoveAdmin{v}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.RemoveAdmin{v}, {==}), {==}), d)
    case T.GrantCreator{+g}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.GrantCreator{g}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.GrantCreator{g}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.GrantCreator{g}, {==}), {==}), d)
    case T.RevokeCreator{+g}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.RevokeCreator{g}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.RevokeCreator{g}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.RevokeCreator{g}, {==}), {==}), d)
    case T.CreateAgent{+mx, +sc}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.CreateAgent{mx, sc}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.CreateAgent{mx, sc}, {==}), {==}), d)
    case T.EditAgent{+ag, +mx, +sc}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.EditAgent{ag, mx, sc}, {==}), {==}), d)
    case T.RevokeAgent{+ag}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.RevokeAgent{ag}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.RevokeAgent{ag}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.RevokeAgent{ag}, {==}), {==}), d)
    case T.ProvisionUser{+nu, +active}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.ProvisionUser{nu, active}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.ProvisionUser{nu, active}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.ProvisionUser{nu, active}, {==}), {==}), d)
    case T.ConvertUser{+nu}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.ConvertUser{nu}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.ConvertUser{nu}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.ConvertUser{nu}, {==}), {==}), d)
    case T.AdminBatch{+changes}:
      Equal.trans(Bool, F.has(R.evolve(xs, actor, T.AdminBatch{changes}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), True{}, AF.has_tr([34n], xs, R.evolve(xs, actor, T.AdminBatch{changes}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.AdminBatch{changes}, {==}), {==}), d)
