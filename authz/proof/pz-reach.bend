import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/authority.bend as Auth
import ../kernel/exposure.bend as Ex
import ../kernel/reachability.bend as RC
import ../kernel/seed.bend as Seed
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./frame.bend as FR
import ./seed-out.bend as SO
import ./inv-groups-step.bend as GS
import ./ul-dec.bend as UD
import ./af-dec.bend as ADc
import ./mw-gain3.bend as MG3
import ./pz-lib.bend as Z

def cpv(actor: T.Actor, +xs: List<&2, T.Fact>, +p: Nat, page: Bool, +at: Nat, perm: {RC.permitted(C.decision(xs, actor, Bool.pick(T.Command, page, T.CreatePage{p}, T.CreateFolder{p}), at)) == True{} : Bool}) -> {Tree.parent_valid(xs, p, page) == True{} : Bool}:
  match actor page:
    case T.Person{+u} True{}:
      UD.gate_b(Tree.parent_valid(xs, p, True{}), D.require(Auth.can(xs, T.Person{u}, T.Create{}, p)), T.Invalid{}, Ox.gate_inv(Sub.active(xs, u), C.person_decision(xs, u, T.CreatePage{p}, at), T.Forbidden{}, GS.perm_eq(C.decision(xs, T.Person{u}, T.CreatePage{p}, at), perm)))
    case T.Person{+u} False{}:
      UD.gate_b(Tree.parent_valid(xs, p, False{}), D.require(Auth.can(xs, T.Person{u}, T.Create{}, p)), T.Invalid{}, Ox.gate_inv(Sub.active(xs, u), C.person_decision(xs, u, T.CreateFolder{p}, at), T.Forbidden{}, GS.perm_eq(C.decision(xs, T.Person{u}, T.CreateFolder{p}, at), perm)))
    case T.Token{+a} True{}:
      UD.gate_b(Tree.parent_valid(xs, p, True{}), D.require(Auth.can(xs, T.Token{a}, T.Create{}, p)), T.Invalid{}, Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.CreatePage{p}, at), T.Forbidden{}, GS.perm_eq(C.decision(xs, T.Token{a}, T.CreatePage{p}, at), perm)))
    case T.Token{+a} False{}:
      UD.gate_b(Tree.parent_valid(xs, p, False{}), D.require(Auth.can(xs, T.Token{a}, T.Create{}, p)), T.Invalid{}, Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.CreateFolder{p}, at), T.Forbidden{}, GS.perm_eq(C.decision(xs, T.Token{a}, T.CreateFolder{p}, at), perm)))
    case T.Sync{} True{}:
      Ox.rp_absurd({Tree.parent_valid(xs, p, True{}) == True{} : Bool}, T.Forbidden{}, GS.perm_eq(C.decision(xs, T.Sync{}, T.CreatePage{p}, at), perm))
    case T.Sync{} False{}:
      Ox.rp_absurd({Tree.parent_valid(xs, p, False{}) == True{} : Bool}, T.Forbidden{}, GS.perm_eq(C.decision(xs, T.Sync{}, T.CreateFolder{p}, at), perm))
    case T.SignIn{} True{}:
      Ox.rp_absurd({Tree.parent_valid(xs, p, True{}) == True{} : Bool}, T.Forbidden{}, GS.perm_eq(C.decision(xs, T.SignIn{}, T.CreatePage{p}, at), perm))
    case T.SignIn{} False{}:
      Ox.rp_absurd({Tree.parent_valid(xs, p, False{}) == True{} : Bool}, T.Forbidden{}, GS.perm_eq(C.decision(xs, T.SignIn{}, T.CreateFolder{p}, at), perm))

def mvpv(+actor: T.Actor, +xs: List<&2, T.Fact>, +r: Nat, +d: Nat, +at: Nat, perm: {RC.permitted(C.decision(xs, actor, T.MoveResource{r, d}, at)) == True{} : Bool}) -> {Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, r), 4n)) == True{} : Bool}:
  +ok = MG3.ok_of(actor, xs, r, d, at, GS.perm_eq(C.decision(xs, actor, T.MoveResource{r, d}, at), perm))
  +sh = L.and_l(Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, r), 4n)) && Bool.not(Tree.beneath(xs, r, d)), Bool.not(Ex.widens(xs, r, d, at)) || Auth.can(xs, actor, T.Manage{}, r), ok)
  L.and_r(Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n), Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, r), 4n)), L.and_l(Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, r), 4n)), Bool.not(Tree.beneath(xs, r, d)), sh))

