import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/group-views.bend as Groups
import ../kernel/admin-membership-audit.bend as AMA
import ../laws/intent-admin-membership.bend as IAM
import ./logic.bend as L
import ./am-vz.bend as VZ
import ./am-belong.bend as AB

def fa_step(r: T.Relation, +u: Nat, -z: Nat, -v: Nat, -rest: List<&2, T.Fact>, ih: {AMA.flag_ids(rest, T.Admin{}) == IAM.admin_names(rest) : List<&2, Nat>}) -> {List.filter.put(Nat, u, AMA.flag_ids(rest, T.Admin{}), F.same_relation(r, T.Admin{})) == IAM.admin_names(T.Fact{r, u, z, v} <> rest) : List<&2, Nat>}:
  match r:
    case T.KnownUser{}:
      ih
    case T.Active{}:
      ih
    case T.Admin{}:
      %ih : {u <> AMA.flag_ids(rest, T.Admin{}) == u <> _ : List<&2, Nat>}
      {==}
    case T.CreatorUser{}:
      ih
    case T.CreatorGroup{}:
      ih
    case T.LocalGroup{}:
      ih
    case T.SyncedGroup{}:
      ih
    case T.MemberUser{}:
      ih
    case T.MemberGroup{}:
      ih
    case T.GroupManager{}:
      ih
    case T.Space{}:
      ih
    case T.Folder{}:
      ih
    case T.Page{}:
      ih
    case T.Tombstone{}:
      ih
    case T.GrantUser{}:
      ih
    case T.GrantGroup{}:
      ih
    case T.Restricted{}:
      ih
    case T.Published{}:
      ih
    case T.AgentOwner{}:
      ih
    case T.AgentMaximum{}:
      ih
    case T.AgentScope{}:
      ih
    case T.AgentBounded{}:
      ih
    case T.AgentRevoked{}:
      ih
    case T.LinkTarget{}:
      ih
    case T.LinkCreator{}:
      ih
    case T.LinkExpiry{}:
      ih
    case T.LinkRevoked{}:
      ih
    case T.FolderCreator{}:
      ih
    case T.GrantAgent{}:
      ih
    case T.RestrictGrant{}:
      ih
    case T.UsedId{}:
      ih
    case T.SyncedUser{}:
      ih
    case T.GroupDeleted{}:
      ih
    case T.SyncDisabled{}:
      ih
    case T.LocalDisabled{}:
      ih
    case T.UserDeleted{}:
      ih

# Kernel admin ids are the intended admin names.
def fa(xs: List<&2, T.Fact>) -> {AMA.flag_ids(xs, T.Admin{}) == IAM.admin_names(xs) : List<&2, Nat>}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +u, +z, +v} <> +rest:
      fa_step(r, u, z, v, rest, fa(rest))

# Kernel group candidates are the intended group names.
def gc(xs: List<&2, T.Fact>) -> {Groups.candidates(xs) == IAM.group_names(xs) : List<&2, Nat>}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +g, +u, +v} <> +rest:
      %gc(rest) : {List.filter.put(Nat, g, Groups.candidates(rest), F.same_relation(r, T.LocalGroup{}) || F.same_relation(r, T.SyncedGroup{})) == List.filter.put(Nat, g, _, F.same_relation(r, T.LocalGroup{}) || F.same_relation(r, T.SyncedGroup{})) : List<&2, Nat>}
      {==}

def fpk(c: Bool, -A: Data, -x: A, -B: List<&2, A>) -> {List.filter.put(A, x, B, c) == Bool.pick(List<&2, A>, c, x <> B, B) : List<&2, A>}:
  match c:
    case True{}:
      {==}
    case False{}:
      {==}

def sc(a: Bool, b: Bool, c: Bool, d: Bool) -> {Bool.not(AMA.same(a, b) && AMA.same(c, d)) == IAM.changed(a, b) || IAM.changed(c, d) : Bool}:
  match a b c d:
    case True{} True{} True{} True{}:
      {==}
    case True{} True{} True{} False{}:
      {==}
    case True{} True{} False{} True{}:
      {==}
    case True{} True{} False{} False{}:
      {==}
    case True{} False{} True{} True{}:
      {==}
    case True{} False{} True{} False{}:
      {==}
    case True{} False{} False{} True{}:
      {==}
    case True{} False{} False{} False{}:
      {==}
    case False{} True{} True{} True{}:
      {==}
    case False{} True{} True{} False{}:
      {==}
    case False{} True{} False{} True{}:
      {==}
    case False{} True{} False{} False{}:
      {==}
    case False{} False{} True{} True{}:
      {==}
    case False{} False{} True{} False{}:
      {==}
    case False{} False{} False{} True{}:
      {==}
    case False{} False{} False{} False{}:
      {==}
