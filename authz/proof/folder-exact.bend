import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ../kernel/reachability.bend as RC
import ../kernel/commands.bend as C
import ../kernel/seed.bend as Seed
import ../laws/folder-creator.bend as Laws
import ../laws/intent-folder-creator.bend as Creator
import ./logic.bend as L
import ./nat.bend as N
import ./proj.bend as P
import ./frame.bend as FR
import ./folder-field.bend as FF
import ./folder-unique.bend as FU
import ./ni-lib.bend as NL
import ./ni-reach.bend as NR
import ./seed-out.bend as SO
import ./uq-lib.bend as U

def base(+xs: List<&2, T.Fact>, +p: Nat, +f: Nat) -> {F.field(F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), T.FolderCreator{}, f) == F.field(xs, T.FolderCreator{}, f) : Maybe<&2, Nat>}:
  FF.frame(xs, F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), f, Equal.trans(List<&2, T.Fact>, P.proj([35n], F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n})), P.proj([35n], A.reserve(xs)), P.proj([35n], xs), P.proj_put_out([35n], A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}, {==}), P.proj_put_out([35n], xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, {==})))

def fresh_base(+xs: List<&2, T.Fact>, +p: Nat, +u: Nat, ni: {NL.NI(xs) == True{} : Bool}) -> {U.nk(False{}, F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), T.Fact{T.FolderCreator{}, A.next_id(xs), u, 0n}) == True{} : Bool}:
  FU.nk_put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}, A.next_id(xs), u, {==}, FU.nk_put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, A.next_id(xs), u, {==}, FU.fresh_nk(xs, A.next_id(xs), u, ni)))

def pick_field(c: Bool, +u: Nat, -a: Maybe<&2, Nat>, -b: Maybe<&2, Nat>, e: {a == b : Maybe<&2, Nat>}) -> {Bool.pick(Unit -> Maybe<&2, Nat>, c, z => Some{u}, z => a)(Unit{}) == Bool.pick(Maybe<&2, Nat>, c, Some{u}, b) : Maybe<&2, Nat>}:
  match c:
    case True{}: {==}
    case False{}: e

def folder_person(+xs: List<&2, T.Fact>, +p: Nat, +u: Nat, +f: Nat, ni: {NL.NI(xs) == True{} : Bool}) -> {F.field(R.evolve(xs, T.Person{u}, T.CreateFolder{p}), T.FolderCreator{}, f) == Creator.creator_after(xs, T.Person{u}, T.CreateFolder{p}, f, F.field(xs, T.FolderCreator{}, f)) : Maybe<&2, Nat>}:
  +bs = F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n})
  %Equal.sym(List<&2, T.Fact>, F.remove(bs, T.Fact{T.FolderCreator{}, A.next_id(xs), u, 0n}), bs, FF.remove_no_key(bs, A.next_id(xs), u, 0n, fresh_base(xs, p, u, ni))) : {F.field(T.Fact{T.FolderCreator{}, A.next_id(xs), u, 0n} <> _, T.FolderCreator{}, f) == Bool.pick(Maybe<&2, Nat>, Nat.is_eq(A.next_id(xs), f), Some{u}, F.field(xs, T.FolderCreator{}, f)) : Maybe<&2, Nat>}
  pick_field(Nat.is_eq(A.next_id(xs), f), u, F.field(bs, T.FolderCreator{}, f), F.field(xs, T.FolderCreator{}, f), base(xs, p, f))