def zm(b: Bool, +xs: List<&2, T.Fact>, +r: Nat, +d: Nat, nz: {Nat.is_eq(d, 0n) == False{} : Bool}, +iv: {Z.allz(xs) == True{} : Bool}) -> {Z.allz(F.set_field(xs, Bool.pick(T.Relation, b, T.Folder{}, T.Page{}), r, d, 0n)) == True{} : Bool}:
  match b:
    case True{}:
      Ox.and_true(Z.zok(T.Fact{T.Folder{}, r, d, 0n}), Z.allz(F.drop_field(xs, T.Folder{}, r)), L.not_false(Nat.is_eq(d, 0n), nz), Z.z_df(xs, T.Folder{}, r, iv))
    case False{}:
      Ox.and_true(Z.zok(T.Fact{T.Page{}, r, d, 0n}), Z.allz(F.drop_field(xs, T.Page{}, r)), L.not_false(Nat.is_eq(d, 0n), nz), Z.z_df(xs, T.Page{}, r, iv))

def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, iv: {Z.allz(xs) == True{} : Bool}, perm: {RC.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {Z.allz(R.evolve(xs, actor, cmd)) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      Z.z_frame(xs, R.evolve(xs, actor, T.FirstSignIn{nu, sy, invt}), FR.frame([11n, 12n], xs, actor, T.FirstSignIn{nu, sy, invt}, {==}), iv)
    case T.Grant{+r, +g, +v}:
      Z.z_frame(xs, R.evolve(xs, actor, T.Grant{r, g, v}), FR.frame([11n, 12n], xs, actor, T.Grant{r, g, v}, {==}), iv)
    case T.Revoke{+r, +g}:
      Z.z_frame(xs, R.evolve(xs, actor, T.Revoke{r, g}), FR.frame([11n, 12n], xs, actor, T.Revoke{r, g}, {==}), iv)
    case T.Restrict{+r}:
      Z.z_frame(xs, R.evolve(xs, actor, T.Restrict{r}), FR.frame([11n, 12n], xs, actor, T.Restrict{r}, {==}), iv)
    case T.Unrestrict{+r}:
      Z.z_frame(xs, R.evolve(xs, actor, T.Unrestrict{r}), FR.frame([11n, 12n], xs, actor, T.Unrestrict{r}, {==}), iv)
    case T.Publish{+r}:
      Z.z_frame(xs, R.evolve(xs, actor, T.Publish{r}), FR.frame([11n, 12n], xs, actor, T.Publish{r}, {==}), iv)
    case T.Unpublish{+r}:
      Z.z_frame(xs, R.evolve(xs, actor, T.Unpublish{r}), FR.frame([11n, 12n], xs, actor, T.Unpublish{r}, {==}), iv)
    case T.CreateLink{+r, +e}:
      Z.z_frame(xs, R.evolve(xs, actor, T.CreateLink{r, e}), FR.frame([11n, 12n], xs, actor, T.CreateLink{r, e}, {==}), iv)
    case T.RevokeLink{+l}:
      Z.z_frame(xs, R.evolve(xs, actor, T.RevokeLink{l}), FR.frame([11n, 12n], xs, actor, T.RevokeLink{l}, {==}), iv)
    case T.CreateSpace{}:
      Z.z_frame(xs, R.evolve(xs, actor, T.CreateSpace{}), FR.frame([11n, 12n], xs, actor, T.CreateSpace{}, {==}), iv)
    case T.CreateFolder{+p}:
      Z.z_frame(F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), R.evolve(xs, actor, T.CreateFolder{p}), FR.folder_out([11n, 12n], F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), A.next_id(xs), actor, {==}), Z.z_put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}, L.not_false(Nat.is_eq(p, 0n), Z.pv_nz(xs, p, False{}, cpv(actor, xs, p, False{}, at, perm))), Z.z_put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, {==}, iv)))
    case T.CreatePage{+p}:
      Z.z_put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Page{}, A.next_id(xs), p, 0n}, L.not_false(Nat.is_eq(p, 0n), Z.pv_nz(xs, p, True{}, cpv(actor, xs, p, True{}, at, perm))), Z.z_put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, {==}, iv))
    case T.DeleteResource{+r}:
      Z.z_frame(xs, R.evolve(xs, actor, T.DeleteResource{r}), FR.frame([11n, 12n], xs, actor, T.DeleteResource{r}, {==}), iv)
    case T.MoveResource{+r, +d}:
      zm(Nat.is_eq(Tree.node_kind(xs, r), 3n), xs, r, d, Z.pv_nz(xs, d, Nat.is_eq(Tree.node_kind(xs, r), 4n), mvpv(actor, xs, r, d, at, perm)), iv)
    case T.CreateGroup{+g, +sy}:
      Z.z_frame(xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), FR.frame([11n, 12n], xs, actor, T.CreateGroup{g, sy}, {==}), iv)
    case T.RenameGroup{+g, +name}:
      Z.z_frame(xs, R.evolve(xs, actor, T.RenameGroup{g, name}), FR.frame([11n, 12n], xs, actor, T.RenameGroup{g, name}, {==}), iv)
    case T.DeleteGroup{+g}:
      Z.z_frame(xs, R.evolve(xs, actor, T.DeleteGroup{g}), FR.frame([11n, 12n], xs, actor, T.DeleteGroup{g}, {==}), iv)
    case T.SetMembers{+g, +ms}:
      Z.z_frame(xs, R.evolve(xs, actor, T.SetMembers{g, ms}), FR.frame([11n, 12n], xs, actor, T.SetMembers{g, ms}, {==}), iv)
    case T.AddMember{+g, +m}:
      Z.z_frame(xs, R.evolve(xs, actor, T.AddMember{g, m}), FR.frame([11n, 12n], xs, actor, T.AddMember{g, m}, {==}), iv)
    case T.RemoveMember{+g, +m}:
      Z.z_frame(xs, R.evolve(xs, actor, T.RemoveMember{g, m}), FR.frame([11n, 12n], xs, actor, T.RemoveMember{g, m}, {==}), iv)
    case T.AppointManager{+g, +v}:
      Z.z_frame(xs, R.evolve(xs, actor, T.AppointManager{g, v}), FR.frame([11n, 12n], xs, actor, T.AppointManager{g, v}, {==}), iv)
    case T.RemoveManager{+g, +v}:
      Z.z_frame(xs, R.evolve(xs, actor, T.RemoveManager{g, v}), FR.frame([11n, 12n], xs, actor, T.RemoveManager{g, v}, {==}), iv)
    case T.EnableUser{+v}:
      Z.z_frame(xs, R.evolve(xs, actor, T.EnableUser{v}), FR.frame([11n, 12n], xs, actor, T.EnableUser{v}, {==}), iv)
    case T.DisableUser{+v}:
      Z.z_frame(xs, R.evolve(xs, actor, T.DisableUser{v}), FR.frame([11n, 12n], xs, actor, T.DisableUser{v}, {==}), iv)
    case T.DeleteUser{+v}:
      Z.z_frame(xs, R.evolve(xs, actor, T.DeleteUser{v}), FR.frame([11n, 12n], xs, actor, T.DeleteUser{v}, {==}), iv)
    case T.AddAdmin{+v}:
      Z.z_frame(xs, R.evolve(xs, actor, T.AddAdmin{v}), FR.frame([11n, 12n], xs, actor, T.AddAdmin{v}, {==}), iv)
    case T.RemoveAdmin{+v}:
      Z.z_frame(xs, R.evolve(xs, actor, T.RemoveAdmin{v}), FR.frame([11n, 12n], xs, actor, T.RemoveAdmin{v}, {==}), iv)
    case T.GrantCreator{+g}:
      Z.z_frame(xs, R.evolve(xs, actor, T.GrantCreator{g}), FR.frame([11n, 12n], xs, actor, T.GrantCreator{g}, {==}), iv)
    case T.RevokeCreator{+g}:
      Z.z_frame(xs, R.evolve(xs, actor, T.RevokeCreator{g}), FR.frame([11n, 12n], xs, actor, T.RevokeCreator{g}, {==}), iv)
    case T.CreateAgent{+mx, +sc}:
      Z.z_frame(xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), FR.frame([11n, 12n], xs, actor, T.CreateAgent{mx, sc}, {==}), iv)
    case T.EditAgent{+ag, +mx, +sc}:
      Z.z_frame(xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), FR.frame([11n, 12n], xs, actor, T.EditAgent{ag, mx, sc}, {==}), iv)
    case T.RevokeAgent{+ag}:
      Z.z_frame(xs, R.evolve(xs, actor, T.RevokeAgent{ag}), FR.frame([11n, 12n], xs, actor, T.RevokeAgent{ag}, {==}), iv)
    case T.ProvisionUser{+nu, +active}:
      Z.z_frame(xs, R.evolve(xs, actor, T.ProvisionUser{nu, active}), FR.frame([11n, 12n], xs, actor, T.ProvisionUser{nu, active}, {==}), iv)
    case T.ConvertUser{+nu}:
      Z.z_frame(xs, R.evolve(xs, actor, T.ConvertUser{nu}), FR.frame([11n, 12n], xs, actor, T.ConvertUser{nu}, {==}), iv)
    case T.AdminBatch{+changes}:
      Z.z_frame(xs, R.evolve(xs, actor, T.AdminBatch{changes}), FR.frame([11n, 12n], xs, actor, T.AdminBatch{changes}, {==}), iv)

