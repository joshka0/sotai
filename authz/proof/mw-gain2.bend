import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anon
import ../kernel/views.bend as V
import ../kernel/exposure.bend as Ex
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./facts-lib.bend as FL

def la_f(+xs: List<&2, T.Fact>, +at: Nat, +l: Nat, +r: Nat, nb: {F.exists(F.field(xs, T.LinkTarget{}, l)) == False{} : Bool}) -> {Anon.link_access(xs, at, Some{l}, r) == False{} : Bool}:
  %Equal.sym(Bool, F.exists(F.field(xs, T.LinkTarget{}, l)), False{}, nb) : {_ && Bool.not(F.flag(xs, T.LinkRevoked{}, l)) && Nat.is_ge(Anon.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), 3n) && Anon.unexpired(F.field(xs, T.LinkExpiry{}, l), at) && Anon.link_path(1n+List.length(&2, T.Fact, xs), xs, F.number(F.field(xs, T.LinkTarget{}, l)), r) == False{} : Bool}
  {==}

# Without its target fact a link grants nothing.
def can_none(who: T.Subject, +xs: List<&2, T.Fact>, +at: Nat, +l: Nat, +r: Nat, hoa: {S.human_or_anonymous(who) == True{} : Bool}, nb: {F.exists(F.field(xs, T.LinkTarget{}, l)) == False{} : Bool}) -> {V.can(xs, T.Request{who, at, Some{l}}, T.Read{}, r) == V.can(xs, T.Request{who, at, None{}}, T.Read{}, r) : Bool}:
  match who:
    case T.User{+u}:
      %Equal.sym(Bool, Anon.link_access(xs, at, Some{l}, r), False{}, la_f(xs, at, l, r, nb)) : {Nat.is_ge(Nat.max(Bool.pick(Nat, Sub.active(xs, u), Nat.max(Roles.private_role(xs, u, r), Bool.pick(Nat, Tree.alive(xs, r) && (Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, r) || _), 1n, 0n)), 0n), Bool.pick(Nat, Sub.admin(xs, u) && Tree.alive(xs, r), 1n, 0n)), 1n) == V.can(xs, T.Request{T.User{u}, at, None{}}, T.Read{}, r) : Bool}
      {==}
    case T.Anonymous{}:
      %Equal.sym(Bool, Anon.link_access(xs, at, Some{l}, r), False{}, la_f(xs, at, l, r, nb)) : {Nat.is_ge(Nat.max(Bool.pick(Nat, Tree.alive(xs, r) && (Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, r) || _), 1n, 0n), 0n), 1n) == V.can(xs, T.Request{T.Anonymous{}, at, None{}}, T.Read{}, r) : Bool}
      {==}
    case T.Group{g}:
      L.absurd_ft({V.can(xs, T.Request{T.Group{g}, at, Some{l}}, T.Read{}, r) == V.can(xs, T.Request{T.Group{g}, at, None{}}, T.Read{}, r) : Bool}, hoa)
    case T.Agent{a}:
      L.absurd_ft({V.can(xs, T.Request{T.Agent{a}, at, Some{l}}, T.Read{}, r) == V.can(xs, T.Request{T.Agent{a}, at, None{}}, T.Read{}, r) : Bool}, hoa)

def glk(c: Bool, +o: Nat, +s: Nat, +t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +who: T.Subject, +at: Nat, +root: Nat, +l: Nat, ec: {Nat.is_eq(o, l) == c : Bool}, e: {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, z => Some{s}, z => F.field(t, T.LinkTarget{}, l))(Unit{})) == True{} : Bool}, gn: {Ex.gains_nodes(V.candidates(xs), xs, ys, T.Request{who, at, Some{l}}, root) == True{} : Bool}, ih: {F.exists(F.field(t, T.LinkTarget{}, l)) == True{} : Bool} -> {Ex.gains_links(t, xs, ys, who, at, root) == True{} : Bool}) -> {Ex.gains_nodes(V.candidates(xs), xs, ys, T.Request{who, at, Some{o}}, root) || Ex.gains_links(t, xs, ys, who, at, root) == True{} : Bool}:
  match c:
    case True{}:
      %Equal.sym(Nat, o, l, N.eq_of_is_eq(o, l, ec)) : {Ex.gains_nodes(V.candidates(xs), xs, ys, T.Request{who, at, Some{_}}, root) || Ex.gains_links(t, xs, ys, who, at, root) == True{} : Bool}
      L.or_true_l(Ex.gains_nodes(V.candidates(xs), xs, ys, T.Request{who, at, Some{l}}, root), Ex.gains_links(t, xs, ys, who, at, root), gn)
    case False{}:
      L.or_true_r2(Ex.gains_nodes(V.candidates(xs), xs, ys, T.Request{who, at, Some{o}}, root), Ex.gains_links(t, xs, ys, who, at, root), ih(e))

