import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/reachability.bend as RC
import ../kernel/seed.bend as Seed
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./frame.bend as FR
import ./inv-groups-step.bend as GS
import ./seed-out.bend as SO
import ./ni-lib.bend as NL
import ./ni-reach.bend as NR
import ./ni-move.bend as NM
import ./ts-lib.bend as TS
import ./ts-frame.bend as TF
import ./ts-cmd.bend as TCm
import ./ts-space2.bend as TSp

def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, +iv: {TS.ts(xs, xs) == True{} : Bool}, ni: {NL.NI(xs) == True{} : Bool}, perm: {RC.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {TS.ts(R.evolve(xs, actor, cmd), R.evolve(xs, actor, cmd)) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.FirstSignIn{nu, sy, invt}), FR.frame(TF.TC(), xs, actor, T.FirstSignIn{nu, sy, invt}, {==}), iv)
    case T.Grant{+r, +g, +v}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.Grant{r, g, v}), FR.frame(TF.TC(), xs, actor, T.Grant{r, g, v}, {==}), iv)
    case T.Revoke{+r, +g}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.Revoke{r, g}), FR.frame(TF.TC(), xs, actor, T.Revoke{r, g}, {==}), iv)
    case T.Restrict{+r}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.Restrict{r}), FR.frame(TF.TC(), xs, actor, T.Restrict{r}, {==}), iv)
    case T.Unrestrict{+r}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.Unrestrict{r}), FR.frame(TF.TC(), xs, actor, T.Unrestrict{r}, {==}), iv)
    case T.Publish{+r}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.Publish{r}), FR.frame(TF.TC(), xs, actor, T.Publish{r}, {==}), iv)
    case T.Unpublish{+r}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.Unpublish{r}), FR.frame(TF.TC(), xs, actor, T.Unpublish{r}, {==}), iv)
    case T.CreateLink{+r, +e}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.CreateLink{r, e}), FR.frame(TF.TC(), xs, actor, T.CreateLink{r, e}, {==}), iv)
    case T.RevokeLink{+l}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.RevokeLink{l}), FR.frame(TF.TC(), xs, actor, T.RevokeLink{l}, {==}), iv)
    case T.CreateSpace{}:
      TSp.ts_space(xs, R.actor_user(xs, actor), ni, iv)
    case T.CreateFolder{+p}:
      TF.ts_frame(F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), R.evolve(xs, actor, T.CreateFolder{p}), FR.folder_out(TF.TC(), F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), A.next_id(xs), actor, {==}), TCm.ts_node(xs, T.Fact{T.Folder{}, A.next_id(xs), p, 0n}, Equal.trans(List<&2, T.Fact>, P.proj([10n], F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n})), P.proj([10n], R.evolve(xs, actor, T.CreateFolder{p})), P.proj([10n], xs), Equal.sym(List<&2, T.Fact>, P.proj([10n], R.evolve(xs, actor, T.CreateFolder{p})), P.proj([10n], F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n})), FR.folder_out([10n], F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), A.next_id(xs), actor, {==})), FR.frame([10n], xs, actor, T.CreateFolder{p}, {==})), TCm.ok_new(xs, T.Folder{}, p, ni), iv))
    case T.CreatePage{+p}:
      TCm.ts_node(xs, T.Fact{T.Page{}, A.next_id(xs), p, 0n}, FR.frame([10n], xs, actor, T.CreatePage{p}, {==}), TCm.ok_new(xs, T.Page{}, p, ni), iv)
    case T.DeleteResource{+r}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.DeleteResource{r}), FR.frame(TF.TC(), xs, actor, T.DeleteResource{r}, {==}), iv)
    case T.MoveResource{+r, +d}:
      TCm.ts_move(xs, r, d, NM.mv_dec(xs, actor, r, d, at, GS.perm_eq(C.decision(xs, actor, T.MoveResource{r, d}, at), perm)), FR.frame([10n], xs, actor, T.MoveResource{r, d}, {==}), iv)
    case T.CreateGroup{+g, +sy}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), FR.frame(TF.TC(), xs, actor, T.CreateGroup{g, sy}, {==}), iv)
    case T.RenameGroup{+g, +name}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.RenameGroup{g, name}), FR.frame(TF.TC(), xs, actor, T.RenameGroup{g, name}, {==}), iv)
    case T.DeleteGroup{+g}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.DeleteGroup{g}), FR.frame(TF.TC(), xs, actor, T.DeleteGroup{g}, {==}), iv)
    case T.SetMembers{+g, +ms}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.SetMembers{g, ms}), FR.frame(TF.TC(), xs, actor, T.SetMembers{g, ms}, {==}), iv)
    case T.AddMember{+g, +m}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.AddMember{g, m}), FR.frame(TF.TC(), xs, actor, T.AddMember{g, m}, {==}), iv)
    case T.RemoveMember{+g, +m}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.RemoveMember{g, m}), FR.frame(TF.TC(), xs, actor, T.RemoveMember{g, m}, {==}), iv)
    case T.AppointManager{+g, +v}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.AppointManager{g, v}), FR.frame(TF.TC(), xs, actor, T.AppointManager{g, v}, {==}), iv)
    case T.RemoveManager{+g, +v}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.RemoveManager{g, v}), FR.frame(TF.TC(), xs, actor, T.RemoveManager{g, v}, {==}), iv)
    case T.EnableUser{+v}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.EnableUser{v}), FR.frame(TF.TC(), xs, actor, T.EnableUser{v}, {==}), iv)
    case T.DisableUser{+v}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.DisableUser{v}), FR.frame(TF.TC(), xs, actor, T.DisableUser{v}, {==}), iv)
    case T.DeleteUser{+v}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.DeleteUser{v}), FR.frame(TF.TC(), xs, actor, T.DeleteUser{v}, {==}), iv)
    case T.AddAdmin{+v}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.AddAdmin{v}), FR.frame(TF.TC(), xs, actor, T.AddAdmin{v}, {==}), iv)
    case T.RemoveAdmin{+v}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.RemoveAdmin{v}), FR.frame(TF.TC(), xs, actor, T.RemoveAdmin{v}, {==}), iv)
    case T.GrantCreator{+g}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.GrantCreator{g}), FR.frame(TF.TC(), xs, actor, T.GrantCreator{g}, {==}), iv)
    case T.RevokeCreator{+g}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.RevokeCreator{g}), FR.frame(TF.TC(), xs, actor, T.RevokeCreator{g}, {==}), iv)
    case T.CreateAgent{+mx, +sc}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), FR.frame(TF.TC(), xs, actor, T.CreateAgent{mx, sc}, {==}), iv)
    case T.EditAgent{+ag, +mx, +sc}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), FR.frame(TF.TC(), xs, actor, T.EditAgent{ag, mx, sc}, {==}), iv)
    case T.RevokeAgent{+ag}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.RevokeAgent{ag}), FR.frame(TF.TC(), xs, actor, T.RevokeAgent{ag}, {==}), iv)
    case T.ProvisionUser{+nu, +active}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.ProvisionUser{nu, active}), FR.frame(TF.TC(), xs, actor, T.ProvisionUser{nu, active}, {==}), iv)
    case T.ConvertUser{+nu}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.ConvertUser{nu}), FR.frame(TF.TC(), xs, actor, T.ConvertUser{nu}, {==}), iv)
    case T.AdminBatch{+changes}:
      TF.ts_frame(xs, R.evolve(xs, actor, T.AdminBatch{changes}), FR.frame(TF.TC(), xs, actor, T.AdminBatch{changes}, {==}), iv)

