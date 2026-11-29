import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ../kernel/users.bend as Users
import ../kernel/mutations.bend as M
import ../kernel/reachability.bend as RC
import ../kernel/commands.bend as C
import ../kernel/seed.bend as Seed
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ./proj.bend as P
import ./frame.bend as FR
import ./seed-out.bend as SO
import ./ni-lib.bend as NL
import ./ni-reach.bend as NR
import ./uq-lib.bend as U
import ./uq-filt.bend as UF
import ./uq-ops.bend as UO
import ./uq-ops2.bend as UO2
import ./uq-dg.bend as UD
import ./uq-frame.bend as UFr

def fresh_head(rel: T.Relation, +o: Nat, -v: Nat, -w: Nat, +n: Nat, -u: Nat, ok: {NL.ok(n, T.Fact{rel, o, v, w}) == True{} : Bool}) -> {Bool.not(U.sk(False{}, T.Fact{rel, o, v, w}, T.Fact{T.FolderCreator{}, n, u, 0n})) == True{} : Bool}:
  match rel:
    case T.KnownUser{}:
      {==}
    case T.Active{}:
      {==}
    case T.Admin{}:
      {==}
    case T.CreatorUser{}:
      {==}
    case T.CreatorGroup{}:
      {==}
    case T.LocalGroup{}:
      {==}
    case T.SyncedGroup{}:
      {==}
    case T.MemberUser{}:
      {==}
    case T.MemberGroup{}:
      {==}
    case T.GroupManager{}:
      {==}
    case T.Space{}:
      {==}
    case T.Folder{}:
      {==}
    case T.Page{}:
      {==}
    case T.Tombstone{}:
      {==}
    case T.GrantUser{}:
      {==}
    case T.GrantGroup{}:
      {==}
    case T.GrantAgent{}:
      {==}
    case T.RestrictGrant{}:
      {==}
    case T.UsedId{}:
      {==}
    case T.SyncedUser{}:
      {==}
    case T.GroupDeleted{}:
      {==}
    case T.SyncDisabled{}:
      {==}
    case T.LocalDisabled{}:
      {==}
    case T.UserDeleted{}:
      {==}
    case T.Restricted{}:
      {==}
    case T.Published{}:
      {==}
    case T.AgentOwner{}:
      {==}
    case T.AgentMaximum{}:
      {==}
    case T.AgentScope{}:
      {==}
    case T.AgentBounded{}:
      {==}
    case T.AgentRevoked{}:
      {==}
    case T.LinkTarget{}:
      {==}
    case T.LinkCreator{}:
      {==}
    case T.LinkExpiry{}:
      {==}
    case T.LinkRevoked{}:
      {==}
    case T.FolderCreator{}:
      L.not_false(Nat.is_eq(o, n) && True{}, L.and_false_l(Nat.is_eq(o, n), True{}, N.ne_of_ge_succ(o, n, ok)))

def fresh_nk(scan: List<&2, T.Fact>, +n: Nat, +u: Nat, e: {NL.allr(n, scan) == True{} : Bool}) -> {U.nk(False{}, scan, T.Fact{T.FolderCreator{}, n, u, 0n}) == True{} : Bool}:
  match scan:
    case Nil{}: {==}
    case T.Fact{+rel, +o, +v, +w} <> +rest:
      +ee = e
      O.and_true(Bool.not(U.sk(False{}, T.Fact{rel, o, v, w}, T.Fact{T.FolderCreator{}, n, u, 0n})), U.nk(False{}, rest, T.Fact{T.FolderCreator{}, n, u, 0n}), fresh_head(rel, o, v, w, n, u, L.and_l(NL.ok(n, T.Fact{rel, o, v, w}), NL.allr(n, rest), ee)), fresh_nk(rest, n, u, L.and_r(NL.ok(n, T.Fact{rel, o, v, w}), NL.allr(n, rest), ee)))

