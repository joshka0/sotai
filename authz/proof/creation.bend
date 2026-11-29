import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/allocation.bend as A
import ../kernel/mutations.bend as M
import ../laws/transition-effects.bend as Effects
import ./logic.bend as L
import ./nat.bend as N
import ./has.bend as H
import ./outcomes.bend as O

def fresh_step(c: Bool, +o: Nat, +n: Nat, -r1: Bool, -r2: Bool, e: {Nat.is_ge(n, Bool.pick(Nat, c, 1n+o, 1n)) == True{} : Bool}) -> {c && Nat.is_eq(o, n) && r1 && r2 == False{} : Bool}:
  match c:
    case True{}:
      %Equal.sym(Bool, Nat.is_eq(o, n), False{}, N.ne_of_ge_succ(o, n, e)) : {True{} && _ && r1 && r2 == False{} : Bool}
      {==}
    case False{}:
      {==}

# No used id reaches the next allocation.
def fresh(scan: List<&2, T.Fact>, +n: Nat, e: {Nat.is_ge(n, A.next_id(scan)) == True{} : Bool}) -> {F.has(scan, T.Fact{T.UsedId{}, n, 0n, 0n}) == False{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +h = e
      O.or_false(F.fact_eq(T.Fact{r, o, u, v}, T.Fact{T.UsedId{}, n, 0n, 0n}), F.has(t, T.Fact{T.UsedId{}, n, 0n, 0n}), fresh_step(F.same_relation(r, T.UsedId{}), o, n, Nat.is_eq(u, 0n), Nat.is_eq(v, 0n), N.ge_split_l(n, Bool.pick(Nat, F.same_relation(r, T.UsedId{}), 1n+o, 1n), A.next_id(t), h)), fresh(t, n, N.ge_split_r(n, Bool.pick(Nat, F.same_relation(r, T.UsedId{}), 1n+o, 1n), A.next_id(t), h)))

def mg_keep(+Y: List<&2, T.Fact>, owner: Maybe<&2, Nat>, +n: Nat, e: {F.has(Y, T.Fact{T.UsedId{}, n, 0n, 0n}) == True{} : Bool}) -> {F.has(M.manager_grant(Y, owner, n, False{}), T.Fact{T.UsedId{}, n, 0n, 0n}) == True{} : Bool}:
  match owner:
    case None{}:
      e
    case Some{+u}:
      H.put_keep(F.drop_key(M.clear_origin(Y, T.User{u}, n), T.Fact{T.GrantUser{}, n, u, 4n}), T.Fact{T.GrantUser{}, n, u, 4n}, T.Fact{T.UsedId{}, n, 0n, 0n}, H.dk_keep(M.clear_origin(Y, T.User{u}, n), T.Fact{T.GrantUser{}, n, u, 4n}, T.Fact{T.UsedId{}, n, 0n, 0n}, H.dk_keep(Y, T.Fact{T.RestrictGrant{}, n, u, 0n}, T.Fact{T.UsedId{}, n, 0n, 0n}, e, {==}), {==}), {==})

def creator_keep(+Y: List<&2, T.Fact>, +n: Nat, owner: Maybe<&2, Nat>, e: {F.has(Y, T.Fact{T.UsedId{}, n, 0n, 0n}) == True{} : Bool}) -> {F.has(F.add_optional(Y, R.creator_fact(n, owner)), T.Fact{T.UsedId{}, n, 0n, 0n}) == True{} : Bool}:
  match owner:
    case None{}:
      e
    case Some{+u}:
      H.put_keep(Y, T.Fact{T.LinkCreator{}, n, u, 0n}, T.Fact{T.UsedId{}, n, 0n, 0n}, e, {==})

def expiry_keep(+Y: List<&2, T.Fact>, +n: Nat, ex: Maybe<&2, Nat>, e: {F.has(Y, T.Fact{T.UsedId{}, n, 0n, 0n}) == True{} : Bool}) -> {F.has(F.add_optional(Y, R.expiry_fact(n, ex)), T.Fact{T.UsedId{}, n, 0n, 0n}) == True{} : Bool}:
  match ex:
    case None{}:
      e
    case Some{+d}:
      H.put_keep(Y, T.Fact{T.LinkExpiry{}, n, d, 0n}, T.Fact{T.UsedId{}, n, 0n, 0n}, e, {==})

def not_alloc(-s: T.State, -actor: T.Actor, -cmd: T.Command, -at: Nat, e: {False{} == True{} : Bool}) -> {F.flag(R.snapshot(T.Event{s, actor, cmd, at}), T.UsedId{}, A.next_id(R.snapshot(s))) == True{} : Bool}:
  L.absurd_ft({F.flag(R.snapshot(T.Event{s, actor, cmd, at}), T.UsedId{}, A.next_id(R.snapshot(s))) == True{} : Bool}, e)

def folder_keep(+Y: List<&2, T.Fact>, +n: Nat, actor: T.Actor, e: {F.has(Y, T.Fact{T.UsedId{}, n, 0n, 0n}) == True{} : Bool}) -> {F.has(F.add_optional(Y, R.folder_creator(n, actor)), T.Fact{T.UsedId{}, n, 0n, 0n}) == True{} : Bool}:
  match actor:
    case T.Person{+u}: H.put_mono(Y, T.Fact{T.FolderCreator{}, n, u, 0n}, T.Fact{T.UsedId{}, n, 0n, 0n}, e)
    case T.Token{a}: e
    case T.Sync{}: e
    case T.SignIn{}: e

def used_after(+s: T.State, +actor: T.Actor, cmd: T.Command, +at: Nat, alloc: {Effects.allocates(cmd) == True{} : Bool}) -> {F.flag(R.snapshot(T.Event{s, actor, cmd, at}), T.UsedId{}, A.next_id(R.snapshot(s))) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +inv}:
      not_alloc(s, actor, T.FirstSignIn{nu, sy, inv}, at, alloc)
    case T.Grant{+r, +g, +v}:
      not_alloc(s, actor, T.Grant{r, g, v}, at, alloc)
    case T.Revoke{+r, +g}:
      not_alloc(s, actor, T.Revoke{r, g}, at, alloc)
    case T.Restrict{+r}:
      not_alloc(s, actor, T.Restrict{r}, at, alloc)
    case T.Unrestrict{+r}:
      not_alloc(s, actor, T.Unrestrict{r}, at, alloc)
    case T.Publish{+r}:
      not_alloc(s, actor, T.Publish{r}, at, alloc)
    case T.Unpublish{+r}:
      not_alloc(s, actor, T.Unpublish{r}, at, alloc)
    case T.CreateLink{+r, +e}:
      expiry_keep(F.add_optional(F.put(A.reserve(R.snapshot(s)), T.Fact{T.LinkTarget{}, A.next_id(R.snapshot(s)), r, 0n}), R.creator_fact(A.next_id(R.snapshot(s)), R.actor_user(R.snapshot(s), actor))), A.next_id(R.snapshot(s)), e, creator_keep(F.put(A.reserve(R.snapshot(s)), T.Fact{T.LinkTarget{}, A.next_id(R.snapshot(s)), r, 0n}), A.next_id(R.snapshot(s)), R.actor_user(R.snapshot(s), actor), H.put_keep(A.reserve(R.snapshot(s)), T.Fact{T.LinkTarget{}, A.next_id(R.snapshot(s)), r, 0n}, T.Fact{T.UsedId{}, A.next_id(R.snapshot(s)), 0n, 0n}, H.put_self(R.snapshot(s), T.Fact{T.UsedId{}, A.next_id(R.snapshot(s)), 0n, 0n}), {==})))
    case T.RevokeLink{+l}:
      not_alloc(s, actor, T.RevokeLink{l}, at, alloc)
    case T.CreateSpace{}:
      mg_keep(F.put(A.reserve(R.snapshot(s)), T.Fact{T.Space{}, A.next_id(R.snapshot(s)), 0n, 0n}), R.actor_user(R.snapshot(s), actor), A.next_id(R.snapshot(s)), H.put_keep(A.reserve(R.snapshot(s)), T.Fact{T.Space{}, A.next_id(R.snapshot(s)), 0n, 0n}, T.Fact{T.UsedId{}, A.next_id(R.snapshot(s)), 0n, 0n}, H.put_self(R.snapshot(s), T.Fact{T.UsedId{}, A.next_id(R.snapshot(s)), 0n, 0n}), {==}))
    case T.CreateFolder{+p}:
      folder_keep(F.put(A.reserve(R.snapshot(s)), T.Fact{T.Folder{}, A.next_id(R.snapshot(s)), p, 0n}), A.next_id(R.snapshot(s)), actor, H.put_keep(A.reserve(R.snapshot(s)), T.Fact{T.Folder{}, A.next_id(R.snapshot(s)), p, 0n}, T.Fact{T.UsedId{}, A.next_id(R.snapshot(s)), 0n, 0n}, H.put_self(R.snapshot(s), T.Fact{T.UsedId{}, A.next_id(R.snapshot(s)), 0n, 0n}), {==}))
    case T.CreatePage{+p}:
      H.put_keep(A.reserve(R.snapshot(s)), T.Fact{T.Page{}, A.next_id(R.snapshot(s)), p, 0n}, T.Fact{T.UsedId{}, A.next_id(R.snapshot(s)), 0n, 0n}, H.put_self(R.snapshot(s), T.Fact{T.UsedId{}, A.next_id(R.snapshot(s)), 0n, 0n}), {==})
    case T.DeleteResource{+r}:
      not_alloc(s, actor, T.DeleteResource{r}, at, alloc)
    case T.MoveResource{+r, +d}:
      not_alloc(s, actor, T.MoveResource{r, d}, at, alloc)
    case T.CreateGroup{+g, +sy}:
      not_alloc(s, actor, T.CreateGroup{g, sy}, at, alloc)
    case T.RenameGroup{+g, +name}:
      not_alloc(s, actor, T.RenameGroup{g, name}, at, alloc)
    case T.DeleteGroup{+g}:
      not_alloc(s, actor, T.DeleteGroup{g}, at, alloc)
    case T.SetMembers{+g, +ms}:
      not_alloc(s, actor, T.SetMembers{g, ms}, at, alloc)
    case T.AddMember{+g, +m}:
      not_alloc(s, actor, T.AddMember{g, m}, at, alloc)
    case T.RemoveMember{+g, +m}:
      not_alloc(s, actor, T.RemoveMember{g, m}, at, alloc)
    case T.AppointManager{+g, +v}:
      not_alloc(s, actor, T.AppointManager{g, v}, at, alloc)
    case T.RemoveManager{+g, +v}:
      not_alloc(s, actor, T.RemoveManager{g, v}, at, alloc)
    case T.EnableUser{+v}:
      not_alloc(s, actor, T.EnableUser{v}, at, alloc)
    case T.DisableUser{+v}:
      not_alloc(s, actor, T.DisableUser{v}, at, alloc)
    case T.DeleteUser{+v}:
      not_alloc(s, actor, T.DeleteUser{v}, at, alloc)
    case T.AddAdmin{+v}:
      not_alloc(s, actor, T.AddAdmin{v}, at, alloc)
    case T.RemoveAdmin{+v}:
      not_alloc(s, actor, T.RemoveAdmin{v}, at, alloc)
    case T.GrantCreator{+g}:
      not_alloc(s, actor, T.GrantCreator{g}, at, alloc)
    case T.RevokeCreator{+g}:
      not_alloc(s, actor, T.RevokeCreator{g}, at, alloc)
    case T.CreateAgent{+mx, +sc}:
      not_alloc(s, actor, T.CreateAgent{mx, sc}, at, alloc)
    case T.EditAgent{+a, +mx, +sc}:
      not_alloc(s, actor, T.EditAgent{a, mx, sc}, at, alloc)
    case T.RevokeAgent{+a}:
      not_alloc(s, actor, T.RevokeAgent{a}, at, alloc)
    case T.ProvisionUser{+u, +active}:
      not_alloc(s, actor, T.ProvisionUser{u, active}, at, alloc)
    case T.ConvertUser{+u}:
      not_alloc(s, actor, T.ConvertUser{u}, at, alloc)
    case T.AdminBatch{+changes}:
      not_alloc(s, actor, T.AdminBatch{changes}, at, alloc)

def Effects.creation_never_reuses_an_id(s, valid, at, actor, cmd, allocates, accepted):
  O.and_true(Bool.not(F.flag(R.snapshot(s), T.UsedId{}, A.next_id(R.snapshot(s)))), F.flag(R.snapshot(T.Event{s, actor, cmd, at}), T.UsedId{}, A.next_id(R.snapshot(s))), L.not_false(F.flag(R.snapshot(s), T.UsedId{}, A.next_id(R.snapshot(s))), fresh(R.snapshot(s), A.next_id(R.snapshot(s)), Nat.ge_refl(A.next_id(R.snapshot(s))))), used_after(s, actor, cmd, at, allocates))