def absent_at(+xs: List<&2, T.Fact>, +f: Nat, +ni: {NL.NI(xs) == True{} : Bool}, c: Bool, ec: {Nat.is_eq(A.next_id(xs), f) == c : Bool}, -bs: List<&2, T.Fact>, eq: {F.field(bs, T.FolderCreator{}, f) == F.field(xs, T.FolderCreator{}, f) : Maybe<&2, Nat>}) -> {F.field(bs, T.FolderCreator{}, f) == Bool.pick(Maybe<&2, Nat>, c, None{}, F.field(xs, T.FolderCreator{}, f)) : Maybe<&2, Nat>}:
  match c:
    case True{}:
      Equal.trans(Maybe<&2, Nat>, F.field(bs, T.FolderCreator{}, f), F.field(xs, T.FolderCreator{}, f), None{}, eq, Equal.trans(Maybe<&2, Nat>, F.field(xs, T.FolderCreator{}, f), F.field(xs, T.FolderCreator{}, A.next_id(xs)), None{}, Equal.cong(Nat, Maybe<&2, Nat>, id => F.field(xs, T.FolderCreator{}, id), f, A.next_id(xs), Equal.sym(Nat, A.next_id(xs), f, N.eq_of_is_eq(A.next_id(xs), f, ec))), FF.no_key(xs, A.next_id(xs), 0n, 0n, FU.fresh_nk(xs, A.next_id(xs), 0n, ni))))
    case False{}: eq

def folder(+xs: List<&2, T.Fact>, actor: T.Actor, +p: Nat, +f: Nat, ni: {NL.NI(xs) == True{} : Bool}) -> {F.field(R.evolve(xs, actor, T.CreateFolder{p}), T.FolderCreator{}, f) == Creator.creator_after(xs, actor, T.CreateFolder{p}, f, F.field(xs, T.FolderCreator{}, f)) : Maybe<&2, Nat>}:
  match actor:
    case T.Person{u}: folder_person(xs, p, u, f, ni)
    case T.Token{a}: absent_at(xs, f, ni, Nat.is_eq(A.next_id(xs), f), {==}, F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), base(xs, p, f))
    case T.Sync{}: absent_at(xs, f, ni, Nat.is_eq(A.next_id(xs), f), {==}, F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), base(xs, p, f))
    case T.SignIn{}: absent_at(xs, f, ni, Nat.is_eq(A.next_id(xs), f), {==}, F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), base(xs, p, f))