def nk_put(+xs: List<&2, T.Fact>, +fact: T.Fact, +n: Nat, +u: Nat, out: {P.in_fact([35n], fact) == False{} : Bool}, nk: {U.nk(False{}, xs, T.Fact{T.FolderCreator{}, n, u, 0n}) == True{} : Bool}) -> {U.nk(False{}, F.put(xs, fact), T.Fact{T.FolderCreator{}, n, u, 0n}) == True{} : Bool}:
  O.and_true(Bool.not(U.sk(False{}, fact, T.Fact{T.FolderCreator{}, n, u, 0n})), U.nk(False{}, F.remove(xs, fact), T.Fact{T.FolderCreator{}, n, u, 0n}), UD.sk_out(False{}, [35n], fact, T.Fact{T.FolderCreator{}, n, u, 0n}, out, {==}), UF.nk_rm(False{}, xs, fact, T.Fact{T.FolderCreator{}, n, u, 0n}, nk))

def folder(+xs: List<&2, T.Fact>, +p: Nat, actor: T.Actor, +ni: {NL.NI(xs) == True{} : Bool}, +uq: {U.uq(False{}, [35n], xs) == True{} : Bool}) -> {U.uq(False{}, [35n], R.evolve(xs, actor, T.CreateFolder{p})) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      UO.uq_put(False{}, [35n], F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), T.Fact{T.FolderCreator{}, A.next_id(xs), u, 0n}, nk_put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}, A.next_id(xs), u, {==}, nk_put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, A.next_id(xs), u, {==}, fresh_nk(xs, A.next_id(xs), u, ni))), UO.put_out(False{}, [35n], A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}, {==}, UO.put_out(False{}, [35n], xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, {==}, uq)))
    case T.Token{a}: UO.put_out(False{}, [35n], A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}, {==}, UO.put_out(False{}, [35n], xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, {==}, uq))
    case T.Sync{}: UO.put_out(False{}, [35n], A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}, {==}, UO.put_out(False{}, [35n], xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, {==}, uq))
    case T.SignIn{}: UO.put_out(False{}, [35n], A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}, {==}, UO.put_out(False{}, [35n], xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, {==}, uq))

