import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/space-directory.bend as DIR
import ../laws/support.bend as S
import ./logic.bend as L

import ./dk-ma0.bend as M0

# A fact the directory keeps is a valid manager assignment.
def ma_of(rel: T.Relation, +r: Nat, +who: Nat, +rank: Nat, +xs: List<&2, T.Fact>, +space: Nat, ec: {Nat.is_eq(r, space) && Nat.is_eq(rank, T.manager()) && DIR.active_assignment(xs, T.Fact{rel, r, who, rank}) && (F.same_relation(rel, T.GrantUser{}) || F.same_relation(rel, T.GrantGroup{})) == True{} : Bool}, hm: {F.has(xs, T.Fact{rel, r, who, rank}) == True{} : Bool}) -> {S.manager_assignment(xs, space, T.Fact{rel, r, who, rank}) == True{} : Bool}:
  match rel:
    case T.KnownUser{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.KnownUser{}, T.GrantUser{}) || F.same_relation(T.KnownUser{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.KnownUser{}, r, who, rank}) == True{} : Bool}, ec)
    case T.Active{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.Active{}, T.GrantUser{}) || F.same_relation(T.Active{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.Active{}, r, who, rank}) == True{} : Bool}, ec)
    case T.Admin{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.Admin{}, T.GrantUser{}) || F.same_relation(T.Admin{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.Admin{}, r, who, rank}) == True{} : Bool}, ec)
    case T.CreatorUser{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.CreatorUser{}, T.GrantUser{}) || F.same_relation(T.CreatorUser{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.CreatorUser{}, r, who, rank}) == True{} : Bool}, ec)
    case T.CreatorGroup{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.CreatorGroup{}, T.GrantUser{}) || F.same_relation(T.CreatorGroup{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.CreatorGroup{}, r, who, rank}) == True{} : Bool}, ec)
    case T.LocalGroup{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.LocalGroup{}, T.GrantUser{}) || F.same_relation(T.LocalGroup{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.LocalGroup{}, r, who, rank}) == True{} : Bool}, ec)
    case T.SyncedGroup{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.SyncedGroup{}, T.GrantUser{}) || F.same_relation(T.SyncedGroup{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.SyncedGroup{}, r, who, rank}) == True{} : Bool}, ec)
    case T.MemberUser{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.MemberUser{}, T.GrantUser{}) || F.same_relation(T.MemberUser{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.MemberUser{}, r, who, rank}) == True{} : Bool}, ec)
    case T.MemberGroup{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.MemberGroup{}, T.GrantUser{}) || F.same_relation(T.MemberGroup{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.MemberGroup{}, r, who, rank}) == True{} : Bool}, ec)
    case T.GroupManager{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.GroupManager{}, T.GrantUser{}) || F.same_relation(T.GroupManager{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.GroupManager{}, r, who, rank}) == True{} : Bool}, ec)
    case T.Space{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.Space{}, T.GrantUser{}) || F.same_relation(T.Space{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.Space{}, r, who, rank}) == True{} : Bool}, ec)
    case T.Folder{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.Folder{}, T.GrantUser{}) || F.same_relation(T.Folder{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.Folder{}, r, who, rank}) == True{} : Bool}, ec)
    case T.Page{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.Page{}, T.GrantUser{}) || F.same_relation(T.Page{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.Page{}, r, who, rank}) == True{} : Bool}, ec)
    case T.Tombstone{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.Tombstone{}, T.GrantUser{}) || F.same_relation(T.Tombstone{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.Tombstone{}, r, who, rank}) == True{} : Bool}, ec)
    case T.GrantUser{}:
      M0.g4(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), Sub.active(xs, who), F.has(xs, T.Fact{T.GrantUser{}, r, who, rank}), ec, hm)
    case T.GrantGroup{}:
      M0.g4(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), Sub.group_exists(xs, who), F.has(xs, T.Fact{T.GrantGroup{}, r, who, rank}), ec, hm)
    case T.Restricted{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.Restricted{}, T.GrantUser{}) || F.same_relation(T.Restricted{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.Restricted{}, r, who, rank}) == True{} : Bool}, ec)
    case T.Published{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.Published{}, T.GrantUser{}) || F.same_relation(T.Published{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.Published{}, r, who, rank}) == True{} : Bool}, ec)
    case T.AgentOwner{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.AgentOwner{}, T.GrantUser{}) || F.same_relation(T.AgentOwner{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.AgentOwner{}, r, who, rank}) == True{} : Bool}, ec)
    case T.AgentMaximum{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.AgentMaximum{}, T.GrantUser{}) || F.same_relation(T.AgentMaximum{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.AgentMaximum{}, r, who, rank}) == True{} : Bool}, ec)
    case T.AgentScope{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.AgentScope{}, T.GrantUser{}) || F.same_relation(T.AgentScope{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.AgentScope{}, r, who, rank}) == True{} : Bool}, ec)
    case T.AgentBounded{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.AgentBounded{}, T.GrantUser{}) || F.same_relation(T.AgentBounded{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.AgentBounded{}, r, who, rank}) == True{} : Bool}, ec)
    case T.AgentRevoked{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.AgentRevoked{}, T.GrantUser{}) || F.same_relation(T.AgentRevoked{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.AgentRevoked{}, r, who, rank}) == True{} : Bool}, ec)
    case T.LinkTarget{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.LinkTarget{}, T.GrantUser{}) || F.same_relation(T.LinkTarget{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.LinkTarget{}, r, who, rank}) == True{} : Bool}, ec)
    case T.LinkCreator{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.LinkCreator{}, T.GrantUser{}) || F.same_relation(T.LinkCreator{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.LinkCreator{}, r, who, rank}) == True{} : Bool}, ec)
    case T.LinkExpiry{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.LinkExpiry{}, T.GrantUser{}) || F.same_relation(T.LinkExpiry{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.LinkExpiry{}, r, who, rank}) == True{} : Bool}, ec)
    case T.LinkRevoked{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.LinkRevoked{}, T.GrantUser{}) || F.same_relation(T.LinkRevoked{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.LinkRevoked{}, r, who, rank}) == True{} : Bool}, ec)
    case T.FolderCreator{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.FolderCreator{}, T.GrantUser{}) || F.same_relation(T.FolderCreator{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.FolderCreator{}, r, who, rank}) == True{} : Bool}, ec)
    case T.GrantAgent{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.GrantAgent{}, T.GrantUser{}) || F.same_relation(T.GrantAgent{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.GrantAgent{}, r, who, rank}) == True{} : Bool}, ec)
    case T.RestrictGrant{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.RestrictGrant{}, T.GrantUser{}) || F.same_relation(T.RestrictGrant{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.RestrictGrant{}, r, who, rank}) == True{} : Bool}, ec)
    case T.UsedId{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.UsedId{}, T.GrantUser{}) || F.same_relation(T.UsedId{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.UsedId{}, r, who, rank}) == True{} : Bool}, ec)
    case T.SyncedUser{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.SyncedUser{}, T.GrantUser{}) || F.same_relation(T.SyncedUser{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.SyncedUser{}, r, who, rank}) == True{} : Bool}, ec)
    case T.GroupDeleted{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.GroupDeleted{}, T.GrantUser{}) || F.same_relation(T.GroupDeleted{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.GroupDeleted{}, r, who, rank}) == True{} : Bool}, ec)
    case T.SyncDisabled{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.SyncDisabled{}, T.GrantUser{}) || F.same_relation(T.SyncDisabled{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.SyncDisabled{}, r, who, rank}) == True{} : Bool}, ec)
    case T.LocalDisabled{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.LocalDisabled{}, T.GrantUser{}) || F.same_relation(T.LocalDisabled{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.LocalDisabled{}, r, who, rank}) == True{} : Bool}, ec)
    case T.UserDeleted{}:
      M0.af(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.same_relation(T.UserDeleted{}, T.GrantUser{}) || F.same_relation(T.UserDeleted{}, T.GrantGroup{}), {S.manager_assignment(xs, space, T.Fact{T.UserDeleted{}, r, who, rank}) == True{} : Bool}, ec)
