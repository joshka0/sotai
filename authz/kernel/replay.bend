import Base
import ./types.bend as T
import ./facts.bend as F
import ./subjects.bend as S
import ./allocation.bend as A
import ./mutations.bend as M
import ./users.bend as Users
import ./admission.bend as Admission

# Actor ownership is optional: Sync can never create a user-0 grant.
def actor_user(+xs: List<&2, T.Fact>, +actor: T.Actor) -> Maybe<&2, Nat>:
  S.actor_owner(xs, actor)

def directory_facts(+users: List<&2, Nat>) -> List<&2, T.Fact>:
  match users:
    case Nil{}: Nil{}
    case u <> rest: T.Fact{T.KnownUser{}, u, 0n, 0n} <> T.Fact{T.Active{}, u, 0n, 0n} <> directory_facts(rest)

def expiry_fact(+l: Nat, +expiry: Maybe<&2, Nat>) -> Maybe<&2, T.Fact>:
  match expiry:
    case None{}: None{}
    case Some{d}: Some{T.Fact{T.LinkExpiry{}, l, d, 0n}}

# Rule 138: only a person is the creator of a folder; a token's owner is not.
def folder_creator(+f: Nat, +actor: T.Actor) -> Maybe<&2, T.Fact>:
  match actor:
    case T.Person{u}: Some{T.Fact{T.FolderCreator{}, f, u, 0n}}
    case other: None{}

def scope_entries(+ss: List<&2, Nat>, +a: Nat) -> List<&2, T.Fact>:
  match ss:
    case Nil{}: Nil{}
    case s <> rest: F.put(scope_entries(rest, a), T.Fact{T.AgentScope{}, a, s, 0n})

def scope_facts(+a: Nat, +scopes: Maybe<&2, List<&2, Nat>>) -> List<&2, T.Fact>:
  match scopes:
    case None{}: Nil{}
    case Some{ss}: T.Fact{T.AgentBounded{}, a, 0n, 0n} <> scope_entries(ss, a)

def creator_fact(+l: Nat, +owner: Maybe<&2, Nat>) -> Maybe<&2, T.Fact>:
  match owner:
    case None{}: None{}
    case Some{u}: Some{T.Fact{T.LinkCreator{}, l, u, 0n}}

def agent_ceiling(+xs: List<&2, T.Fact>, +a: Nat, +maximum: Nat, +scopes: Maybe<&2, List<&2, Nat>>) -> List<&2, T.Fact>:
  List.append(&2, T.Fact, scope_facts(a, scopes), F.set_field(F.drop_field(F.drop_field(xs, T.AgentScope{}, a), T.AgentBounded{}, a), T.AgentMaximum{}, a, maximum, 0n))

def creator_permission(+g: T.Subject) -> Maybe<&2, T.Fact>:
  match g:
    case T.User{u}: Some{T.Fact{T.CreatorUser{}, u, 0n, 0n}}
    case T.Group{g}: Some{T.Fact{T.CreatorGroup{}, g, 0n, 0n}}
    case other: None{}

def membership_fact(+g: Nat, +member: T.Subject) -> Maybe<&2, T.Fact>:
  match member:
    case T.User{u}: Some{T.Fact{T.MemberUser{}, g, u, 0n}}
    case T.Group{h}: Some{T.Fact{T.MemberGroup{}, g, h, 0n}}
    case other: None{}

def members(+entries: List<&2, T.Subject>, +xs: List<&2, T.Fact>, +g: Nat) -> List<&2, T.Fact>:
  match entries:
    case Nil{}: xs
    case h <> rest: members(rest, F.add_optional(xs, membership_fact(g, h)), g)

def agent_owner(+xs: List<&2, T.Fact>, +a: Nat, +owner: Maybe<&2, Nat>) -> List<&2, T.Fact>:
  match owner:
    case None{}: xs
    case Some{u}: F.set_field(xs, T.AgentOwner{}, a, u, 0n)

def change_command(+c: T.SpaceChange) -> T.Command:
  match c:
    case T.SpaceGrant{r, g, v}: T.Grant{r, g, v}
    case T.SpaceRevoke{r, g}: T.Revoke{r, g}

# Rule 110: batch changes apply in list order, as single grants and revokes do.
def change_grants(+changes: List<&2, T.SpaceChange>, +xs: List<&2, T.Fact>) -> List<&2, T.Fact>:
  match changes:
    case Nil{}: xs
    case T.SpaceGrant{r, g, v} <> rest: change_grants(rest, M.write_grant(xs, g, r, v))
    case T.SpaceRevoke{r, g} <> rest: change_grants(rest, M.write_grant(xs, g, r, 0n))

