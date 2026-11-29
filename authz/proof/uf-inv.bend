import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/reachability.bend as RC
import ../kernel/admission.bend as Adm
import ../kernel/users.bend as Users
import ../kernel/subjects.bend as Sub
import ../kernel/seed.bend as Seed
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./delete-law.bend as DL
import ./has.bend as H
import ./admin-facts.bend as AF
import ./frame.bend as FR
import ./seed-out.bend as SO
import ./uq-lib.bend as U
import ./ao-reach.bend as AOR
import ./inv-groups-step.bend as IGS
import ./uf-lib.bend as UL

def provision_fd(+xs: List<&2, T.Fact>, actor: T.Actor, +v: Nat, +active: Bool, -at: Nat, dec: {C.decision(xs, actor, T.ProvisionUser{v, active}, at) == T.Permit{} : T.Decision}) -> {F.flag(xs, T.UserDeleted{}, v) == False{} : Bool}:
  match actor:
    case T.Person{+p}:
      Ox.rp_absurd({F.flag(xs, T.UserDeleted{}, v) == False{} : Bool}, T.Forbidden{}, Ox.gate_inv(Sub.active(xs, p), C.person_decision(xs, p, T.ProvisionUser{v, active}, at), T.Forbidden{}, dec))
    case T.Token{+a}:
      Ox.rp_absurd({F.flag(xs, T.UserDeleted{}, v) == False{} : Bool}, T.Forbidden{}, Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.ProvisionUser{v, active}, at), T.Forbidden{}, dec))
    case T.Sync{}:
      L.or_false_r(F.flag(xs, T.KnownUser{}, v), F.flag(xs, T.UserDeleted{}, v), L.not_true(F.flag(xs, T.KnownUser{}, v) || F.flag(xs, T.UserDeleted{}, v), L.and_r(Nat.is_gt(v, 0n), Bool.not(F.flag(xs, T.KnownUser{}, v) || F.flag(xs, T.UserDeleted{}, v)), DL.vt_inv(Nat.is_gt(v, 0n) && Bool.not(F.flag(xs, T.KnownUser{}, v) || F.flag(xs, T.UserDeleted{}, v)), T.Permit{}, dec))))
    case T.SignIn{}:
      Ox.rp_absurd({F.flag(xs, T.UserDeleted{}, v) == False{} : Bool}, T.Forbidden{}, dec)

def provision_known(+xs: List<&2, T.Fact>, +v: Nat, active: Bool, +u: Nat, +ih: {F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}) && F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}, +fd: {F.flag(xs, T.UserDeleted{}, v) == False{} : Bool}) -> {F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}) && F.has(Users.provision(xs, v, active), T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}:
  match active:
    case True{}:
      UL.si_b(F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), xs, v, True{}, None{}, u, {==}, ih, fd)
    case False{}:
      %Equal.sym(Bool, F.has(Users.provision(xs, v, False{}), T.Fact{T.KnownUser{}, u, 0n, 0n}), F.has(Users.provision(xs, v, True{}), T.Fact{T.KnownUser{}, u, 0n, 0n}), H.has_put_other(Users.provision(xs, v, True{}), T.Fact{T.SyncDisabled{}, v, 0n, 0n}, T.Fact{T.KnownUser{}, u, 0n, 0n}, {==}, {==})) : {F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}) && _ == False{} : Bool}
      UL.si_b(F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), xs, v, True{}, None{}, u, {==}, ih, fd)

