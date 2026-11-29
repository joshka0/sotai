import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/lifecycle.bend as Life
import ../kernel/delegation.bend as D
import ../kernel/seed.bend as Seed
import ../kernel/reachability.bend as RC
import ./logic.bend as L
import ./proj.bend as P
import ./outcomes.bend as Ox
import ./frame.bend as FR
import ./delete-law.bend as DL
import ./inv-groups.bend as G
import ./inv-groups-del.bend as GD
import ./inv-groups-new.bend as GN

def perm_eq(d: T.Decision, e: {RC.permitted(d) == True{} : Bool}) -> {d == T.Permit{} : T.Decision}:
  match d:
    case T.Permit{}:
      {==}
    case T.Reject{r}:
      L.absurd_ft({T.Reject{r} == T.Permit{} : T.Decision}, e)

def fresh_of(+xs: List<&2, T.Fact>, actor: T.Actor, +g: Nat, +sy: Bool, -at: Nat, dec: {C.decision(xs, actor, T.CreateGroup{g, sy}, at) == T.Permit{} : T.Decision}) -> {Life.group_fresh(xs, g) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      L.and_l(Life.group_fresh(xs, g), Bool.not(sy), DL.vt_inv(Life.group_fresh(xs, g) && Bool.not(sy), T.Permit{}, Ox.gate_inv(Sub.admin(xs, u), D.valid_then(Life.group_fresh(xs, g) && Bool.not(sy), T.Permit{}), T.Forbidden{}, Ox.gate_inv(Sub.active(xs, u), C.person_decision(xs, u, T.CreateGroup{g, sy}, at), T.Forbidden{}, dec))))
    case T.Token{+a}:
      Ox.rp_absurd({Life.group_fresh(xs, g) == True{} : Bool}, T.Forbidden{}, Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.CreateGroup{g, sy}, at), T.Forbidden{}, dec))
    case T.Sync{}:
      L.and_l(Life.group_fresh(xs, g), sy, DL.vt_inv(Life.group_fresh(xs, g) && sy, T.Permit{}, dec))
    case T.SignIn{}:
      Ox.rp_absurd({Life.group_fresh(xs, g) == True{} : Bool}, T.Forbidden{}, dec)

def create_step(+xs: List<&2, T.Fact>, +actor: T.Actor, +g: Nat, +sy: Bool, +at: Nat, +inv: {G.IG(xs) == True{} : Bool}, perm: {RC.permitted(C.decision(xs, actor, T.CreateGroup{g, sy}, at)) == True{} : Bool}) -> {G.IG(R.evolve(xs, actor, T.CreateGroup{g, sy})) == True{} : Bool}:
  +fr = fresh_of(xs, actor, g, sy, at, perm_eq(C.decision(xs, actor, T.CreateGroup{g, sy}, at), perm))
  +ge = L.not_true(Sub.group_exists(xs, g), L.and_r(Nat.is_gt(g, 0n), Bool.not(Sub.group_exists(xs, g)), L.and_l(Nat.is_gt(g, 0n) && Bool.not(Sub.group_exists(xs, g)), Bool.not(F.flag(xs, T.GroupDeleted{}, g)), fr)))
  GN.create_ok(xs, g, sy, inv, L.or_false_r(Nat.is_eq(g, 0n), F.flag(xs, T.LocalGroup{}, g), L.or_false_l(Nat.is_eq(g, 0n) || F.flag(xs, T.LocalGroup{}, g), F.flag(xs, T.SyncedGroup{}, g), ge)), L.or_false_r(Nat.is_eq(g, 0n) || F.flag(xs, T.LocalGroup{}, g), F.flag(xs, T.SyncedGroup{}, g), ge), L.and_l(Nat.is_gt(g, 0n), Bool.not(Sub.group_exists(xs, g)), L.and_l(Nat.is_gt(g, 0n) && Bool.not(Sub.group_exists(xs, g)), Bool.not(F.flag(xs, T.GroupDeleted{}, g)), fr)))

