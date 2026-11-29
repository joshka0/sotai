import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anon
import ../kernel/views.bend as V
import ../kernel/admin-membership-audit.bend as AMA
import ../laws/intent-admin-membership.bend as IAM
import ./logic.bend as L
import ./inv-rank.bend as IR
import ./inv-rank-use.bend as IRU
import ./fs-cg.bend as CGq

def ae(al: Bool, E: Bool, imp: {E == True{} : Bool} -> {al == True{} : Bool}) -> {al && E == E : Bool}:
  match al E:
    case True{} _:
      {==}
    case False{} True{}:
      L.absurd_ft({False{} == True{} : Bool}, imp({==}))
    case False{} False{}:
      {==}

def hg(a: Bool, +al: Bool, +pr: Nat, +pq: Nat, +p0: Nat, +le4: {Nat.is_le(pr, 4n) == True{} : Bool}, +lq: {Nat.is_le(pq, 1n) == True{} : Bool}, +l0: {Nat.is_le(p0, 1n) == True{} : Bool}, imp: {Nat.is_eq(pr, 4n) == True{} : Bool} -> {al == True{} : Bool}) -> {al && Nat.is_ge(Bool.pick(Nat, a, Nat.max(pr, pq), 0n), 4n) == Nat.is_ge(Bool.pick(Nat, a, Nat.max(pr, p0), 0n), 4n) : Bool}:
  match a:
    case True{}:
      %Equal.sym(Bool, Nat.is_ge(Nat.max(pr, pq), 4n), Nat.is_eq(pr, 4n), CGq.m4(pq, pr, le4, lq)) : {al && _ == Nat.is_ge(Nat.max(pr, p0), 4n) : Bool}
      %Equal.sym(Bool, Nat.is_ge(Nat.max(pr, p0), 4n), Nat.is_eq(pr, 4n), CGq.m4(p0, pr, le4, l0)) : {al && Nat.is_eq(pr, 4n) == _ : Bool}
      ae(al, Nat.is_eq(pr, 4n), imp)
    case False{}:
      L.and_false_r(al, False{}, {==})

def pa(c: Bool, -M: Nat, +al: Bool, ec: {c == True{} : Bool} -> {al == True{} : Bool}, e: {Nat.is_eq(Bool.pick(Nat, c, M, 0n), 4n) == True{} : Bool}) -> {al == True{} : Bool}:
  match c:
    case True{}:
      ec({==})
    case False{}:
      L.absurd_ft({al == True{} : Bool}, e)

def hq(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +now: Nat, +link: Maybe<&2, Nat>, +ir: {IR.IR(xs) == True{} : Bool}) -> {Tree.alive(xs, r) && V.can(xs, T.Request{T.User{u}, now, link}, T.Manage{}, r) == V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, r) : Bool}:
  %Equal.sym(Bool, V.can(xs, T.Request{T.User{u}, now, link}, T.Manage{}, r), Nat.is_ge(Anon.user_role(xs, u, now, link, r), 4n), CGq.floor_ge4(Anon.user_role(xs, u, now, link, r), Sub.admin(xs, u) && Tree.alive(xs, r))) : {Tree.alive(xs, r) && _ == V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, r) : Bool}
  %Equal.sym(Bool, V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, r), Nat.is_ge(Anon.user_role(xs, u, 0n, None{}, r), 4n), CGq.floor_ge4(Anon.user_role(xs, u, 0n, None{}, r), Sub.admin(xs, u) && Tree.alive(xs, r))) : {Tree.alive(xs, r) && Nat.is_ge(Anon.user_role(xs, u, now, link, r), 4n) == _ : Bool}
  hg(Sub.active(xs, u), Tree.alive(xs, r), Roles.private_role(xs, u, r), Anon.public_role(xs, now, link, r), Anon.public_role(xs, 0n, None{}, r), IRU.priv_le(xs, u, r, ir), CGq.pub_le(Tree.alive(xs, r) && (Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, r) || Anon.link_access(xs, now, link, r))), CGq.pub_le(Tree.alive(xs, r) && (Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, r) || False{})), x => pa(Sub.active(xs, u) && Tree.alive(xs, r), Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, r), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n), 4n, 0n)), Tree.alive(xs, r), y => L.and_r(Sub.active(xs, u), Tree.alive(xs, r), y), x))

def ms_step(rel: T.Relation, +r: Nat, -z: Nat, -v: Nat, +rest: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, +now: Nat, +link: Maybe<&2, Nat>, +ir: {IR.IR(xs) == True{} : Bool}, ih: {AMA.managed_space(rest, xs, T.Request{T.User{u}, now, link}) == IAM.space_manager(rest, xs, u) : Bool}) -> {AMA.managed_space(T.Fact{rel, r, z, v} <> rest, xs, T.Request{T.User{u}, now, link}) == IAM.space_manager(T.Fact{rel, r, z, v} <> rest, xs, u) : Bool}:
  match rel:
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
      ih
    case T.MemberGroup{}:
      ih
    case T.GroupManager{}:
      ih
    case T.Space{}:
      %Equal.sym(Bool, Tree.alive(xs, r) && V.can(xs, T.Request{T.User{u}, now, link}, T.Manage{}, r), V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, r), hq(xs, u, r, now, link, ir)) : {_ || AMA.managed_space(rest, xs, T.Request{T.User{u}, now, link}) == IAM.space_manager(T.Fact{T.Space{}, r, z, v} <> rest, xs, u) : Bool}
      %ih : {V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, r) || AMA.managed_space(rest, xs, T.Request{T.User{u}, now, link}) == V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, r) || _ : Bool}
      {==}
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

def ms_eq(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, +now: Nat, +link: Maybe<&2, Nat>, +ir: {IR.IR(xs) == True{} : Bool}) -> {AMA.managed_space(scan, xs, T.Request{T.User{u}, now, link}) == IAM.space_manager(scan, xs, u) : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+rel, +r, +z, +v} <> +rest:
      ms_step(rel, r, z, v, rest, xs, u, now, link, ir, ms_eq(rest, xs, u, now, link, ir))

def rd(a: Bool, fa: Bool, -sm: Bool) -> {a && ((a && fa) || sm) == a && (fa || sm) : Bool}:
  match a fa:
    case True{} True{}:
      {==}
    case True{} False{}:
      {==}
    case False{} _:
      {==}

# The kernel's audit readers are the intended ones.
def reader_eq(+xs: List<&2, T.Fact>, q: T.Request, +ir: {IR.IR(xs) == True{} : Bool}) -> {AMA.reader(xs, q) == IAM.reader(xs, q) : Bool}:
  match q:
    case T.Request{sub, +now, +link}:
      match sub:
        case T.User{+u}:
          %Equal.sym(Bool, AMA.managed_space(xs, xs, T.Request{T.User{u}, now, link}), IAM.space_manager(xs, xs, u), ms_eq(xs, xs, u, now, link, ir)) : {Sub.active(xs, u) && (Sub.admin(xs, u) || _) == IAM.reader(xs, T.Request{T.User{u}, now, link}) : Bool}
          rd(Sub.active(xs, u), F.flag(xs, T.Admin{}, u), IAM.space_manager(xs, xs, u))
        case T.Group{g}:
          {==}
        case T.Agent{a}:
          {==}
        case T.Anonymous{}:
          {==}
