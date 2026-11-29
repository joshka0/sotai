import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/admin-membership-audit.bend as AMA
import ../laws/intent-admin-membership.bend as IAM
import ./logic.bend as L
import ./nat.bend as N
import ./am-vz.bend as VZ
import ./am-walk.bend as AW

def mw_nil(f: Nat, +xs: List<&2, T.Fact>, fr: List<&2, Nat>, +seen: List<&2, Nat>, +u: Nat) -> {AW.mw(f, xs, fr, seen, Nil{}, u) == False{} : Bool}:
  match f fr:
    case 0n _:
      {==}
    case 1n+p Nil{}:
      {==}
    case 1n+(+p) +g <> +rest:
      mw_nil(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, u)

def ht(a: Bool, -c: Bool, -d: Bool) -> {((a && True{}) && c) || d == (a && c) || d : Bool}:
  match a:
    case True{}:
      {==}
    case False{}:
      {==}

def apm(+xs: List<&2, T.Fact>, +g: Nat, +u: Nat, +hh: Nat, +v: Nat, +k: Nat, +t: List<&2, T.Fact>, vk: {Nat.is_eq(k, 0n) == True{} : Bool}, ih: {AW.mw(1n+List.length(&2, T.Fact, xs), xs, [g], [], t, u) == IAM.assigned_path(t, xs, g, u) : Bool}) -> {(((True{} && Nat.is_eq(v, u)) && Nat.is_eq(k, 0n)) && Sub.contains_group(xs, g, hh)) || AW.mw(1n+List.length(&2, T.Fact, xs), xs, [g], [], t, u) == (Nat.is_eq(u, v) && Sub.contains_group(xs, g, hh)) || IAM.assigned_path(t, xs, g, u) : Bool}:
  %Equal.sym(Bool, Nat.is_eq(k, 0n), True{}, vk) : {(((True{} && Nat.is_eq(v, u)) && _) && Sub.contains_group(xs, g, hh)) || AW.mw(1n+List.length(&2, T.Fact, xs), xs, [g], [], t, u) == (Nat.is_eq(u, v) && Sub.contains_group(xs, g, hh)) || IAM.assigned_path(t, xs, g, u) : Bool}
  %Equal.sym(Bool, Nat.is_eq(v, u), Nat.is_eq(u, v), N.is_eq_sym(v, u)) : {(((True{} && _) && True{}) && Sub.contains_group(xs, g, hh)) || AW.mw(1n+List.length(&2, T.Fact, xs), xs, [g], [], t, u) == (Nat.is_eq(u, v) && Sub.contains_group(xs, g, hh)) || IAM.assigned_path(t, xs, g, u) : Bool}
  %Equal.sym(Bool, AW.mw(1n+List.length(&2, T.Fact, xs), xs, [g], [], t, u), IAM.assigned_path(t, xs, g, u), ih) : {((Nat.is_eq(u, v) && True{}) && Sub.contains_group(xs, g, hh)) || _ == (Nat.is_eq(u, v) && Sub.contains_group(xs, g, hh)) || IAM.assigned_path(t, xs, g, u) : Bool}
  ht(Nat.is_eq(u, v), Sub.contains_group(xs, g, hh), IAM.assigned_path(t, xs, g, u))

def ap_step(r: T.Relation, +hh: Nat, +v: Nat, +k: Nat, +t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat, +u: Nat, vk: {VZ.vok(T.Fact{r, hh, v, k}) == True{} : Bool}, ih: {AW.mw(1n+List.length(&2, T.Fact, xs), xs, [g], [], t, u) == IAM.assigned_path(t, xs, g, u) : Bool}) -> {(((Nat.is_eq(F.relation_code(r), 7n) && Nat.is_eq(v, u)) && Nat.is_eq(k, 0n)) && Sub.contains_group(xs, g, hh)) || AW.mw(1n+List.length(&2, T.Fact, xs), xs, [g], [], t, u) == IAM.assigned_path(T.Fact{r, hh, v, k} <> t, xs, g, u) : Bool}:
  match r:
    case T.KnownUser{}:
      ih
    case T.Active{}:
      ih
    case T.Admin{}:
      ih
    case T.CreatorUser{}:
      ih
    case T.CreatorGroup{}:
      ih
    case T.LocalGroup{}:
      ih
    case T.SyncedGroup{}:
      ih
    case T.MemberUser{}:
      apm(xs, g, u, hh, v, k, t, vk, ih)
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

