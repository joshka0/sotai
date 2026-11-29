import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as Replay
import ../kernel/mutations.bend as M
import ../laws/transition-effects.bend as Effects
import ./logic.bend as L
import ./has.bend as H

def andt(b: Bool) -> {b && True{} == b : Bool}:
  match b:
    case True{}:
      {==}
    case False{}:
      {==}

def moved(+xs: List<&2, T.Fact>, +root: Nat, +d: Nat, +R: T.Relation, +f: T.Fact, k: {H.keep_df(R, root, f) == True{} : Bool}, fe: {F.fact_eq(T.Fact{R, root, d, 0n}, f) == False{} : Bool}) -> {F.has(T.Fact{R, root, d, 0n} <> F.drop_field(xs, R, root), f) == F.has(xs, f) : Bool}:
  %Equal.sym(Bool, F.has(F.drop_field(xs, R, root), f), F.has(xs, f) && H.keep_df(R, root, f), H.has_drop_field(xs, R, root, f)) : {F.fact_eq(T.Fact{R, root, d, 0n}, f) || _ == F.has(xs, f) : Bool}
  %Equal.sym(Bool, H.keep_df(R, root, f), True{}, k) : {F.fact_eq(T.Fact{R, root, d, 0n}, f) || (F.has(xs, f) && _) == F.has(xs, f) : Bool}
  %Equal.sym(Bool, F.fact_eq(T.Fact{R, root, d, 0n}, f), False{}, fe) : {_ || (F.has(xs, f) && True{}) == F.has(xs, f) : Bool}
  andt(F.has(xs, f))

def not_policy(-xs: List<&2, T.Fact>, -root: Nat, -d: Nat, -c: Bool, -rel: T.Relation, -r: Nat, -who: Nat, -value: Nat, e: {False{} == True{} : Bool}) -> {F.has(T.Fact{Bool.pick(T.Relation, c, T.Folder{}, T.Page{}), root, d, 0n} <> F.drop_field(xs, Bool.pick(T.Relation, c, T.Folder{}, T.Page{}), root), T.Fact{rel, r, who, value}) == F.has(xs, T.Fact{rel, r, who, value}) : Bool}:
  L.absurd_ft({F.has(T.Fact{Bool.pick(T.Relation, c, T.Folder{}, T.Page{}), root, d, 0n} <> F.drop_field(xs, Bool.pick(T.Relation, c, T.Folder{}, T.Page{}), root), T.Fact{rel, r, who, value}) == F.has(xs, T.Fact{rel, r, who, value}) : Bool}, e)