def gl_step(q: T.Relation, +o: Nat, +s: Nat, -v: Nat, +t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +who: T.Subject, +at: Nat, +root: Nat, +l: Nat, e: {F.exists(F.field(T.Fact{q, o, s, v} <> t, T.LinkTarget{}, l)) == True{} : Bool}, gn: {Ex.gains_nodes(V.candidates(xs), xs, ys, T.Request{who, at, Some{l}}, root) == True{} : Bool}, ih: {F.exists(F.field(t, T.LinkTarget{}, l)) == True{} : Bool} -> {Ex.gains_links(t, xs, ys, who, at, root) == True{} : Bool}) -> {Ex.gains_links(T.Fact{q, o, s, v} <> t, xs, ys, who, at, root) == True{} : Bool}:
  match q:
    case T.KnownUser{}:
      ih(e)
    case T.Active{}:
      ih(e)
    case T.Admin{}:
      ih(e)
    case T.CreatorUser{}:
      ih(e)
    case T.CreatorGroup{}:
      ih(e)
    case T.LocalGroup{}:
      ih(e)
    case T.SyncedGroup{}:
      ih(e)
    case T.MemberUser{}:
      ih(e)
    case T.MemberGroup{}:
      ih(e)
    case T.GroupManager{}:
      ih(e)
    case T.Space{}:
      ih(e)
    case T.Folder{}:
      ih(e)
    case T.Page{}:
      ih(e)
    case T.Tombstone{}:
      ih(e)
    case T.GrantUser{}:
      ih(e)
    case T.GrantGroup{}:
      ih(e)
    case T.Restricted{}:
      ih(e)
    case T.Published{}:
      ih(e)
    case T.AgentOwner{}:
      ih(e)
    case T.AgentMaximum{}:
      ih(e)
    case T.AgentScope{}:
      ih(e)
    case T.AgentBounded{}:
      ih(e)
    case T.AgentRevoked{}:
      ih(e)
    case T.LinkTarget{}:
      glk(Nat.is_eq(o, l), o, s, t, xs, ys, who, at, root, l, {==}, e, gn, ih)
    case T.LinkCreator{}:
      ih(e)
    case T.LinkExpiry{}:
      ih(e)
    case T.LinkRevoked{}:
      ih(e)
    case T.FolderCreator{}:
      ih(e)
    case T.GrantAgent{}:
      ih(e)
    case T.RestrictGrant{}:
      ih(e)
    case T.UsedId{}:
      ih(e)
    case T.SyncedUser{}:
      ih(e)
    case T.GroupDeleted{}:
      ih(e)
    case T.SyncDisabled{}:
      ih(e)
    case T.LocalDisabled{}:
      ih(e)
    case T.UserDeleted{}:
      ih(e)

# A gain through an existing link is a link gain.
def gl_of(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +who: T.Subject, +at: Nat, +root: Nat, +l: Nat, e: {F.exists(F.field(scan, T.LinkTarget{}, l)) == True{} : Bool}, +gn: {Ex.gains_nodes(V.candidates(xs), xs, ys, T.Request{who, at, Some{l}}, root) == True{} : Bool}) -> {Ex.gains_links(scan, xs, ys, who, at, root) == True{} : Bool}:
  match scan:
    case Nil{}:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case T.Fact{+q, +o, +s, +v} <> +t:
      gl_step(q, o, s, v, t, xs, ys, who, at, root, l, e, gn, x => gl_of(t, xs, ys, who, at, root, l, x, gn))

def gso(+o: Nat, +u: Nat, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +at: Nat, +root: Nat, eo: {o == u : Nat}, gsu: {Ex.gains_subject(xs, ys, T.User{u}, at, root) == True{} : Bool}) -> {Ex.gains_subject(xs, ys, T.User{o}, at, root) == True{} : Bool}:
  %Equal.sym(Nat, o, u, eo) : {Ex.gains_subject(xs, ys, T.User{_}, at, root) == True{} : Bool}
  gsu