def ac(a: Bool, b: Bool) -> {Bool.not(a) && b == b && Bool.not(a) : Bool}:
  match a b:
    case True{} True{}:
      {==}
    case True{} False{}:
      {==}
    case False{} True{}:
      {==}
    case False{} False{}:
      {==}

# Promotion snapshots agree.
def snap(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +u: Nat, +e: {VZ.allv(xs) == True{} : Bool}) -> {AMA.snapshot_groups(ids, xs, u) == IAM.snapshots(ids, xs, u) : List<&2, T.AdminGroupState>}:
  match ids:
    case Nil{}:
      {==}
    case +g <> +rest:
      %Equal.sym(Bool, AMA.belongs(xs, g, u), IAM.belongs(xs, g, u), AB.bel_eq(xs, g, u, e)) : {List.filter.put(T.AdminGroupState, T.AdminGroupState{g, _, AMA.manager(xs, g, u)}, AMA.snapshot_groups(rest, xs, u), _ || AMA.manager(xs, g, u)) == IAM.snapshots(g <> rest, xs, u) : List<&2, T.AdminGroupState>}
      %Equal.sym(List<&2, T.AdminGroupState>, AMA.snapshot_groups(rest, xs, u), IAM.snapshots(rest, xs, u), snap(rest, xs, u, e)) : {List.filter.put(T.AdminGroupState, T.AdminGroupState{g, IAM.belongs(xs, g, u), AMA.manager(xs, g, u)}, _, IAM.belongs(xs, g, u) || AMA.manager(xs, g, u)) == IAM.snapshots(g <> rest, xs, u) : List<&2, T.AdminGroupState>}
      fpk(IAM.belongs(xs, g, u) || AMA.manager(xs, g, u), T.AdminGroupState, T.AdminGroupState{g, IAM.belongs(xs, g, u), AMA.manager(xs, g, u)}, IAM.snapshots(rest, xs, u))


# Group change entries agree.
def gch(ids: List<&2, Nat>, +old: List<&2, T.Fact>, +next: List<&2, T.Fact>, +u: Nat, +actor: T.Actor, +eo: {VZ.allv(old) == True{} : Bool}, +en: {VZ.allv(next) == True{} : Bool}) -> {AMA.group_changes(ids, old, next, u, actor) == IAM.pairs(ids, old, next, u, actor) : List<&2, T.AdminMembershipEntry>}:
  match ids:
    case Nil{}:
      {==}
    case +g <> +rest:
      %Equal.sym(Bool, AMA.belongs(old, g, u), IAM.belongs(old, g, u), AB.bel_eq(old, g, u, eo)) : {List.filter.put(T.AdminMembershipEntry, T.AdminGroupChanged{u, g, _, AMA.belongs(next, g, u), AMA.manager(old, g, u), AMA.manager(next, g, u), actor}, AMA.group_changes(rest, old, next, u, actor), Bool.not(AMA.same(_, AMA.belongs(next, g, u)) && AMA.same(AMA.manager(old, g, u), AMA.manager(next, g, u)))) == IAM.pairs(g <> rest, old, next, u, actor) : List<&2, T.AdminMembershipEntry>}
      %Equal.sym(Bool, AMA.belongs(next, g, u), IAM.belongs(next, g, u), AB.bel_eq(next, g, u, en)) : {List.filter.put(T.AdminMembershipEntry, T.AdminGroupChanged{u, g, IAM.belongs(old, g, u), _, AMA.manager(old, g, u), AMA.manager(next, g, u), actor}, AMA.group_changes(rest, old, next, u, actor), Bool.not(AMA.same(IAM.belongs(old, g, u), _) && AMA.same(AMA.manager(old, g, u), AMA.manager(next, g, u)))) == IAM.pairs(g <> rest, old, next, u, actor) : List<&2, T.AdminMembershipEntry>}
      %Equal.sym(List<&2, T.AdminMembershipEntry>, AMA.group_changes(rest, old, next, u, actor), IAM.pairs(rest, old, next, u, actor), gch(rest, old, next, u, actor, eo, en)) : {List.filter.put(T.AdminMembershipEntry, T.AdminGroupChanged{u, g, IAM.belongs(old, g, u), IAM.belongs(next, g, u), AMA.manager(old, g, u), AMA.manager(next, g, u), actor}, _, Bool.not(AMA.same(IAM.belongs(old, g, u), IAM.belongs(next, g, u)) && AMA.same(AMA.manager(old, g, u), AMA.manager(next, g, u)))) == IAM.pairs(g <> rest, old, next, u, actor) : List<&2, T.AdminMembershipEntry>}
      %Equal.sym(Bool, Bool.not(AMA.same(IAM.belongs(old, g, u), IAM.belongs(next, g, u)) && AMA.same(AMA.manager(old, g, u), AMA.manager(next, g, u))), IAM.changed(IAM.belongs(old, g, u), IAM.belongs(next, g, u)) || IAM.changed(AMA.manager(old, g, u), AMA.manager(next, g, u)), sc(IAM.belongs(old, g, u), IAM.belongs(next, g, u), AMA.manager(old, g, u), AMA.manager(next, g, u))) : {List.filter.put(T.AdminMembershipEntry, T.AdminGroupChanged{u, g, IAM.belongs(old, g, u), IAM.belongs(next, g, u), AMA.manager(old, g, u), AMA.manager(next, g, u), actor}, IAM.pairs(rest, old, next, u, actor), _) == IAM.pairs(g <> rest, old, next, u, actor) : List<&2, T.AdminMembershipEntry>}
      fpk(IAM.changed(IAM.belongs(old, g, u), IAM.belongs(next, g, u)) || IAM.changed(AMA.manager(old, g, u), AMA.manager(next, g, u)), T.AdminMembershipEntry, T.AdminGroupChanged{u, g, IAM.belongs(old, g, u), IAM.belongs(next, g, u), AMA.manager(old, g, u), AMA.manager(next, g, u), actor}, IAM.pairs(rest, old, next, u, actor))