def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +f: Nat, +ni: {NL.NI(xs) == True{} : Bool}, uq: {U.uq(False{}, [35n], xs) == True{} : Bool}) -> {F.field(R.evolve(xs, actor, cmd), T.FolderCreator{}, f) == Creator.creator_after(xs, actor, cmd, f, F.field(xs, T.FolderCreator{}, f)) : Maybe<&2, Nat>}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      FF.frame(xs, R.evolve(xs, actor, T.FirstSignIn{nu, sy, invt}), f, FR.frame([35n], xs, actor, T.FirstSignIn{nu, sy, invt}, {==}))
    case T.Grant{+r, +g, +v}:
      FF.frame(xs, R.evolve(xs, actor, T.Grant{r, g, v}), f, FR.frame([35n], xs, actor, T.Grant{r, g, v}, {==}))
    case T.Revoke{+r, +g}:
      FF.frame(xs, R.evolve(xs, actor, T.Revoke{r, g}), f, FR.frame([35n], xs, actor, T.Revoke{r, g}, {==}))
    case T.Restrict{+r}:
      FF.frame(xs, R.evolve(xs, actor, T.Restrict{r}), f, FR.frame([35n], xs, actor, T.Restrict{r}, {==}))
    case T.Unrestrict{+r}:
      FF.frame(xs, R.evolve(xs, actor, T.Unrestrict{r}), f, FR.frame([35n], xs, actor, T.Unrestrict{r}, {==}))
    case T.Publish{+r}:
      FF.frame(xs, R.evolve(xs, actor, T.Publish{r}), f, FR.frame([35n], xs, actor, T.Publish{r}, {==}))
    case T.Unpublish{+r}:
      FF.frame(xs, R.evolve(xs, actor, T.Unpublish{r}), f, FR.frame([35n], xs, actor, T.Unpublish{r}, {==}))
    case T.CreateLink{+r, +e}:
      FF.frame(xs, R.evolve(xs, actor, T.CreateLink{r, e}), f, FR.frame([35n], xs, actor, T.CreateLink{r, e}, {==}))
    case T.RevokeLink{+l}:
      FF.frame(xs, R.evolve(xs, actor, T.RevokeLink{l}), f, FR.frame([35n], xs, actor, T.RevokeLink{l}, {==}))
    case T.CreateSpace{}:
      FF.frame(xs, R.evolve(xs, actor, T.CreateSpace{}), f, FR.frame([35n], xs, actor, T.CreateSpace{}, {==}))
    case T.CreateFolder{+p}:
      folder(xs, actor, p, f, ni)
    case T.CreatePage{+p}:
      FF.frame(xs, R.evolve(xs, actor, T.CreatePage{p}), f, FR.frame([35n], xs, actor, T.CreatePage{p}, {==}))
    case T.DeleteResource{+r}:
      FF.tree_delete(xs, r, f, uq)
    case T.MoveResource{+r, +d}:
      FF.frame(xs, R.evolve(xs, actor, T.MoveResource{r, d}), f, FR.frame([35n], xs, actor, T.MoveResource{r, d}, {==}))
    case T.CreateGroup{+g, +sy}:
      FF.frame(xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), f, FR.frame([35n], xs, actor, T.CreateGroup{g, sy}, {==}))
    case T.RenameGroup{+g, +name}:
      FF.frame(xs, R.evolve(xs, actor, T.RenameGroup{g, name}), f, FR.frame([35n], xs, actor, T.RenameGroup{g, name}, {==}))
    case T.DeleteGroup{+g}:
      FF.frame(xs, R.evolve(xs, actor, T.DeleteGroup{g}), f, FR.frame([35n], xs, actor, T.DeleteGroup{g}, {==}))
    case T.SetMembers{+g, +ms}:
      FF.frame(xs, R.evolve(xs, actor, T.SetMembers{g, ms}), f, FR.frame([35n], xs, actor, T.SetMembers{g, ms}, {==}))
    case T.AddMember{+g, +m}:
      FF.frame(xs, R.evolve(xs, actor, T.AddMember{g, m}), f, FR.frame([35n], xs, actor, T.AddMember{g, m}, {==}))
    case T.RemoveMember{+g, +m}:
      FF.frame(xs, R.evolve(xs, actor, T.RemoveMember{g, m}), f, FR.frame([35n], xs, actor, T.RemoveMember{g, m}, {==}))
    case T.AppointManager{+g, +v}:
      FF.frame(xs, R.evolve(xs, actor, T.AppointManager{g, v}), f, FR.frame([35n], xs, actor, T.AppointManager{g, v}, {==}))
    case T.RemoveManager{+g, +v}:
      FF.frame(xs, R.evolve(xs, actor, T.RemoveManager{g, v}), f, FR.frame([35n], xs, actor, T.RemoveManager{g, v}, {==}))
    case T.EnableUser{+v}:
      FF.frame(xs, R.evolve(xs, actor, T.EnableUser{v}), f, FR.frame([35n], xs, actor, T.EnableUser{v}, {==}))
    case T.DisableUser{+v}:
      FF.frame(xs, R.evolve(xs, actor, T.DisableUser{v}), f, FR.frame([35n], xs, actor, T.DisableUser{v}, {==}))
    case T.DeleteUser{+v}:
      FF.user_delete(xs, v, f, uq)
    case T.AddAdmin{+v}:
      FF.frame(xs, R.evolve(xs, actor, T.AddAdmin{v}), f, FR.frame([35n], xs, actor, T.AddAdmin{v}, {==}))
    case T.RemoveAdmin{+v}:
      FF.frame(xs, R.evolve(xs, actor, T.RemoveAdmin{v}), f, FR.frame([35n], xs, actor, T.RemoveAdmin{v}, {==}))
    case T.GrantCreator{+g}:
      FF.frame(xs, R.evolve(xs, actor, T.GrantCreator{g}), f, FR.frame([35n], xs, actor, T.GrantCreator{g}, {==}))
    case T.RevokeCreator{+g}:
      FF.frame(xs, R.evolve(xs, actor, T.RevokeCreator{g}), f, FR.frame([35n], xs, actor, T.RevokeCreator{g}, {==}))
    case T.CreateAgent{+mx, +sc}:
      FF.frame(xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), f, FR.frame([35n], xs, actor, T.CreateAgent{mx, sc}, {==}))
    case T.EditAgent{+ag, +mx, +sc}:
      FF.frame(xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), f, FR.frame([35n], xs, actor, T.EditAgent{ag, mx, sc}, {==}))
    case T.RevokeAgent{+ag}:
      FF.frame(xs, R.evolve(xs, actor, T.RevokeAgent{ag}), f, FR.frame([35n], xs, actor, T.RevokeAgent{ag}, {==}))
    case T.ProvisionUser{+nu, +active}:
      FF.frame(xs, R.evolve(xs, actor, T.ProvisionUser{nu, active}), f, FR.frame([35n], xs, actor, T.ProvisionUser{nu, active}, {==}))
    case T.ConvertUser{+nu}:
      FF.frame(xs, R.evolve(xs, actor, T.ConvertUser{nu}), f, FR.frame([35n], xs, actor, T.ConvertUser{nu}, {==}))
    case T.AdminBatch{+changes}:
      FF.frame(xs, R.evolve(xs, actor, T.AdminBatch{changes}), f, FR.frame([35n], xs, actor, T.AdminBatch{changes}, {==}))

