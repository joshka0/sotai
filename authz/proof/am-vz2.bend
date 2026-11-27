import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/mutations.bend as M
import ../kernel/users.bend as Users
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/reachability.bend as RC
import ../kernel/seed.bend as Seed
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./frame.bend as FR
import ./seed-out.bend as SO
import ./admin-del.bend as ADel
import ./am-vz.bend as VZ

def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, iv: {VZ.allv(xs) == True{} : Bool}) -> {VZ.allv(R.evolve(xs, actor, cmd)) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.FirstSignIn{nu, sy, invt}), FR.frame([7n], xs, actor, T.FirstSignIn{nu, sy, invt}, {==}), iv)
    case T.Grant{+r, +g, +v}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.Grant{r, g, v}), FR.frame([7n], xs, actor, T.Grant{r, g, v}, {==}), iv)
    case T.Revoke{+r, +g}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.Revoke{r, g}), FR.frame([7n], xs, actor, T.Revoke{r, g}, {==}), iv)
    case T.Restrict{+r}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.Restrict{r}), FR.frame([7n], xs, actor, T.Restrict{r}, {==}), iv)
    case T.Unrestrict{+r}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.Unrestrict{r}), FR.frame([7n], xs, actor, T.Unrestrict{r}, {==}), iv)
    case T.Publish{+r}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.Publish{r}), FR.frame([7n], xs, actor, T.Publish{r}, {==}), iv)
    case T.Unpublish{+r}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.Unpublish{r}), FR.frame([7n], xs, actor, T.Unpublish{r}, {==}), iv)
    case T.CreateLink{+r, +e}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.CreateLink{r, e}), FR.frame([7n], xs, actor, T.CreateLink{r, e}, {==}), iv)
    case T.RevokeLink{+l}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.RevokeLink{l}), FR.frame([7n], xs, actor, T.RevokeLink{l}, {==}), iv)
    case T.CreateSpace{}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.CreateSpace{}), FR.frame([7n], xs, actor, T.CreateSpace{}, {==}), iv)
    case T.CreateFolder{+p}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.CreateFolder{p}), FR.frame([7n], xs, actor, T.CreateFolder{p}, {==}), iv)
    case T.CreatePage{+p}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.CreatePage{p}), FR.frame([7n], xs, actor, T.CreatePage{p}, {==}), iv)
    case T.DeleteResource{+r}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.DeleteResource{r}), FR.frame([7n], xs, actor, T.DeleteResource{r}, {==}), iv)
    case T.MoveResource{+r, +d}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.MoveResource{r, d}), FR.frame([7n], xs, actor, T.MoveResource{r, d}, {==}), iv)
    case T.CreateGroup{+g, +sy}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), FR.frame([7n], xs, actor, T.CreateGroup{g, sy}, {==}), iv)
    case T.RenameGroup{+g, +name}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.RenameGroup{g, name}), FR.frame([7n], xs, actor, T.RenameGroup{g, name}, {==}), iv)
    case T.DeleteGroup{+g}:
      VZ.vz_dg(xs, g, iv)
    case T.SetMembers{+g, +ms}:
      VZ.vz_mem(ms, M.group_edges(xs, g), g, VZ.vz_df(F.drop_field(xs, T.MemberUser{}, g), T.MemberGroup{}, g, VZ.vz_df(xs, T.MemberUser{}, g, iv)))
    case T.AddMember{+g, +m}:
      VZ.vz_ao(xs, g, m, iv)
    case T.RemoveMember{+g, +m}:
      VZ.vz_ro(xs, g, m, iv)
    case T.AppointManager{+g, +v}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.AppointManager{g, v}), FR.frame([7n], xs, actor, T.AppointManager{g, v}, {==}), iv)
    case T.RemoveManager{+g, +v}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.RemoveManager{g, v}), FR.frame([7n], xs, actor, T.RemoveManager{g, v}, {==}), iv)
    case T.EnableUser{+v}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.EnableUser{v}), FR.frame([7n], xs, actor, T.EnableUser{v}, {==}), iv)
    case T.DisableUser{+v}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.DisableUser{v}), FR.frame([7n], xs, actor, T.DisableUser{v}, {==}), iv)
    case T.DeleteUser{+v}:
      VZ.vz_frame(Users.prune(xs, xs, v), Users.delete(xs, v), ADel.fr_del([7n], xs, v, {==}, {==}), VZ.vz_pr(xs, xs, v, iv))
    case T.AddAdmin{+v}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.AddAdmin{v}), FR.frame([7n], xs, actor, T.AddAdmin{v}, {==}), iv)
    case T.RemoveAdmin{+v}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.RemoveAdmin{v}), FR.frame([7n], xs, actor, T.RemoveAdmin{v}, {==}), iv)
    case T.GrantCreator{+g}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.GrantCreator{g}), FR.frame([7n], xs, actor, T.GrantCreator{g}, {==}), iv)
    case T.RevokeCreator{+g}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.RevokeCreator{g}), FR.frame([7n], xs, actor, T.RevokeCreator{g}, {==}), iv)
    case T.CreateAgent{+mx, +sc}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), FR.frame([7n], xs, actor, T.CreateAgent{mx, sc}, {==}), iv)
    case T.EditAgent{+ag, +mx, +sc}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), FR.frame([7n], xs, actor, T.EditAgent{ag, mx, sc}, {==}), iv)
    case T.RevokeAgent{+ag}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.RevokeAgent{ag}), FR.frame([7n], xs, actor, T.RevokeAgent{ag}, {==}), iv)
    case T.ProvisionUser{+nu, +active}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.ProvisionUser{nu, active}), FR.frame([7n], xs, actor, T.ProvisionUser{nu, active}, {==}), iv)
    case T.ConvertUser{+nu}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.ConvertUser{nu}), FR.frame([7n], xs, actor, T.ConvertUser{nu}, {==}), iv)
    case T.AdminBatch{+changes}:
      VZ.vz_frame(xs, R.evolve(xs, actor, T.AdminBatch{changes}), FR.frame([7n], xs, actor, T.AdminBatch{changes}, {==}), iv)