def mp(+xs: List<&2, T.Fact>, +root: Nat, +d: Nat, rel: T.Relation, c: Bool, +r: Nat, +who: Nat, +value: Nat, pol: {M.resource_policy(rel) == True{} : Bool}) -> {F.has(T.Fact{Bool.pick(T.Relation, c, T.Folder{}, T.Page{}), root, d, 0n} <> F.drop_field(xs, Bool.pick(T.Relation, c, T.Folder{}, T.Page{}), root), T.Fact{rel, r, who, value}) == F.has(xs, T.Fact{rel, r, who, value}) : Bool}:
  match rel:
    case T.KnownUser{}:
      not_policy(xs, root, d, c, T.KnownUser{}, r, who, value, pol)
    case T.Active{}:
      not_policy(xs, root, d, c, T.Active{}, r, who, value, pol)
    case T.Admin{}:
      not_policy(xs, root, d, c, T.Admin{}, r, who, value, pol)
    case T.CreatorUser{}:
      not_policy(xs, root, d, c, T.CreatorUser{}, r, who, value, pol)
    case T.CreatorGroup{}:
      not_policy(xs, root, d, c, T.CreatorGroup{}, r, who, value, pol)
    case T.LocalGroup{}:
      not_policy(xs, root, d, c, T.LocalGroup{}, r, who, value, pol)
    case T.SyncedGroup{}:
      not_policy(xs, root, d, c, T.SyncedGroup{}, r, who, value, pol)
    case T.MemberUser{}:
      not_policy(xs, root, d, c, T.MemberUser{}, r, who, value, pol)
    case T.MemberGroup{}:
      not_policy(xs, root, d, c, T.MemberGroup{}, r, who, value, pol)
    case T.GroupManager{}:
      not_policy(xs, root, d, c, T.GroupManager{}, r, who, value, pol)
    case T.Space{}:
      not_policy(xs, root, d, c, T.Space{}, r, who, value, pol)
    case T.Folder{}:
      not_policy(xs, root, d, c, T.Folder{}, r, who, value, pol)
    case T.Page{}:
      not_policy(xs, root, d, c, T.Page{}, r, who, value, pol)
    case T.Tombstone{}:
      not_policy(xs, root, d, c, T.Tombstone{}, r, who, value, pol)
    case T.GrantUser{}:
      match c:
        case True{}:
          moved(xs, root, d, T.Folder{}, T.Fact{T.GrantUser{}, r, who, value}, {==}, {==})
        case False{}:
          moved(xs, root, d, T.Page{}, T.Fact{T.GrantUser{}, r, who, value}, {==}, {==})
    case T.GrantGroup{}:
      match c:
        case True{}:
          moved(xs, root, d, T.Folder{}, T.Fact{T.GrantGroup{}, r, who, value}, {==}, {==})
        case False{}:
          moved(xs, root, d, T.Page{}, T.Fact{T.GrantGroup{}, r, who, value}, {==}, {==})
    case T.Restricted{}:
      match c:
        case True{}:
          moved(xs, root, d, T.Folder{}, T.Fact{T.Restricted{}, r, who, value}, {==}, {==})
        case False{}:
          moved(xs, root, d, T.Page{}, T.Fact{T.Restricted{}, r, who, value}, {==}, {==})
    case T.Published{}:
      match c:
        case True{}:
          moved(xs, root, d, T.Folder{}, T.Fact{T.Published{}, r, who, value}, {==}, {==})
        case False{}:
          moved(xs, root, d, T.Page{}, T.Fact{T.Published{}, r, who, value}, {==}, {==})
    case T.AgentOwner{}:
      not_policy(xs, root, d, c, T.AgentOwner{}, r, who, value, pol)
    case T.AgentMaximum{}:
      not_policy(xs, root, d, c, T.AgentMaximum{}, r, who, value, pol)
    case T.AgentScope{}:
      not_policy(xs, root, d, c, T.AgentScope{}, r, who, value, pol)
    case T.AgentBounded{}:
      not_policy(xs, root, d, c, T.AgentBounded{}, r, who, value, pol)
    case T.AgentRevoked{}:
      not_policy(xs, root, d, c, T.AgentRevoked{}, r, who, value, pol)
    case T.LinkTarget{}:
      not_policy(xs, root, d, c, T.LinkTarget{}, r, who, value, pol)
    case T.LinkCreator{}:
      not_policy(xs, root, d, c, T.LinkCreator{}, r, who, value, pol)
    case T.LinkExpiry{}:
      not_policy(xs, root, d, c, T.LinkExpiry{}, r, who, value, pol)
    case T.LinkRevoked{}:
      not_policy(xs, root, d, c, T.LinkRevoked{}, r, who, value, pol)
    case T.FolderCreator{}:
      match c:
        case True{}:
          moved(xs, root, d, T.Folder{}, T.Fact{T.FolderCreator{}, r, who, value}, {==}, {==})
        case False{}:
          moved(xs, root, d, T.Page{}, T.Fact{T.FolderCreator{}, r, who, value}, {==}, {==})
    case T.GrantAgent{}:
      match c:
        case True{}:
          moved(xs, root, d, T.Folder{}, T.Fact{T.GrantAgent{}, r, who, value}, {==}, {==})
        case False{}:
          moved(xs, root, d, T.Page{}, T.Fact{T.GrantAgent{}, r, who, value}, {==}, {==})
    case T.RestrictGrant{}:
      match c:
        case True{}:
          moved(xs, root, d, T.Folder{}, T.Fact{T.RestrictGrant{}, r, who, value}, {==}, {==})
        case False{}:
          moved(xs, root, d, T.Page{}, T.Fact{T.RestrictGrant{}, r, who, value}, {==}, {==})
    case T.UsedId{}:
      not_policy(xs, root, d, c, T.UsedId{}, r, who, value, pol)
    case T.SyncedUser{}:
      not_policy(xs, root, d, c, T.SyncedUser{}, r, who, value, pol)
    case T.GroupDeleted{}:
      not_policy(xs, root, d, c, T.GroupDeleted{}, r, who, value, pol)
    case T.SyncDisabled{}:
      not_policy(xs, root, d, c, T.SyncDisabled{}, r, who, value, pol)
    case T.LocalDisabled{}:
      not_policy(xs, root, d, c, T.LocalDisabled{}, r, who, value, pol)
    case T.UserDeleted{}:
      not_policy(xs, root, d, c, T.UserDeleted{}, r, who, value, pol)

def Effects.move_preserves_explicit_policy(s, valid, at, actor, root, destination, rel, r, who, value, below, policy, accepted):
  mp(Replay.snapshot(s), root, destination, rel, Nat.is_eq(Tree.node_kind(Replay.snapshot(s), root), 3n), r, who, value, policy)