# Each case projects exactly its original accepted command.
def evolve(+xs: List<&2, T.Fact>, +actor: T.Actor, +cmd: T.Command) -> List<&2, T.Fact>:
  match cmd:
    case T.FirstSignIn{u, synced, invitation}: Admission.admit(xs, u, synced, invitation)
    case T.Grant{r, g, v}: M.write_grant(xs, g, r, v)
    case T.Revoke{r, g}: M.write_grant(xs, g, r, 0n)
    case T.Restrict{r}: Bool.pick(List<&2, T.Fact>, F.flag(xs, T.Restricted{}, r), xs, M.manager_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), actor_user(xs, actor), r, True{}))
    case T.Unrestrict{r}: Bool.pick(List<&2, T.Fact>, F.flag(xs, T.Restricted{}, r), M.unrestrict(xs, r), xs)
    case T.Publish{r}: F.put(xs, T.Fact{T.Published{}, r, 0n, 0n})
    case T.Unpublish{r}: F.remove(xs, T.Fact{T.Published{}, r, 0n, 0n})
    case T.CreateLink{r, e}: F.add_optional(F.add_optional(F.put(A.reserve(xs), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}), creator_fact(A.next_id(xs), actor_user(xs, actor))), expiry_fact(A.next_id(xs), e))
    case T.RevokeLink{l}: F.put(xs, T.Fact{T.LinkRevoked{}, l, 0n, 0n})
    case T.CreateSpace{}: M.manager_grant(F.put(A.reserve(xs), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), actor_user(xs, actor), A.next_id(xs), False{})
    case T.CreateFolder{p}: F.add_optional(F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), folder_creator(A.next_id(xs), actor))
    case T.CreatePage{p}: F.put(A.reserve(xs), T.Fact{T.Page{}, A.next_id(xs), p, 0n})
    case T.DeleteResource{r}: M.delete_subtree(xs, r)
    case T.MoveResource{r, d}: M.move(xs, r, d)
    case T.CreateGroup{g, sync}: F.put(xs, T.Fact{Bool.pick(T.Relation, sync, T.SyncedGroup{}, T.LocalGroup{}), g, 0n, 0n})
    case T.RenameGroup{g, name}: xs
    case T.DeleteGroup{g}: M.delete_group(xs, g)
    case T.SetMembers{g, entries}: members(entries, M.group_edges(xs, g), g)
    case T.AddMember{g, m}: F.add_optional(xs, membership_fact(g, m))
    case T.RemoveMember{g, m}: F.remove_optional(xs, membership_fact(g, m))
    case T.AppointManager{g, u}: F.put(xs, T.Fact{T.GroupManager{}, g, u, 0n})
    case T.RemoveManager{g, u}: F.remove(xs, T.Fact{T.GroupManager{}, g, u, 0n})
    case T.EnableUser{u}: Users.enable(xs, actor, u)
    case T.DisableUser{u}: Users.disable(xs, actor, u)
    case T.DeleteUser{u}: Users.delete(xs, u)
    case T.AddAdmin{u}: F.put(xs, T.Fact{T.Admin{}, u, 0n, 0n})
    case T.RemoveAdmin{u}: F.remove(xs, T.Fact{T.Admin{}, u, 0n, 0n})
    case T.GrantCreator{g}: F.add_optional(xs, creator_permission(g))
    case T.RevokeCreator{g}: F.remove_optional(xs, creator_permission(g))
    case T.CreateAgent{maximum, scopes}: agent_owner(agent_ceiling(xs, A.next_agent(xs), maximum, scopes), A.next_agent(xs), actor_user(xs, actor))
    case T.EditAgent{a, maximum, scopes}: agent_ceiling(xs, a, maximum, scopes)
    case T.RevokeAgent{a}: F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n})
    case T.ProvisionUser{u, active}: Users.provision(xs, u, active)
    case T.ConvertUser{u}: F.put(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n})
    case T.AdminBatch{changes}: change_grants(changes, xs)

def snapshot(+state: T.State) -> List<&2, T.Fact>:
  match state:
    case T.Genesis{a, users, seed}: T.Fact{T.Admin{}, a, 0n, 0n} <> T.Fact{T.KnownUser{}, a, 0n, 0n} <> T.Fact{T.Active{}, a, 0n, 0n} <> List.append(&2, T.Fact, directory_facts(users), seed)
    case T.Event{before, actor, cmd, +at}: evolve(snapshot(before), actor, cmd)
