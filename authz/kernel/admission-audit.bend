import Base
import ./types.bend as T
import ./facts.bend as F
import ./tree.bend as Tree
import ./admission.bend as Admission

# Fold left into newest-first audit order, including every dropped grant.
def entries(+xs: List<&2, T.Fact>, +inviter: Nat, +u: Nat, +grants: List<&2, T.InvitationGrant>, +space: Nat, +acc: List<&2, T.AuditEntry>) -> List<&2, T.AuditEntry>:
  match grants:
    case Nil{}: acc
    case T.InvitationGrant{r, rank} <> rest:
      +entry = Bool.pick(T.AuditEntry, Admission.can_give(xs, inviter, r, rank), T.AuditEntry{T.Person{inviter}, T.Grant{r, T.User{u}, rank}}, T.InvitationGrantDropped{inviter, u, r, rank})
      entries(xs, inviter, u, rest, space, List.filter.put(T.AuditEntry, entry, acc, Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space)))

def history(+xs: List<&2, T.Fact>, +u: Nat, +invite: Maybe<&2, T.Invitation>, +space: Nat, +prefix: List<&2, T.AuditEntry>) -> List<&2, T.AuditEntry>:
  match invite:
    case None{}: prefix
    case Some{T.Invitation{inviter, grants}}: entries(xs, inviter, u, grants, space, prefix)