def del_step(+xs: List<&2, T.Fact>, -actor: T.Actor, +g: Nat, +inv: {G.IG(xs) == True{} : Bool}) -> {G.IG(R.evolve(xs, actor, T.DeleteGroup{g})) == True{} : Bool}:
  %Equal.sym(List<&2, T.Fact>, P.proj(G.gcodes(), R.evolve(xs, actor, T.DeleteGroup{g})), GD.drop_obj(P.proj(G.gcodes(), xs), g), GD.comm(xs, g)) : {G.ig(_) == True{} : Bool}
  Ox.and_true(G.allg(GD.drop_obj(P.proj(G.gcodes(), xs), g)), G.excl(GD.drop_obj(P.proj(G.gcodes(), xs), g), GD.drop_obj(P.proj(G.gcodes(), xs), g)), GD.allg_drop(P.proj(G.gcodes(), xs), g, L.and_l(G.allg(P.proj(G.gcodes(), xs)), G.excl(P.proj(G.gcodes(), xs), P.proj(G.gcodes(), xs)), inv)), GD.excl_drop(P.proj(G.gcodes(), xs), P.proj(G.gcodes(), xs), g, L.and_r(G.allg(P.proj(G.gcodes(), xs)), G.excl(P.proj(G.gcodes(), xs), P.proj(G.gcodes(), xs)), inv)))

def fs(+xs: List<&2, T.Fact>, +actor: T.Actor, +cmd: T.Command, inv: {G.IG(xs) == True{} : Bool}, fr: {P.proj(G.gcodes(), R.evolve(xs, actor, cmd)) == P.proj(G.gcodes(), xs) : List<&2, T.Fact>}) -> {G.IG(R.evolve(xs, actor, cmd)) == True{} : Bool}:
  %Equal.sym(List<&2, T.Fact>, P.proj(G.gcodes(), R.evolve(xs, actor, cmd)), P.proj(G.gcodes(), xs), fr) : {G.ig(_) == True{} : Bool}
  inv