def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +ni: {NL.NI(xs) == True{} : Bool}, uq: {U.uq(False{}, [35n], xs) == True{} : Bool}) -> {U.uq(False{}, [35n], R.evolve(xs, actor, cmd)) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.FirstSignIn{nu, sy, invt}), FR.frame([35n], xs, actor, T.FirstSignIn{nu, sy, invt}, {==}), uq)
    case T.Grant{+r, +g, +v}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.Grant{r, g, v}), FR.frame([35n], xs, actor, T.Grant{r, g, v}, {==}), uq)
    case T.Revoke{+r, +g}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.Revoke{r, g}), FR.frame([35n], xs, actor, T.Revoke{r, g}, {==}), uq)
    case T.Restrict{+r}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.Restrict{r}), FR.frame([35n], xs, actor, T.Restrict{r}, {==}), uq)
    case T.Unrestrict{+r}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.Unrestrict{r}), FR.frame([35n], xs, actor, T.Unrestrict{r}, {==}), uq)
    case T.Publish{+r}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.Publish{r}), FR.frame([35n], xs, actor, T.Publish{r}, {==}), uq)
    case T.Unpublish{+r}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.Unpublish{r}), FR.frame([35n], xs, actor, T.Unpublish{r}, {==}), uq)
    case T.CreateLink{+r, +e}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.CreateLink{r, e}), FR.frame([35n], xs, actor, T.CreateLink{r, e}, {==}), uq)
    case T.RevokeLink{+l}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.RevokeLink{l}), FR.frame([35n], xs, actor, T.RevokeLink{l}, {==}), uq)
    case T.CreateSpace{}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.CreateSpace{}), FR.frame([35n], xs, actor, T.CreateSpace{}, {==}), uq)
    case T.CreateFolder{+p}:
      folder(xs, p, actor, ni, uq)
    case T.CreatePage{+p}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.CreatePage{p}), FR.frame([35n], xs, actor, T.CreatePage{p}, {==}), uq)
    case T.DeleteResource{+r}:
      UO2.uq_tb(False{}, [35n], xs, xs, r, M.prune_subtree(xs, xs, r), {==}, UF.uq_pt(False{}, [35n], xs, xs, r, uq))
    case T.MoveResource{+r, +d}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.MoveResource{r, d}), FR.frame([35n], xs, actor, T.MoveResource{r, d}, {==}), uq)
    case T.CreateGroup{+g, +sy}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), FR.frame([35n], xs, actor, T.CreateGroup{g, sy}, {==}), uq)
    case T.RenameGroup{+g, +name}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.RenameGroup{g, name}), FR.frame([35n], xs, actor, T.RenameGroup{g, name}, {==}), uq)
    case T.DeleteGroup{+g}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.DeleteGroup{g}), FR.frame([35n], xs, actor, T.DeleteGroup{g}, {==}), uq)
    case T.SetMembers{+g, +ms}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.SetMembers{g, ms}), FR.frame([35n], xs, actor, T.SetMembers{g, ms}, {==}), uq)
    case T.AddMember{+g, +m}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.AddMember{g, m}), FR.frame([35n], xs, actor, T.AddMember{g, m}, {==}), uq)
    case T.RemoveMember{+g, +m}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.RemoveMember{g, m}), FR.frame([35n], xs, actor, T.RemoveMember{g, m}, {==}), uq)
    case T.AppointManager{+g, +v}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.AppointManager{g, v}), FR.frame([35n], xs, actor, T.AppointManager{g, v}, {==}), uq)
    case T.RemoveManager{+g, +v}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.RemoveManager{g, v}), FR.frame([35n], xs, actor, T.RemoveManager{g, v}, {==}), uq)
    case T.EnableUser{+v}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.EnableUser{v}), FR.frame([35n], xs, actor, T.EnableUser{v}, {==}), uq)
    case T.DisableUser{+v}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.DisableUser{v}), FR.frame([35n], xs, actor, T.DisableUser{v}, {==}), uq)
    case T.DeleteUser{+v}:
      UO.put_out(False{}, [35n], Users.reserve_agents(xs, v, Users.prune(xs, xs, v)), T.Fact{T.UserDeleted{}, v, 0n, 0n}, {==}, UO2.uq_ra(False{}, [35n], xs, v, Users.prune(xs, xs, v), {==}, UF.uq_pr(False{}, [35n], xs, xs, v, uq)))
    case T.AddAdmin{+v}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.AddAdmin{v}), FR.frame([35n], xs, actor, T.AddAdmin{v}, {==}), uq)
    case T.RemoveAdmin{+v}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.RemoveAdmin{v}), FR.frame([35n], xs, actor, T.RemoveAdmin{v}, {==}), uq)
    case T.GrantCreator{+g}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.GrantCreator{g}), FR.frame([35n], xs, actor, T.GrantCreator{g}, {==}), uq)
    case T.RevokeCreator{+g}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.RevokeCreator{g}), FR.frame([35n], xs, actor, T.RevokeCreator{g}, {==}), uq)
    case T.CreateAgent{+mx, +sc}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), FR.frame([35n], xs, actor, T.CreateAgent{mx, sc}, {==}), uq)
    case T.EditAgent{+ag, +mx, +sc}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), FR.frame([35n], xs, actor, T.EditAgent{ag, mx, sc}, {==}), uq)
    case T.RevokeAgent{+ag}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.RevokeAgent{ag}), FR.frame([35n], xs, actor, T.RevokeAgent{ag}, {==}), uq)
    case T.ProvisionUser{+nu, +active}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.ProvisionUser{nu, active}), FR.frame([35n], xs, actor, T.ProvisionUser{nu, active}, {==}), uq)
    case T.ConvertUser{+nu}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.ConvertUser{nu}), FR.frame([35n], xs, actor, T.ConvertUser{nu}, {==}), uq)
    case T.AdminBatch{+changes}:
      UFr.uq_frame(False{}, [35n], xs, R.evolve(xs, actor, T.AdminBatch{changes}), FR.frame([35n], xs, actor, T.AdminBatch{changes}, {==}), uq)

def genesis(+a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, valid: {Seed.seed_valid(seed, seed, a, users) == True{} : Bool}) -> {U.uq(False{}, [35n], R.snapshot(T.Genesis{a, users, seed})) == True{} : Bool}:
  UFr.uq_allout(False{}, [35n], R.snapshot(T.Genesis{a, users, seed}), SO.out_app([35n], R.directory_facts(users), seed, SO.dir_out([35n], users, {==}, {==}), SO.seed_out([35n], seed, seed, a, users, {==}, {==}, {==}, {==}, {==}, valid)))

def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {U.uq(False{}, [35n], R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}: genesis(a, users, seed, valid)
    case T.Event{+before, +actor, +cmd, at}:
      +vb = L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), valid)
      step(R.snapshot(before), actor, cmd, NR.reach(before, vb), reach(before, vb))