def to_out(+L0: List<&2, T.Fact>, +r: T.Relation, -o: Nat, -u: Nat, -v: Nat, e: {Bool.not(P.in_fact([11n, 12n], T.Fact{r, o, u, v})) == True{} : Bool}) -> {TS.tsok(L0, T.Fact{r, o, u, v}) == True{} : Bool}:
  +d = L.not_true(Nat.is_eq(11n, F.relation_code(r)) || (Nat.is_eq(12n, F.relation_code(r)) || False{}), e)
  %N.is_eq_sym(11n, F.relation_code(r)) : {Bool.not(_ || Nat.is_eq(F.relation_code(r), 12n)) || Bool.not(F.exists(F.field(L0, T.Space{}, o))) == True{} : Bool}
  %N.is_eq_sym(12n, F.relation_code(r)) : {Bool.not(Nat.is_eq(11n, F.relation_code(r)) || _) || Bool.not(F.exists(F.field(L0, T.Space{}, o))) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(11n, F.relation_code(r)), False{}, L.or_false_l(Nat.is_eq(11n, F.relation_code(r)), Nat.is_eq(12n, F.relation_code(r)) || False{}, d)) : {Bool.not(_ || Nat.is_eq(12n, F.relation_code(r))) || Bool.not(F.exists(F.field(L0, T.Space{}, o))) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(12n, F.relation_code(r)), False{}, L.or_false_l(Nat.is_eq(12n, F.relation_code(r)), False{}, L.or_false_r(Nat.is_eq(11n, F.relation_code(r)), Nat.is_eq(12n, F.relation_code(r)) || False{}, d))) : {Bool.not(False{} || _) || Bool.not(F.exists(F.field(L0, T.Space{}, o))) == True{} : Bool}
  {==}

def ts_out(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>, e: {SO.allout([11n, 12n], scan) == True{} : Bool}) -> {TS.ts(scan, L0) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      Ox.and_true(TS.tsok(L0, T.Fact{r, o, u, v}), TS.ts(t, L0), to_out(L0, r, o, u, v, L.and_l(Bool.not(P.in_fact([11n, 12n], T.Fact{r, o, u, v})), SO.allout([11n, 12n], t), e2)), ts_out(t, L0, L.and_r(Bool.not(P.in_fact([11n, 12n], T.Fact{r, o, u, v})), SO.allout([11n, 12n], t), e2)))

def genesis(+a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, v: {Seed.seed_valid(seed, seed, a, users) == True{} : Bool}) -> {TS.ts(R.snapshot(T.Genesis{a, users, seed}), R.snapshot(T.Genesis{a, users, seed})) == True{} : Bool}:
  ts_out(R.snapshot(T.Genesis{a, users, seed}), R.snapshot(T.Genesis{a, users, seed}), SO.out_app([11n, 12n], R.directory_facts(users), seed, SO.dir_out([11n, 12n], users, {==}, {==}), SO.seed_out([11n, 12n], seed, seed, a, users, {==}, {==}, {==}, {==}, {==}, v)))

# No reachable state has an id that is both a space and a folder or page.
def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {TS.ts(R.snapshot(s), R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      genesis(a, users, seed, valid)
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      +vb = L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)
      step(R.snapshot(before), actor, cmd, at, reach(before, vb), NR.reach(before, vb), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))