def gsk(+o: Nat, +z: Nat, +v: Nat, +t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +at: Nat, +root: Nat, +u: Nat, e: {F.fact_eq(T.Fact{T.KnownUser{}, o, z, v}, T.Fact{T.KnownUser{}, u, 0n, 0n}) || F.has(t, T.Fact{T.KnownUser{}, u, 0n, 0n}) == True{} : Bool}, gsu: {Ex.gains_subject(xs, ys, T.User{u}, at, root) == True{} : Bool}, ih: {F.has(t, T.Fact{T.KnownUser{}, u, 0n, 0n}) == True{} : Bool} -> {Ex.gains_subjects(t, xs, ys, at, root) == True{} : Bool}) -> {Ex.gains_subject(xs, ys, T.User{o}, at, root) || Ex.gains_subjects(t, xs, ys, at, root) == True{} : Bool}:
  FL.or_elim(F.fact_eq(T.Fact{T.KnownUser{}, o, z, v}, T.Fact{T.KnownUser{}, u, 0n, 0n}), F.has(t, T.Fact{T.KnownUser{}, u, 0n, 0n}), {Ex.gains_subject(xs, ys, T.User{o}, at, root) || Ex.gains_subjects(t, xs, ys, at, root) == True{} : Bool}, e, x => L.or_true_l(Ex.gains_subject(xs, ys, T.User{o}, at, root), Ex.gains_subjects(t, xs, ys, at, root), gso(o, u, xs, ys, at, root, N.eq_of_is_eq(o, u, L.and_l(Nat.is_eq(o, u), Nat.is_eq(z, 0n), L.and_l(Nat.is_eq(o, u) && Nat.is_eq(z, 0n), Nat.is_eq(v, 0n), x))), gsu)), y => L.or_true_r2(Ex.gains_subject(xs, ys, T.User{o}, at, root), Ex.gains_subjects(t, xs, ys, at, root), ih(y)))

def gs_step(q: T.Relation, +o: Nat, +z: Nat, +v: Nat, +t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +at: Nat, +root: Nat, +u: Nat, e: {F.has(T.Fact{q, o, z, v} <> t, T.Fact{T.KnownUser{}, u, 0n, 0n}) == True{} : Bool}, gsu: {Ex.gains_subject(xs, ys, T.User{u}, at, root) == True{} : Bool}, ih: {F.has(t, T.Fact{T.KnownUser{}, u, 0n, 0n}) == True{} : Bool} -> {Ex.gains_subjects(t, xs, ys, at, root) == True{} : Bool}) -> {Ex.gains_subjects(T.Fact{q, o, z, v} <> t, xs, ys, at, root) == True{} : Bool}:
  match q:
    case T.KnownUser{}:
      gsk(o, z, v, t, xs, ys, at, root, u, e, gsu, ih)
    case T.Active{}:
      ih(e)
    case T.Admin{}:
      ih(e)
    case T.CreatorUser{}:
      ih(e)
    case T.CreatorGroup{}:
      ih(e)
    case T.LocalGroup{}:
      ih(e)
    case T.SyncedGroup{}:
      ih(e)
    case T.MemberUser{}:
      ih(e)
    case T.MemberGroup{}:
      ih(e)
    case T.GroupManager{}:
      ih(e)
    case T.Space{}:
      ih(e)
    case T.Folder{}:
      ih(e)
    case T.Page{}:
      ih(e)
    case T.Tombstone{}:
      ih(e)
    case T.GrantUser{}:
      ih(e)
    case T.GrantGroup{}:
      ih(e)
    case T.Restricted{}:
      ih(e)
    case T.Published{}:
      ih(e)
    case T.AgentOwner{}:
      ih(e)
    case T.AgentMaximum{}:
      ih(e)
    case T.AgentScope{}:
      ih(e)
    case T.AgentBounded{}:
      ih(e)
    case T.AgentRevoked{}:
      ih(e)
    case T.LinkTarget{}:
      ih(e)
    case T.LinkCreator{}:
      ih(e)
    case T.LinkExpiry{}:
      ih(e)
    case T.LinkRevoked{}:
      ih(e)
    case T.FolderCreator{}:
      ih(e)
    case T.GrantAgent{}:
      ih(e)
    case T.RestrictGrant{}:
      ih(e)
    case T.UsedId{}:
      ih(e)
    case T.SyncedUser{}:
      ih(e)
    case T.GroupDeleted{}:
      ih(e)
    case T.SyncDisabled{}:
      ih(e)
    case T.LocalDisabled{}:
      ih(e)
    case T.UserDeleted{}:
      ih(e)

# A gained known user is a subject gain.
def gs_of(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +at: Nat, +root: Nat, +u: Nat, e: {F.has(scan, T.Fact{T.KnownUser{}, u, 0n, 0n}) == True{} : Bool}, +gsu: {Ex.gains_subject(xs, ys, T.User{u}, at, root) == True{} : Bool}) -> {Ex.gains_subjects(scan, xs, ys, at, root) == True{} : Bool}:
  match scan:
    case Nil{}:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case T.Fact{+q, +o, +z, +v} <> +t:
      gs_step(q, o, z, v, t, xs, ys, at, root, u, e, gsu, x => gs_of(t, xs, ys, at, root, u, x, gsu))
