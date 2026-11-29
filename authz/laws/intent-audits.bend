import Base
import ../kernel/types.bend as T
import ../kernel/tree.bend as Tree
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Subjects
import ../kernel/replay.bend as R
import ../kernel/allocation.bend as A
import ./intent-admission.bend as Admission

# This intent projection never calls the kernel's audit routing or collectors.
def actor_admin(+xs: List<&2, T.Fact>, +actor: T.Actor) -> Bool:
  match actor:
    case T.Person{u}: Subjects.admin(xs, u)
    case other: False{}

def role_change_actor(+xs: List<&2, T.Fact>, +actor: T.Actor) -> Bool:
  match actor:
    case T.Token{a}: True{}
    case other: actor_admin(xs, other)

# R140: any person, at a folder or page of the space.
def actor_person(+actor: T.Actor) -> Bool:
  match actor:
    case T.Person{u}: True{}
    case other: False{}

def content_target(+xs: List<&2, T.Fact>, +space: Nat, +r: Nat) -> Bool:
  Nat.is_ge(Tree.node_kind(xs, r), 3n) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)

def required_entry(+xs: List<&2, T.Fact>, +actor: T.Actor, +cmd: T.Command, +space: Nat) -> Bool:
  match cmd:
    case T.Grant{r, who, rank}: (actor_person(actor) && content_target(xs, space, r)) || (role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r))
    case T.Revoke{r, who}: (actor_person(actor) && content_target(xs, space, r)) || (role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r))
    case T.Restrict{r}: actor_person(actor) && content_target(xs, space, r)
    case T.Unrestrict{r}: actor_person(actor) && content_target(xs, space, r)
    case T.CreateSpace{}: actor_admin(xs, actor) && Nat.is_eq(A.next_id(xs), space)
    case T.DeleteResource{r}: Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r) && (actor_admin(xs, actor) || Nat.is_eq(r, space))
    case other: False{}

def expected_invitation(+xs: List<&2, T.Fact>, +cmd: T.Command, +space: Nat, +prefix: List<&2, T.AuditEntry>) -> List<&2, T.AuditEntry>:
  match cmd:
    case T.FirstSignIn{u, synced, invite}: Admission.audit_history(xs, invite, u, space, prefix)
    case other: prefix

def subtree_admin_grants(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +root: Nat) -> List<&2, T.Fact>:
  match scan:
    case Nil{}: Nil{}
    case T.Fact{T.GrantUser{}, r, u, rank} <> rest:
      +tail = subtree_admin_grants(rest, xs, root)
      Bool.pick(List<&2, T.Fact>, Tree.beneath(xs, root, r) && F.flag(xs, T.Admin{}, u), T.Fact{T.GrantUser{}, r, u, rank} <> tail, tail)
    case other <> rest: subtree_admin_grants(rest, xs, root)

def expected_move(+xs: List<&2, T.Fact>, +actor: T.Actor, +cmd: T.Command, +space: Nat, +prefix: List<&2, T.AuditEntry>) -> List<&2, T.AuditEntry>:
  match cmd:
    case T.MoveResource{r, d}:
      +fuel = Nat.add(1n, List.length(&2, T.Fact, xs))
      Bool.pick(List<&2, T.AuditEntry>, Nat.is_eq(Tree.space_of(fuel, xs, d), space) && Bool.not(Nat.is_eq(Tree.space_of(fuel, xs, r), space)), T.MovedAdminGrants{actor, r, subtree_admin_grants(xs, xs, r)} <> prefix, prefix)
    case other: prefix

# R108/110: each batch change is audited as its own grant or revoke, later changes first.
def batch_history(+changes: List<&2, T.SpaceChange>, +xs: List<&2, T.Fact>, +actor: T.Actor, +space: Nat, +prefix: List<&2, T.AuditEntry>) -> List<&2, T.AuditEntry>:
  match changes:
    case Nil{}: prefix
    case T.SpaceGrant{r, who, rank} <> rest:
      batch_history(rest, xs, actor, space, Bool.pick(List<&2, T.AuditEntry>, required_entry(xs, actor, T.Grant{r, who, rank}, space), T.AuditEntry{actor, T.Grant{r, who, rank}} <> prefix, prefix))
    case T.SpaceRevoke{r, who} <> rest:
      batch_history(rest, xs, actor, space, Bool.pick(List<&2, T.AuditEntry>, required_entry(xs, actor, T.Revoke{r, who}, space), T.AuditEntry{actor, T.Revoke{r, who}} <> prefix, prefix))

def expected_batch(+xs: List<&2, T.Fact>, +actor: T.Actor, +cmd: T.Command, +space: Nat, +prefix: List<&2, T.AuditEntry>) -> List<&2, T.AuditEntry>:
  match cmd:
    case T.AdminBatch{changes}: batch_history(changes, xs, actor, space, prefix)
    case other: prefix

# Empty genesis, exact payload, and exclusion of every unrelated event.
# Both histories use newest-first order, as the public audit view does.
def space_history(+s: T.State, +space: Nat) -> List<&2, T.AuditEntry>:
  match s:
    case T.Genesis{admin, users, seed}: Nil{}
    case T.Event{before, actor, cmd, at}:
      +prefix = expected_batch(R.snapshot(before), actor, cmd, space, expected_move(R.snapshot(before), actor, cmd, space, expected_invitation(R.snapshot(before), cmd, space, space_history(before, space))))
      Bool.pick(List<&2, T.AuditEntry>, required_entry(R.snapshot(before), actor, cmd, space), T.AuditEntry{actor, cmd} <> prefix, prefix)

def agent_history(+s: T.State, +agent: Nat) -> List<&2, T.AuditEntry>:
  match s:
    case T.Genesis{admin, users, seed}: Nil{}
    case T.Event{before, actor, T.RevokeAgent{a}, at}:
      +prefix = agent_history(before, agent)
      Bool.pick(List<&2, T.AuditEntry>, Nat.is_eq(a, agent), T.AuditEntry{actor, T.RevokeAgent{a}} <> prefix, prefix)
    case T.Event{before, actor, cmd, at}: agent_history(before, agent)