def out_none(xs: List<&2, T.Fact>, +f: Nat, out: {SO.allout([35n], xs) == True{} : Bool}) -> {F.field(xs, T.FolderCreator{}, f) == None{} : Maybe<&2, Nat>}:
  match xs:
    case Nil{}: {==}
    case T.Fact{+r, +o, +u, +v} <> +rest:
      +ee = out
      +nr0 = L.or_false_l(Nat.is_eq(35n, F.relation_code(r)), False{}, L.not_true(P.in_fact([35n], T.Fact{r, o, u, v}), L.and_l(Bool.not(P.in_fact([35n], T.Fact{r, o, u, v})), SO.allout([35n], rest), ee)))
      +nr = Equal.trans(Bool, Nat.is_eq(F.relation_code(r), 35n), Nat.is_eq(35n, F.relation_code(r)), False{}, N.is_eq_sym(F.relation_code(r), 35n), nr0)
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 35n) && Nat.is_eq(o, f), False{}, L.and_false_l(Nat.is_eq(F.relation_code(r), 35n), Nat.is_eq(o, f), nr)) : {Bool.pick(Unit -> Maybe<&2, Nat>, _, z => Some{u}, z => F.field(rest, T.FolderCreator{}, f))(Unit{}) == None{} : Maybe<&2, Nat>}
      out_none(rest, f, L.and_r(Bool.not(P.in_fact([35n], T.Fact{r, o, u, v})), SO.allout([35n], rest), ee))

def Laws.folder_creator_exact(s, valid, f):
  match s:
    case T.Genesis{+a, +users, +seed}:
      out_none(R.snapshot(T.Genesis{a, users, seed}), f, SO.out_app([35n], R.directory_facts(users), seed, SO.dir_out([35n], users, {==}, {==}), SO.seed_out([35n], seed, seed, a, users, {==}, {==}, {==}, {==}, {==}, valid)))
    case T.Event{+before, +actor, +cmd, +at}:
      +vb = L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), valid)
      %Laws.folder_creator_exact(before, vb, f) : {F.field(R.evolve(R.snapshot(before), actor, cmd), T.FolderCreator{}, f) == Creator.creator_after(R.snapshot(before), actor, cmd, f, _) : Maybe<&2, Nat>}
      step(R.snapshot(before), actor, cmd, f, NR.reach(before, vb), FU.reach(before, vb))