def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, +u: Nat, +ao: {U.uq(False{}, [18n], xs) == True{} : Bool}, ih: {F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}) && F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}, perm: {RC.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {F.has(R.evolve(xs, actor, cmd), T.Fact{T.UserDeleted{}, u, 0n, 0n}) && F.has(R.evolve(xs, actor, cmd), T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      %Equal.sym(Bool, F.has(Adm.admit(xs, nu, sy, invt), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), AF.has_tr([34n], xs, Adm.admit(xs, nu, sy, invt), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.FirstSignIn{nu, sy, invt}, {==}), {==})) : {_ && F.has(Adm.admit(xs, nu, sy, invt), T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}
      UL.si_b(F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), xs, nu, sy, invt, u, {==}, ih, UL.fd_of(xs, actor, nu, sy, invt, at, IGS.perm_eq(C.decision(xs, actor, T.FirstSignIn{nu, sy, invt}, at), perm)))
    case T.Grant{+r, +g, +v}:
      UL.fr2(xs, R.evolve(xs, actor, T.Grant{r, g, v}), u, FR.frame([34n], xs, actor, T.Grant{r, g, v}, {==}), FR.frame([0n], xs, actor, T.Grant{r, g, v}, {==}), ih)
    case T.Revoke{+r, +g}:
      UL.fr2(xs, R.evolve(xs, actor, T.Revoke{r, g}), u, FR.frame([34n], xs, actor, T.Revoke{r, g}, {==}), FR.frame([0n], xs, actor, T.Revoke{r, g}, {==}), ih)
    case T.Restrict{+r}:
      UL.fr2(xs, R.evolve(xs, actor, T.Restrict{r}), u, FR.frame([34n], xs, actor, T.Restrict{r}, {==}), FR.frame([0n], xs, actor, T.Restrict{r}, {==}), ih)
    case T.Unrestrict{+r}:
      UL.fr2(xs, R.evolve(xs, actor, T.Unrestrict{r}), u, FR.frame([34n], xs, actor, T.Unrestrict{r}, {==}), FR.frame([0n], xs, actor, T.Unrestrict{r}, {==}), ih)
    case T.Publish{+r}:
      UL.fr2(xs, R.evolve(xs, actor, T.Publish{r}), u, FR.frame([34n], xs, actor, T.Publish{r}, {==}), FR.frame([0n], xs, actor, T.Publish{r}, {==}), ih)
    case T.Unpublish{+r}:
      UL.fr2(xs, R.evolve(xs, actor, T.Unpublish{r}), u, FR.frame([34n], xs, actor, T.Unpublish{r}, {==}), FR.frame([0n], xs, actor, T.Unpublish{r}, {==}), ih)
    case T.CreateLink{+r, +e}:
      UL.fr2(xs, R.evolve(xs, actor, T.CreateLink{r, e}), u, FR.frame([34n], xs, actor, T.CreateLink{r, e}, {==}), FR.frame([0n], xs, actor, T.CreateLink{r, e}, {==}), ih)
    case T.RevokeLink{+l}:
      UL.fr2(xs, R.evolve(xs, actor, T.RevokeLink{l}), u, FR.frame([34n], xs, actor, T.RevokeLink{l}, {==}), FR.frame([0n], xs, actor, T.RevokeLink{l}, {==}), ih)
    case T.CreateSpace{}:
      UL.fr2(xs, R.evolve(xs, actor, T.CreateSpace{}), u, FR.frame([34n], xs, actor, T.CreateSpace{}, {==}), FR.frame([0n], xs, actor, T.CreateSpace{}, {==}), ih)
    case T.CreateFolder{+p}:
      UL.fr2(xs, R.evolve(xs, actor, T.CreateFolder{p}), u, FR.frame([34n], xs, actor, T.CreateFolder{p}, {==}), FR.frame([0n], xs, actor, T.CreateFolder{p}, {==}), ih)
    case T.CreatePage{+p}:
      UL.fr2(xs, R.evolve(xs, actor, T.CreatePage{p}), u, FR.frame([34n], xs, actor, T.CreatePage{p}, {==}), FR.frame([0n], xs, actor, T.CreatePage{p}, {==}), ih)
    case T.DeleteResource{+r}:
      UL.fr2(xs, R.evolve(xs, actor, T.DeleteResource{r}), u, FR.frame([34n], xs, actor, T.DeleteResource{r}, {==}), FR.frame([0n], xs, actor, T.DeleteResource{r}, {==}), ih)
    case T.MoveResource{+r, +dst}:
      UL.fr2(xs, R.evolve(xs, actor, T.MoveResource{r, dst}), u, FR.frame([34n], xs, actor, T.MoveResource{r, dst}, {==}), FR.frame([0n], xs, actor, T.MoveResource{r, dst}, {==}), ih)
    case T.CreateGroup{+g, +sy}:
      UL.fr2(xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), u, FR.frame([34n], xs, actor, T.CreateGroup{g, sy}, {==}), FR.frame([0n], xs, actor, T.CreateGroup{g, sy}, {==}), ih)
    case T.RenameGroup{+g, +name}:
      UL.fr2(xs, R.evolve(xs, actor, T.RenameGroup{g, name}), u, FR.frame([34n], xs, actor, T.RenameGroup{g, name}, {==}), FR.frame([0n], xs, actor, T.RenameGroup{g, name}, {==}), ih)
    case T.DeleteGroup{+g}:
      UL.fr2(xs, R.evolve(xs, actor, T.DeleteGroup{g}), u, FR.frame([34n], xs, actor, T.DeleteGroup{g}, {==}), FR.frame([0n], xs, actor, T.DeleteGroup{g}, {==}), ih)
    case T.SetMembers{+g, +ms}:
      UL.fr2(xs, R.evolve(xs, actor, T.SetMembers{g, ms}), u, FR.frame([34n], xs, actor, T.SetMembers{g, ms}, {==}), FR.frame([0n], xs, actor, T.SetMembers{g, ms}, {==}), ih)
    case T.AddMember{+g, +m}:
      UL.fr2(xs, R.evolve(xs, actor, T.AddMember{g, m}), u, FR.frame([34n], xs, actor, T.AddMember{g, m}, {==}), FR.frame([0n], xs, actor, T.AddMember{g, m}, {==}), ih)
    case T.RemoveMember{+g, +m}:
      UL.fr2(xs, R.evolve(xs, actor, T.RemoveMember{g, m}), u, FR.frame([34n], xs, actor, T.RemoveMember{g, m}, {==}), FR.frame([0n], xs, actor, T.RemoveMember{g, m}, {==}), ih)
    case T.AppointManager{+g, +v}:
      UL.fr2(xs, R.evolve(xs, actor, T.AppointManager{g, v}), u, FR.frame([34n], xs, actor, T.AppointManager{g, v}, {==}), FR.frame([0n], xs, actor, T.AppointManager{g, v}, {==}), ih)
    case T.RemoveManager{+g, +v}:
      UL.fr2(xs, R.evolve(xs, actor, T.RemoveManager{g, v}), u, FR.frame([34n], xs, actor, T.RemoveManager{g, v}, {==}), FR.frame([0n], xs, actor, T.RemoveManager{g, v}, {==}), ih)
    case T.EnableUser{+v}:
      UL.fr2(xs, R.evolve(xs, actor, T.EnableUser{v}), u, FR.frame([34n], xs, actor, T.EnableUser{v}, {==}), FR.frame([0n], xs, actor, T.EnableUser{v}, {==}), ih)
    case T.DisableUser{+v}:
      UL.fr2(xs, R.evolve(xs, actor, T.DisableUser{v}), u, FR.frame([34n], xs, actor, T.DisableUser{v}, {==}), FR.frame([0n], xs, actor, T.DisableUser{v}, {==}), ih)
    case T.DeleteUser{+v}:
      UL.dl_b(F.has(Users.delete(xs, v), T.Fact{T.KnownUser{}, u, 0n, 0n}), xs, v, u, ao, {==}, ih)
    case T.AddAdmin{+v}:
      UL.fr2(xs, R.evolve(xs, actor, T.AddAdmin{v}), u, FR.frame([34n], xs, actor, T.AddAdmin{v}, {==}), FR.frame([0n], xs, actor, T.AddAdmin{v}, {==}), ih)
    case T.RemoveAdmin{+v}:
      UL.fr2(xs, R.evolve(xs, actor, T.RemoveAdmin{v}), u, FR.frame([34n], xs, actor, T.RemoveAdmin{v}, {==}), FR.frame([0n], xs, actor, T.RemoveAdmin{v}, {==}), ih)
    case T.GrantCreator{+g}:
      UL.fr2(xs, R.evolve(xs, actor, T.GrantCreator{g}), u, FR.frame([34n], xs, actor, T.GrantCreator{g}, {==}), FR.frame([0n], xs, actor, T.GrantCreator{g}, {==}), ih)
    case T.RevokeCreator{+g}:
      UL.fr2(xs, R.evolve(xs, actor, T.RevokeCreator{g}), u, FR.frame([34n], xs, actor, T.RevokeCreator{g}, {==}), FR.frame([0n], xs, actor, T.RevokeCreator{g}, {==}), ih)
    case T.CreateAgent{+mx, +sc}:
      UL.fr2(xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), u, FR.frame([34n], xs, actor, T.CreateAgent{mx, sc}, {==}), FR.frame([0n], xs, actor, T.CreateAgent{mx, sc}, {==}), ih)
    case T.EditAgent{+ag, +mx, +sc}:
      UL.fr2(xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), u, FR.frame([34n], xs, actor, T.EditAgent{ag, mx, sc}, {==}), FR.frame([0n], xs, actor, T.EditAgent{ag, mx, sc}, {==}), ih)
    case T.RevokeAgent{+ag}:
      UL.fr2(xs, R.evolve(xs, actor, T.RevokeAgent{ag}), u, FR.frame([34n], xs, actor, T.RevokeAgent{ag}, {==}), FR.frame([0n], xs, actor, T.RevokeAgent{ag}, {==}), ih)

    case T.ProvisionUser{+nu, +active}:
      %Equal.sym(Bool, F.has(Users.provision(xs, nu, active), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), AF.has_tr([34n], xs, Users.provision(xs, nu, active), T.Fact{T.UserDeleted{}, u, 0n, 0n}, FR.frame([34n], xs, actor, T.ProvisionUser{nu, active}, {==}), {==})) : {_ && F.has(Users.provision(xs, nu, active), T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}
      provision_known(xs, nu, active, u, ih, provision_fd(xs, actor, nu, active, at, IGS.perm_eq(C.decision(xs, actor, T.ProvisionUser{nu, active}, at), perm)))
    case T.ConvertUser{+nu}:
      UL.fr2(xs, R.evolve(xs, actor, T.ConvertUser{nu}), u, FR.frame([34n], xs, actor, T.ConvertUser{nu}, {==}), FR.frame([0n], xs, actor, T.ConvertUser{nu}, {==}), ih)
    case T.AdminBatch{+changes}:
      UL.fr2(xs, R.evolve(xs, actor, T.AdminBatch{changes}), u, FR.frame([34n], xs, actor, T.AdminBatch{changes}, {==}), FR.frame([0n], xs, actor, T.AdminBatch{changes}, {==}), ih)
def genesis(+a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, +u: Nat, v: {Seed.seed_valid(seed, seed, a, users) == True{} : Bool}) -> {F.has(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.UserDeleted{}, u, 0n, 0n}) && F.has(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}:
  L.and_false_l(F.has(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.KnownUser{}, u, 0n, 0n}), UL.out_has([34n], R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.UserDeleted{}, u, 0n, 0n}, SO.out_app([34n], R.directory_facts(users), seed, SO.dir_out([34n], users, {==}, {==}), SO.seed_out([34n], seed, seed, a, users, {==}, {==}, {==}, {==}, {==}, v)), {==}))

# In every reachable state a deleted id has no KnownUser fact.
def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}, +u: Nat) -> {F.has(R.snapshot(s), T.Fact{T.UserDeleted{}, u, 0n, 0n}) && F.has(R.snapshot(s), T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      genesis(a, users, seed, u, valid)
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      step(R.snapshot(before), actor, cmd, at, u, AOR.reach(before, L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)), reach(before, L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v), u), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))
