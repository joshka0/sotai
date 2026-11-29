import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Subjects
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ./support.bend as S

# These predicates do not call Admission or its grant/audit projections.
def grant_allowed(+xs: List<&2, T.Fact>, +inviter: Nat, +r: Nat, +rank: Nat) -> Bool:
  Subjects.active(xs, inviter) && Nat.is_ge(rank, 1n) && Nat.is_le(rank, 4n) && Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 2n) &&
    (V.can(xs, S.request(inviter), T.Manage{}, r) || (Subjects.admin(xs, inviter) && Nat.is_eq(Tree.node_kind(xs, r), 2n)))

def valid_entries(+xs: List<&2, T.Fact>, +entries: List<&2, T.InvitationGrant>) -> Bool:
  match entries:
    case Nil{}: True{}
    case T.InvitationGrant{r, rank} <> rest:
      Nat.is_ge(Tree.node_kind(xs, r), 2n) && Nat.is_ge(rank, 1n) && Nat.is_le(rank, 4n) && valid_entries(xs, rest)

def valid_invite(+xs: List<&2, T.Fact>, +invite: Maybe<&2, T.Invitation>) -> Bool:
  match invite:
    case None{}: True{}
    case Some{T.Invitation{inviter, entries}}: Nat.is_gt(inviter, 0n) && valid_entries(xs, entries)

# For one target, select the last currently authorized role in payload order.
def last_role(+entries: List<&2, T.InvitationGrant>, +xs: List<&2, T.Fact>, +inviter: Nat, +target: Nat, +acc: Nat) -> Nat:
  match entries:
    case Nil{}: acc
    case T.InvitationGrant{r, rank} <> rest:
      last_role(rest, xs, inviter, target, Bool.pick(Nat, Nat.is_eq(r, target) && grant_allowed(xs, inviter, r, rank), rank, acc))

def expected_role(+xs: List<&2, T.Fact>, +invite: Maybe<&2, T.Invitation>, +r: Nat) -> Nat:
  match invite:
    case None{}: 0n
    case Some{T.Invitation{inviter, entries}}: last_role(entries, xs, inviter, r, 0n)

# Reconstruct every applied or dropped entry from current intent authority.
def audit_entries(+entries: List<&2, T.InvitationGrant>, +xs: List<&2, T.Fact>, +inviter: Nat, +u: Nat, +space: Nat, +acc: List<&2, T.AuditEntry>) -> List<&2, T.AuditEntry>:
  match entries:
    case Nil{}: acc
    case T.InvitationGrant{r, rank} <> rest:
      +entry = Bool.pick(T.AuditEntry, grant_allowed(xs, inviter, r, rank), T.AuditEntry{T.Person{inviter}, T.Grant{r, T.User{u}, rank}}, T.InvitationGrantDropped{inviter, u, r, rank})
      audit_entries(rest, xs, inviter, u, space, Bool.pick(List<&2, T.AuditEntry>, Tree.beneath(xs, space, r) && Nat.is_eq(Tree.node_kind(xs, space), 2n), entry <> acc, acc))

def audit_history(+xs: List<&2, T.Fact>, +invite: Maybe<&2, T.Invitation>, +u: Nat, +space: Nat, +prefix: List<&2, T.AuditEntry>) -> List<&2, T.AuditEntry>:
  match invite:
    case None{}: prefix
    case Some{T.Invitation{inviter, entries}}: audit_entries(entries, xs, inviter, u, space, prefix)

# These are the only relation keys FirstSignIn may change.
def admission_fact(+fact: T.Fact, +u: Nat) -> Bool:
  match fact:
    case T.Fact{rel, object, subject, value}:
      (Nat.is_eq(object, u) && (F.same_relation(rel, T.KnownUser{}) || F.same_relation(rel, T.Active{}) || F.same_relation(rel, T.SyncedUser{}))) || (F.same_relation(rel, T.GrantUser{}) && Nat.is_eq(subject, u))