def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, +iv: {G.IG(xs) == True{} : Bool}, perm: {RC.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {G.IG(R.evolve(xs, actor, cmd)) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      fs(xs, actor, T.FirstSignIn{nu, sy, invt}, iv, FR.frame(G.gcodes(), xs, actor, T.FirstSignIn{nu, sy, invt}, {==}))
    case T.Grant{+r, +g, +v}:
      fs(xs, actor, T.Grant{r, g, v}, iv, FR.frame(G.gcodes(), xs, actor, T.Grant{r, g, v}, {==}))
    case T.Revoke{+r, +g}:
      fs(xs, actor, T.Revoke{r, g}, iv, FR.frame(G.gcodes(), xs, actor, T.Revoke{r, g}, {==}))
    case T.Restrict{+r}:
      fs(xs, actor, T.Restrict{r}, iv, FR.frame(G.gcodes(), xs, actor, T.Restrict{r}, {==}))
    case T.Unrestrict{+r}:
      fs(xs, actor, T.Unrestrict{r}, iv, FR.frame(G.gcodes(), xs, actor, T.Unrestrict{r}, {==}))
    case T.Publish{+r}:
      fs(xs, actor, T.Publish{r}, iv, FR.frame(G.gcodes(), xs, actor, T.Publish{r}, {==}))
    case T.Unpublish{+r}:
      fs(xs, actor, T.Unpublish{r}, iv, FR.frame(G.gcodes(), xs, actor, T.Unpublish{r}, {==}))
    case T.CreateLink{+r, +e}:
      fs(xs, actor, T.CreateLink{r, e}, iv, FR.frame(G.gcodes(), xs, actor, T.CreateLink{r, e}, {==}))
    case T.RevokeLink{+l}:
      fs(xs, actor, T.RevokeLink{l}, iv, FR.frame(G.gcodes(), xs, actor, T.RevokeLink{l}, {==}))
    case T.CreateSpace{}:
      fs(xs, actor, T.CreateSpace{}, iv, FR.frame(G.gcodes(), xs, actor, T.CreateSpace{}, {==}))
    case T.CreateFolder{+p}:
      fs(xs, actor, T.CreateFolder{p}, iv, FR.frame(G.gcodes(), xs, actor, T.CreateFolder{p}, {==}))
    case T.CreatePage{+p}:
      fs(xs, actor, T.CreatePage{p}, iv, FR.frame(G.gcodes(), xs, actor, T.CreatePage{p}, {==}))
    case T.DeleteResource{+r}:
      fs(xs, actor, T.DeleteResource{r}, iv, FR.frame(G.gcodes(), xs, actor, T.DeleteResource{r}, {==}))
    case T.MoveResource{+r, +d}:
      fs(xs, actor, T.MoveResource{r, d}, iv, FR.frame(G.gcodes(), xs, actor, T.MoveResource{r, d}, {==}))
    case T.CreateGroup{+g, +sy}:
      create_step(xs, actor, g, sy, at, iv, perm)
    case T.RenameGroup{+g, +name}:
      fs(xs, actor, T.RenameGroup{g, name}, iv, FR.frame(G.gcodes(), xs, actor, T.RenameGroup{g, name}, {==}))
    case T.DeleteGroup{+g}:
      del_step(xs, actor, g, iv)
    case T.SetMembers{+g, +ms}:
      fs(xs, actor, T.SetMembers{g, ms}, iv, FR.frame(G.gcodes(), xs, actor, T.SetMembers{g, ms}, {==}))
    case T.AddMember{+g, +m}:
      fs(xs, actor, T.AddMember{g, m}, iv, FR.frame(G.gcodes(), xs, actor, T.AddMember{g, m}, {==}))
    case T.RemoveMember{+g, +m}:
      fs(xs, actor, T.RemoveMember{g, m}, iv, FR.frame(G.gcodes(), xs, actor, T.RemoveMember{g, m}, {==}))
    case T.AppointManager{+g, +v}:
      fs(xs, actor, T.AppointManager{g, v}, iv, FR.frame(G.gcodes(), xs, actor, T.AppointManager{g, v}, {==}))
    case T.RemoveManager{+g, +v}:
      fs(xs, actor, T.RemoveManager{g, v}, iv, FR.frame(G.gcodes(), xs, actor, T.RemoveManager{g, v}, {==}))
    case T.EnableUser{+v}:
      fs(xs, actor, T.EnableUser{v}, iv, FR.frame(G.gcodes(), xs, actor, T.EnableUser{v}, {==}))
    case T.DisableUser{+v}:
      fs(xs, actor, T.DisableUser{v}, iv, FR.frame(G.gcodes(), xs, actor, T.DisableUser{v}, {==}))
    case T.DeleteUser{+v}:
      fs(xs, actor, T.DeleteUser{v}, iv, FR.frame(G.gcodes(), xs, actor, T.DeleteUser{v}, {==}))
    case T.AddAdmin{+v}:
      fs(xs, actor, T.AddAdmin{v}, iv, FR.frame(G.gcodes(), xs, actor, T.AddAdmin{v}, {==}))
    case T.RemoveAdmin{+v}:
      fs(xs, actor, T.RemoveAdmin{v}, iv, FR.frame(G.gcodes(), xs, actor, T.RemoveAdmin{v}, {==}))
    case T.GrantCreator{+g}:
      fs(xs, actor, T.GrantCreator{g}, iv, FR.frame(G.gcodes(), xs, actor, T.GrantCreator{g}, {==}))
    case T.RevokeCreator{+g}:
      fs(xs, actor, T.RevokeCreator{g}, iv, FR.frame(G.gcodes(), xs, actor, T.RevokeCreator{g}, {==}))
    case T.CreateAgent{+mx, +sc}:
      fs(xs, actor, T.CreateAgent{mx, sc}, iv, FR.frame(G.gcodes(), xs, actor, T.CreateAgent{mx, sc}, {==}))
    case T.EditAgent{+a, +mx, +sc}:
      fs(xs, actor, T.EditAgent{a, mx, sc}, iv, FR.frame(G.gcodes(), xs, actor, T.EditAgent{a, mx, sc}, {==}))
    case T.RevokeAgent{+a}:
      fs(xs, actor, T.RevokeAgent{a}, iv, FR.frame(G.gcodes(), xs, actor, T.RevokeAgent{a}, {==}))
    case T.ProvisionUser{+u, +active}:
      fs(xs, actor, T.ProvisionUser{u, active}, iv, FR.frame(G.gcodes(), xs, actor, T.ProvisionUser{u, active}, {==}))
    case T.ConvertUser{+u}:
      fs(xs, actor, T.ConvertUser{u}, iv, FR.frame(G.gcodes(), xs, actor, T.ConvertUser{u}, {==}))
    case T.AdminBatch{+changes}:
      fs(xs, actor, T.AdminBatch{changes}, iv, FR.frame(G.gcodes(), xs, actor, T.AdminBatch{changes}, {==}))
