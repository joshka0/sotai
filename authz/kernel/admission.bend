import Base
import ./types.bend as T
import ./facts.bend as F
import ./subjects.bend as S
import ./tree.bend as Tree
import ./roles.bend as Roles
import ./mutations.bend as M

# Verified invitations name previously issued content ids. Tombstones retain
# their space so a stale invitation can still produce an observable drop.
def entries_valid(+xs: List<&2, T.Fact>, +entries: List<&2, T.InvitationGrant>) -> Bool:
  match entries:
    case Nil{}: True{}
    case T.InvitationGrant{r, rank} <> rest:
      Nat.is_ge(Tree.node_kind(xs, r), 2n) && Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()) && entries_valid(xs, rest)

def invitation_valid(+xs: List<&2, T.Fact>, +invite: Maybe<&2, T.Invitation>) -> Bool:
  match invite:
    case None{}: True{}
    case Some{T.Invitation{inviter, entries}}: Nat.is_gt(inviter, 0n) && entries_valid(xs, entries)

def decision(+xs: List<&2, T.Fact>, +cmd: T.Command) -> T.Decision:
  match cmd:
    case T.FirstSignIn{u, synced, invite}:
      Bool.pick(T.Decision, Nat.is_gt(u, 0n) && Bool.not(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u)) && invitation_valid(xs, invite), T.Permit{}, T.Reject{T.Invalid{}})
    case other: T.Reject{T.Forbidden{}}

# Check current authority from the prefix, before applying any invitation grant.
def can_give(+xs: List<&2, T.Fact>, +inviter: Nat, +r: Nat, +rank: Nat) -> Bool:
  S.active(xs, inviter) && Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 2n) && Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()) &&
    (Nat.is_eq(Roles.private_role(xs, inviter, r), T.manager()) || (S.admin(xs, inviter) && Nat.is_eq(Tree.node_kind(xs, r), 2n)))

def grants(+entries: List<&2, T.InvitationGrant>, +prefix: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +inviter: Nat, +user: Nat) -> List<&2, T.Fact>:
  match entries:
    case Nil{}: acc
    case T.InvitationGrant{r, rank} <> rest:
      grants(rest, prefix, Bool.pick(List<&2, T.Fact>, can_give(prefix, inviter, r, rank), M.write_grant(acc, T.User{user}, r, rank), acc), inviter, user)

def redeem(+xs: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +u: Nat, +invite: Maybe<&2, T.Invitation>) -> List<&2, T.Fact>:
  match invite:
    case None{}: acc
    case Some{T.Invitation{inviter, entries}}: grants(entries, xs, acc, inviter, u)

def admit(+xs: List<&2, T.Fact>, +u: Nat, +synced: Bool, +invite: Maybe<&2, T.Invitation>) -> List<&2, T.Fact>:
  redeem(xs, Bool.pick(List<&2, T.Fact>, synced, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite)