def vo(+r: T.Relation, +o: Nat, +s: Nat, +v: Nat, e: {Bool.not(P.in_fact([7n], T.Fact{r, o, s, v})) == True{} : Bool}) -> {VZ.vok(T.Fact{r, o, s, v}) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 7n), Nat.is_eq(7n, F.relation_code(r)), N.is_eq_sym(F.relation_code(r), 7n)) : {Bool.not(_) || Nat.is_eq(v, 0n) == True{} : Bool}
  L.or_true_l(Bool.not(Nat.is_eq(7n, F.relation_code(r))), Nat.is_eq(v, 0n), L.not_false(Nat.is_eq(7n, F.relation_code(r)), L.or_false_l(Nat.is_eq(7n, F.relation_code(r)), False{}, L.not_true(Nat.is_eq(7n, F.relation_code(r)) || False{}, e))))

def vz_out(scan: List<&2, T.Fact>, e: {SO.allout([7n], scan) == True{} : Bool}) -> {VZ.allv(scan) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      Ox.and_true(VZ.vok(T.Fact{r, o, s, v}), VZ.allv(t), vo(r, o, s, v, L.and_l(Bool.not(P.in_fact([7n], T.Fact{r, o, s, v})), SO.allout([7n], t), e2)), vz_out(t, L.and_r(Bool.not(P.in_fact([7n], T.Fact{r, o, s, v})), SO.allout([7n], t), e2)))

# Every reachable state stores direct memberships with value 0.
def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {VZ.allv(R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      vz_out(R.snapshot(T.Genesis{a, users, seed}), SO.out_app([7n], R.directory_facts(users), seed, SO.dir_out([7n], users, {==}, {==}), SO.seed_out([7n], seed, seed, a, users, {==}, {==}, {==}, {==}, {==}, valid)))
    case T.Event{+before, +actor, +cmd, +at}:
      step(R.snapshot(before), actor, cmd, at, reach(before, L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), valid)))
