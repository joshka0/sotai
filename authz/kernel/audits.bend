import Base
import ./types.bend as T
import ./facts.bend as F
import ./subjects.bend as S
import ./tree.bend as Tree
import ./views.bend as V
import ./replay.bend as R
import ./allocation.bend as A
import ./admission-audit.bend as AdmissionAudit

# Content audit routing uses the event prefix.
def role_change_actor(+xs: List<&2, T.Fact>, +actor: T.Actor) -> Bool:
  match actor:
    case T.Token{a}: True{}
    case other: V.admin_actor(xs, other)

# Rule 140: a person's access change on a folder or page enters the audit of its space.
def person_actor(+actor: T.Actor) -> Bool:
  match actor:
    case T.Person{u}: True{}
    case other: False{}

def content_change(+xs: List<&2, T.Fact>, +actor: T.Actor, +space: Nat, +r: Nat) -> Bool:
  person_actor(actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n)

def space_entry(+xs: List<&2, T.Fact>, +actor: T.Actor, +cmd: T.Command, +space: Nat) -> Bool:
  match cmd:
    case T.Grant{r, who, rank}: (role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)) || content_change(xs, actor, space, r)
    case T.Revoke{r, who}: (role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)) || content_change(xs, actor, space, r)
    case T.Restrict{r}: content_change(xs, actor, space, r)
    case T.Unrestrict{r}: content_change(xs, actor, space, r)
    case T.CreateSpace{}: V.admin_actor(xs, actor) && Nat.is_eq(A.next_id(xs), space)
    case T.DeleteResource{r}: (V.admin_actor(xs, actor) || Nat.is_eq(Tree.node_kind(xs, r), 2n)) && Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space)
    case other: False{}

def invitation_entries(+xs: List<&2, T.Fact>, +cmd: T.Command, +space: Nat, +prefix: List<&2, T.AuditEntry>) -> List<&2, T.AuditEntry>:
  match cmd:
    case T.FirstSignIn{u, synced, invite}: AdmissionAudit.history(xs, u, invite, space, prefix)
    case other: prefix

# R88: preserve the moved subtree's direct grants to designated admins.
def moved_admin_grants(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +item: Nat) -> List<&2, T.Fact>:
  match scan:
    case Nil{}: Nil{}
    case T.Fact{T.GrantUser{}, r, u, rank} <> rest:
      List.filter.put(T.Fact, T.Fact{T.GrantUser{}, r, u, rank}, moved_admin_grants(rest, xs, item), F.flag(xs, T.Admin{}, u) && Tree.beneath(xs, item, r))
    case other <> rest: moved_admin_grants(rest, xs, item)

def move_entries(+xs: List<&2, T.Fact>, +actor: T.Actor, +cmd: T.Command, +space: Nat, +prefix: List<&2, T.AuditEntry>) -> List<&2, T.AuditEntry>:
  match cmd:
    case T.MoveResource{r, d}:
      +source = Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)
      +destination = Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d)
      List.filter.put(T.AuditEntry, T.MovedAdminGrants{actor, r, moved_admin_grants(xs, xs, r)}, prefix, Bool.not(Nat.is_eq(source, destination)) && Nat.is_eq(space, destination))
    case other: prefix

# Rule 110: a batch writes one entry per change, routed as the single command; newest first.
def change_entries(+changes: List<&2, T.SpaceChange>, +xs: List<&2, T.Fact>, +actor: T.Actor, +space: Nat, +prefix: List<&2, T.AuditEntry>) -> List<&2, T.AuditEntry>:
  match changes:
    case Nil{}: prefix
    case +c <> rest: change_entries(rest, xs, actor, space, List.filter.put(T.AuditEntry, T.AuditEntry{actor, R.change_command(c)}, prefix, space_entry(xs, actor, R.change_command(c), space)))

def batch_entries(+xs: List<&2, T.Fact>, +actor: T.Actor, +cmd: T.Command, +space: Nat, +prefix: List<&2, T.AuditEntry>) -> List<&2, T.AuditEntry>:
  match cmd:
    case T.AdminBatch{changes}: change_entries(changes, xs, actor, space, prefix)
    case other: prefix

def space_events(+state: T.State, +space: Nat) -> List<&2, T.AuditEntry>:
  match state:
    case T.Genesis{a, users, seed}: Nil{}
    case T.Event{before, actor, cmd, +at}:
      List.filter.put(T.AuditEntry, T.AuditEntry{actor, cmd}, batch_entries(R.snapshot(before), actor, cmd, space, move_entries(R.snapshot(before), actor, cmd, space, invitation_entries(R.snapshot(before), cmd, space, space_events(before, space)))), space_entry(R.snapshot(before), actor, cmd, space))

def request_admin(+xs: List<&2, T.Fact>, +req: T.Request) -> Bool:
  match req:
    case T.Request{T.User{u}, now, link}: S.admin(xs, u)
    case other: False{}

def audit(+state: T.State, +req: T.Request, +space: Nat) -> List<&2, T.AuditEntry>:
  +xs = R.snapshot(state)
  Bool.pick(List<&2, T.AuditEntry>, V.check(state, req, T.Audit{}, space) || (Nat.is_eq(Tree.node_kind(xs, space), 2n) && F.flag(xs, T.Tombstone{}, space) && request_admin(xs, req)), space_events(state, space), Nil{})

# Both owner and admin revocations enter the per-agent audit.
def agent_events(+state: T.State, +agent: Nat) -> List<&2, T.AuditEntry>:
  match state:
    case T.Genesis{a, users, seed}: Nil{}
    case T.Event{before, actor, T.RevokeAgent{a}, +at}:
      List.filter.put(T.AuditEntry, T.AuditEntry{actor, T.RevokeAgent{a}}, agent_events(before, agent), Nat.is_eq(a, agent))
    case T.Event{before, actor, cmd, +at}: agent_events(before, agent)

def agent_reader(+xs: List<&2, T.Fact>, +req: T.Request, +agent: Nat) -> Bool:
  match req:
    case T.Request{T.User{u}, now, link}:
      S.active(xs, u) && (S.admin(xs, u) || (F.exists(F.field(xs, T.AgentOwner{}, agent)) && Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, agent)), u)))
    case other: False{}

def agent_audit(+state: T.State, +req: T.Request, +agent: Nat) -> List<&2, T.AuditEntry>:
  Bool.pick(List<&2, T.AuditEntry>, agent_reader(R.snapshot(state), req, agent), agent_events(state, agent), Nil{})