# Admin entries agree.
def aent(admins: List<&2, Nat>, +ids: List<&2, Nat>, +old: List<&2, T.Fact>, +next: List<&2, T.Fact>, +actor: T.Actor, +eo: {VZ.allv(old) == True{} : Bool}, +en: {VZ.allv(next) == True{} : Bool}) -> {AMA.admin_entries(admins, ids, old, next, actor) == IAM.users(admins, ids, old, next, actor) : List<&2, T.AdminMembershipEntry>}:
  match admins:
    case Nil{}:
      {==}
    case +u <> +rest:
      %Equal.sym(List<&2, T.AdminGroupState>, AMA.snapshot_groups(ids, next, u), IAM.snapshots(ids, next, u), snap(ids, next, u, en)) : {List.filter.put(T.AdminMembershipEntry, T.AdminPromoted{u, _, actor}, List.append(&2, T.AdminMembershipEntry, AMA.group_changes(ids, old, next, u, actor), AMA.admin_entries(rest, ids, old, next, actor)), Bool.not(F.flag(old, T.Admin{}, u)) && F.flag(next, T.Admin{}, u)) == IAM.users(u <> rest, ids, old, next, actor) : List<&2, T.AdminMembershipEntry>}
      %Equal.sym(List<&2, T.AdminMembershipEntry>, AMA.group_changes(ids, old, next, u, actor), IAM.pairs(ids, old, next, u, actor), gch(ids, old, next, u, actor, eo, en)) : {List.filter.put(T.AdminMembershipEntry, T.AdminPromoted{u, IAM.snapshots(ids, next, u), actor}, List.append(&2, T.AdminMembershipEntry, _, AMA.admin_entries(rest, ids, old, next, actor)), Bool.not(F.flag(old, T.Admin{}, u)) && F.flag(next, T.Admin{}, u)) == IAM.users(u <> rest, ids, old, next, actor) : List<&2, T.AdminMembershipEntry>}
      %Equal.sym(List<&2, T.AdminMembershipEntry>, AMA.admin_entries(rest, ids, old, next, actor), IAM.users(rest, ids, old, next, actor), aent(rest, ids, old, next, actor, eo, en)) : {List.filter.put(T.AdminMembershipEntry, T.AdminPromoted{u, IAM.snapshots(ids, next, u), actor}, List.append(&2, T.AdminMembershipEntry, IAM.pairs(ids, old, next, u, actor), _), Bool.not(F.flag(old, T.Admin{}, u)) && F.flag(next, T.Admin{}, u)) == IAM.users(u <> rest, ids, old, next, actor) : List<&2, T.AdminMembershipEntry>}
      %Equal.sym(Bool, Bool.not(F.flag(old, T.Admin{}, u)) && F.flag(next, T.Admin{}, u), F.flag(next, T.Admin{}, u) && Bool.not(F.flag(old, T.Admin{}, u)), ac(F.flag(old, T.Admin{}, u), F.flag(next, T.Admin{}, u))) : {List.filter.put(T.AdminMembershipEntry, T.AdminPromoted{u, IAM.snapshots(ids, next, u), actor}, List.append(&2, T.AdminMembershipEntry, IAM.pairs(ids, old, next, u, actor), IAM.users(rest, ids, old, next, actor)), _) == IAM.users(u <> rest, ids, old, next, actor) : List<&2, T.AdminMembershipEntry>}
      fpk(F.flag(next, T.Admin{}, u) && Bool.not(F.flag(old, T.Admin{}, u)), T.AdminMembershipEntry, T.AdminPromoted{u, IAM.snapshots(ids, next, u), actor}, List.append(&2, T.AdminMembershipEntry, IAM.pairs(ids, old, next, u, actor), IAM.users(rest, ids, old, next, actor)))