def zo(+r: T.Relation, +o: Nat, +s: Nat, +v: Nat, e: {Bool.not(P.in_fact([11n, 12n], T.Fact{r, o, s, v})) == True{} : Bool}) -> {Z.zok(T.Fact{r, o, s, v}) == True{} : Bool}:
  +d = L.not_true(Nat.is_eq(11n, F.relation_code(r)) || (Nat.is_eq(12n, F.relation_code(r)) || False{}), e)
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 11n), Nat.is_eq(11n, F.relation_code(r)), N.is_eq_sym(F.relation_code(r), 11n)) : {Bool.not(_ || Nat.is_eq(F.relation_code(r), 12n)) || Bool.not(Nat.is_eq(s, 0n)) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 12n), Nat.is_eq(12n, F.relation_code(r)), N.is_eq_sym(F.relation_code(r), 12n)) : {Bool.not(Nat.is_eq(11n, F.relation_code(r)) || _) || Bool.not(Nat.is_eq(s, 0n)) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(11n, F.relation_code(r)), False{}, L.or_false_l(Nat.is_eq(11n, F.relation_code(r)), Nat.is_eq(12n, F.relation_code(r)) || False{}, d)) : {Bool.not(_ || Nat.is_eq(12n, F.relation_code(r))) || Bool.not(Nat.is_eq(s, 0n)) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(12n, F.relation_code(r)), False{}, L.or_false_l(Nat.is_eq(12n, F.relation_code(r)), False{}, L.or_false_r(Nat.is_eq(11n, F.relation_code(r)), Nat.is_eq(12n, F.relation_code(r)) || False{}, d))) : {Bool.not(False{} || _) || Bool.not(Nat.is_eq(s, 0n)) == True{} : Bool}
  {==}

def z_out(scan: List<&2, T.Fact>, e: {SO.allout([11n, 12n], scan) == True{} : Bool}) -> {Z.allz(scan) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      Ox.and_true(Z.zok(T.Fact{r, o, s, v}), Z.allz(t), zo(r, o, s, v, L.and_l(Bool.not(P.in_fact([11n, 12n], T.Fact{r, o, s, v})), SO.allout([11n, 12n], t), e2)), z_out(t, L.and_r(Bool.not(P.in_fact([11n, 12n], T.Fact{r, o, s, v})), SO.allout([11n, 12n], t), e2)))

# Every folder and page of a reachable state has a nonzero parent.
def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {Z.allz(R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      z_out(R.snapshot(T.Genesis{a, users, seed}), SO.out_app([11n, 12n], R.directory_facts(users), seed, SO.dir_out([11n, 12n], users, {==}, {==}), SO.seed_out([11n, 12n], seed, seed, a, users, {==}, {==}, {==}, {==}, {==}, valid)))
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      step(R.snapshot(before), actor, cmd, at, reach(before, L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))