# Under the invariant the kernel's direct-membership walk is the intended path witness.
def l4(S0: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat, +u: Nat, e: {VZ.allv(S0) == True{} : Bool}) -> {AW.mw(1n+List.length(&2, T.Fact, xs), xs, [g], [], S0, u) == IAM.assigned_path(S0, xs, g, u) : Bool}:
  match S0:
    case Nil{}:
      mw_nil(1n+List.length(&2, T.Fact, xs), xs, [g], [], u)
    case T.Fact{+r, +hh, +v, +k} <> +t:
      +e2 = e
      %Equal.sym(Bool, AW.mw(1n+List.length(&2, T.Fact, xs), xs, [g], [], T.Fact{r, hh, v, k} <> t, u), AW.fw(1n+List.length(&2, T.Fact, xs), xs, [g], [], T.Fact{r, hh, v, k}, u) || AW.mw(1n+List.length(&2, T.Fact, xs), xs, [g], [], t, u), AW.l2(1n+List.length(&2, T.Fact, xs), xs, [g], [], T.Fact{r, hh, v, k}, t, u)) : {_ == IAM.assigned_path(T.Fact{r, hh, v, k} <> t, xs, g, u) : Bool}
      %Equal.sym(Bool, AW.fw(1n+List.length(&2, T.Fact, xs), xs, [g], [], T.Fact{r, hh, v, k}, u), ((Nat.is_eq(F.relation_code(r), 7n) && Nat.is_eq(v, u)) && Nat.is_eq(k, 0n)) && Sub.contains_group(xs, g, hh), AW.l3(1n+List.length(&2, T.Fact, xs), xs, [g], [], r, hh, v, k, u)) : {_ || AW.mw(1n+List.length(&2, T.Fact, xs), xs, [g], [], t, u) == IAM.assigned_path(T.Fact{r, hh, v, k} <> t, xs, g, u) : Bool}
      ap_step(r, hh, v, k, t, xs, g, u, L.and_l(VZ.vok(T.Fact{r, hh, v, k}), VZ.allv(t), e2), l4(t, xs, g, u, L.and_r(VZ.vok(T.Fact{r, hh, v, k}), VZ.allv(t), e2)))

def bf(kk: Bool, ge: Bool, a: Bool, c0: Bool, ap: Bool) -> {(kk && ge) && ((a && c0) || ap) == (ge && kk) && (ap || (a && c0)) : Bool}:
  match kk ge a c0 ap:
    case True{} True{} True{} True{} True{}:
      {==}
    case True{} True{} True{} True{} False{}:
      {==}
    case True{} True{} True{} False{} True{}:
      {==}
    case True{} True{} True{} False{} False{}:
      {==}
    case True{} True{} False{} True{} True{}:
      {==}
    case True{} True{} False{} True{} False{}:
      {==}
    case True{} True{} False{} False{} True{}:
      {==}
    case True{} True{} False{} False{} False{}:
      {==}
    case True{} False{} True{} True{} True{}:
      {==}
    case True{} False{} True{} True{} False{}:
      {==}
    case True{} False{} True{} False{} True{}:
      {==}
    case True{} False{} True{} False{} False{}:
      {==}
    case True{} False{} False{} True{} True{}:
      {==}
    case True{} False{} False{} True{} False{}:
      {==}
    case True{} False{} False{} False{} True{}:
      {==}
    case True{} False{} False{} False{} False{}:
      {==}
    case False{} True{} True{} True{} True{}:
      {==}
    case False{} True{} True{} True{} False{}:
      {==}
    case False{} True{} True{} False{} True{}:
      {==}
    case False{} True{} True{} False{} False{}:
      {==}
    case False{} True{} False{} True{} True{}:
      {==}
    case False{} True{} False{} True{} False{}:
      {==}
    case False{} True{} False{} False{} True{}:
      {==}
    case False{} True{} False{} False{} False{}:
      {==}
    case False{} False{} True{} True{} True{}:
      {==}
    case False{} False{} True{} True{} False{}:
      {==}
    case False{} False{} True{} False{} True{}:
      {==}
    case False{} False{} True{} False{} False{}:
      {==}
    case False{} False{} False{} True{} True{}:
      {==}
    case False{} False{} False{} True{} False{}:
      {==}
    case False{} False{} False{} False{} True{}:
      {==}
    case False{} False{} False{} False{} False{}:
      {==}

# The kernel and the intended membership agree on reachable states.
def bel_eq(+xs: List<&2, T.Fact>, +g: Nat, +u: Nat, +e: {VZ.allv(xs) == True{} : Bool}) -> {AMA.belongs(xs, g, u) == IAM.belongs(xs, g, u) : Bool}:
  %Equal.sym(Bool, AMA.walk(1n+List.length(&2, T.Fact, xs), xs, [g], [], u), (Sub.active(xs, u) && Sub.group_walk(1n+List.length(&2, T.Fact, xs), xs, [g], [], 0n, False{})) || AW.mw(1n+List.length(&2, T.Fact, xs), xs, [g], [], xs, u), AW.l1(1n+List.length(&2, T.Fact, xs), xs, [g], [], u)) : {(F.flag(xs, T.KnownUser{}, u) && Sub.group_exists(xs, g)) && _ == IAM.belongs(xs, g, u) : Bool}
  %Equal.sym(Bool, AW.mw(1n+List.length(&2, T.Fact, xs), xs, [g], [], xs, u), IAM.assigned_path(xs, xs, g, u), l4(xs, xs, g, u, e)) : {(F.flag(xs, T.KnownUser{}, u) && Sub.group_exists(xs, g)) && ((Sub.active(xs, u) && Sub.group_walk(1n+List.length(&2, T.Fact, xs), xs, [g], [], 0n, False{})) || _) == IAM.belongs(xs, g, u) : Bool}
  bf(F.flag(xs, T.KnownUser{}, u), Sub.group_exists(xs, g), Sub.active(xs, u), Sub.group_walk(1n+List.length(&2, T.Fact, xs), xs, [g], [], 0n, False{}), IAM.assigned_path(xs, xs, g, u))
