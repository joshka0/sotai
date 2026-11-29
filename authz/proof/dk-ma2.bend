import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/space-directory.bend as DIR
import ../laws/support.bend as S
import ./logic.bend as L

import ./dk-ma0.bend as M0

# A valid manager assignment passes the directory filter.
def ma_to(rel: T.Relation, +r: Nat, +who: Nat, +rank: Nat, +xs: List<&2, T.Fact>, +space: Nat, e: {S.manager_assignment(xs, space, T.Fact{rel, r, who, rank}) == True{} : Bool}) -> {Nat.is_eq(r, space) && Nat.is_eq(rank, T.manager()) && DIR.active_assignment(xs, T.Fact{rel, r, who, rank}) && (F.same_relation(rel, T.GrantUser{}) || F.same_relation(rel, T.GrantGroup{})) == True{} : Bool}:
  match rel:
    case T.KnownUser{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.KnownUser{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.KnownUser{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.KnownUser{}, r, who, rank) == True{} : Bool}, e)
    case T.Active{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.Active{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.Active{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.Active{}, r, who, rank) == True{} : Bool}, e)
    case T.Admin{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.Admin{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.Admin{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.Admin{}, r, who, rank) == True{} : Bool}, e)
    case T.CreatorUser{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.CreatorUser{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.CreatorUser{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.CreatorUser{}, r, who, rank) == True{} : Bool}, e)
    case T.CreatorGroup{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.CreatorGroup{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.CreatorGroup{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.CreatorGroup{}, r, who, rank) == True{} : Bool}, e)
    case T.LocalGroup{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.LocalGroup{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.LocalGroup{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.LocalGroup{}, r, who, rank) == True{} : Bool}, e)
    case T.SyncedGroup{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.SyncedGroup{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.SyncedGroup{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.SyncedGroup{}, r, who, rank) == True{} : Bool}, e)
    case T.MemberUser{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.MemberUser{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.MemberUser{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.MemberUser{}, r, who, rank) == True{} : Bool}, e)
    case T.MemberGroup{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.MemberGroup{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.MemberGroup{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.MemberGroup{}, r, who, rank) == True{} : Bool}, e)
    case T.GroupManager{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.GroupManager{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.GroupManager{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.GroupManager{}, r, who, rank) == True{} : Bool}, e)
    case T.Space{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.Space{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.Space{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.Space{}, r, who, rank) == True{} : Bool}, e)
    case T.Folder{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.Folder{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.Folder{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.Folder{}, r, who, rank) == True{} : Bool}, e)
    case T.Page{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.Page{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.Page{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.Page{}, r, who, rank) == True{} : Bool}, e)
    case T.Tombstone{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.Tombstone{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.Tombstone{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.Tombstone{}, r, who, rank) == True{} : Bool}, e)
    case T.GrantUser{}:
      M0.g4r(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), Sub.active(xs, who), F.has(xs, T.Fact{T.GrantUser{}, r, who, rank}), e)
    case T.GrantGroup{}:
      M0.g4r(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), Sub.group_exists(xs, who), F.has(xs, T.Fact{T.GrantGroup{}, r, who, rank}), e)
    case T.Restricted{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.Restricted{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.Restricted{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.Restricted{}, r, who, rank) == True{} : Bool}, e)
    case T.Published{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.Published{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.Published{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.Published{}, r, who, rank) == True{} : Bool}, e)
    case T.AgentOwner{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.AgentOwner{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.AgentOwner{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.AgentOwner{}, r, who, rank) == True{} : Bool}, e)
    case T.AgentMaximum{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.AgentMaximum{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.AgentMaximum{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.AgentMaximum{}, r, who, rank) == True{} : Bool}, e)
    case T.AgentScope{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.AgentScope{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.AgentScope{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.AgentScope{}, r, who, rank) == True{} : Bool}, e)
    case T.AgentBounded{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.AgentBounded{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.AgentBounded{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.AgentBounded{}, r, who, rank) == True{} : Bool}, e)
    case T.AgentRevoked{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.AgentRevoked{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.AgentRevoked{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.AgentRevoked{}, r, who, rank) == True{} : Bool}, e)
    case T.LinkTarget{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.LinkTarget{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.LinkTarget{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.LinkTarget{}, r, who, rank) == True{} : Bool}, e)
    case T.LinkCreator{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.LinkCreator{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.LinkCreator{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.LinkCreator{}, r, who, rank) == True{} : Bool}, e)
    case T.LinkExpiry{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.LinkExpiry{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.LinkExpiry{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.LinkExpiry{}, r, who, rank) == True{} : Bool}, e)
    case T.LinkRevoked{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.LinkRevoked{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.LinkRevoked{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.LinkRevoked{}, r, who, rank) == True{} : Bool}, e)
    case T.FolderCreator{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.FolderCreator{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.FolderCreator{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.FolderCreator{}, r, who, rank) == True{} : Bool}, e)
    case T.GrantAgent{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.GrantAgent{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.GrantAgent{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.GrantAgent{}, r, who, rank) == True{} : Bool}, e)
    case T.RestrictGrant{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.RestrictGrant{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.RestrictGrant{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.RestrictGrant{}, r, who, rank) == True{} : Bool}, e)
    case T.UsedId{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.UsedId{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.UsedId{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.UsedId{}, r, who, rank) == True{} : Bool}, e)
    case T.SyncedUser{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.SyncedUser{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.SyncedUser{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.SyncedUser{}, r, who, rank) == True{} : Bool}, e)
    case T.GroupDeleted{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.GroupDeleted{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.GroupDeleted{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.GroupDeleted{}, r, who, rank) == True{} : Bool}, e)
    case T.SyncDisabled{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.SyncDisabled{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.SyncDisabled{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.SyncDisabled{}, r, who, rank) == True{} : Bool}, e)
    case T.LocalDisabled{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.LocalDisabled{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.LocalDisabled{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.LocalDisabled{}, r, who, rank) == True{} : Bool}, e)
    case T.UserDeleted{}:
      M0.af2(Nat.is_eq(r, space), Nat.is_eq(rank, T.manager()), F.has(xs, T.Fact{T.UserDeleted{}, r, who, rank}), Bool.pick(Bool, F.same_relation(T.UserDeleted{}, T.GrantUser{}), Sub.active(xs, who), Sub.group_exists(xs, who)), {M0.mc(xs, space, T.UserDeleted{}, r, who, rank) == True{} : Bool}, e)
