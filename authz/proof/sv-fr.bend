import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./has.bend as H
import ./ph-df.bend as PD
import ./mw-off.bend as MO
import ./ep-mv2.bend as MV2

def ncb(b: Bool, +c: Nat, +k: Nat, ek: {Nat.is_eq(k, 11n) == b : Bool}, kr: {b || Nat.is_eq(k, 12n) == True{} : Bool}, n11: {Nat.is_eq(11n, c) == False{} : Bool}, n12: {Nat.is_eq(12n, c) == False{} : Bool}) -> {Nat.is_eq(k, c) == False{} : Bool}:
  match b:
    case True{}:
      %Equal.sym(Nat, k, 11n, N.eq_of_is_eq(k, 11n, ek)) : {Nat.is_eq(_, c) == False{} : Bool}
      n11
    case False{}:
      %Equal.sym(Nat, k, 12n, N.eq_of_is_eq(k, 12n, kr)) : {Nat.is_eq(_, c) == False{} : Bool}
      n12

# A folder or page relation differs from every other relation code.
def nc(+rel: T.Relation, +c: Nat, kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, n11: {Nat.is_eq(11n, c) == False{} : Bool}, n12: {Nat.is_eq(12n, c) == False{} : Bool}) -> {Nat.is_eq(F.relation_code(rel), c) == False{} : Bool}:
  ncb(Nat.is_eq(F.relation_code(rel), 11n), c, F.relation_code(rel), {==}, kr, n11, n12)

def ncr(+rel: T.Relation, +c: Nat, kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, n11: {Nat.is_eq(11n, c) == False{} : Bool}, n12: {Nat.is_eq(12n, c) == False{} : Bool}) -> {Nat.is_eq(c, F.relation_code(rel)) == False{} : Bool}:
  MV2.nes(c, F.relation_code(rel), nc(rel, c, kr, n11, n12))

# A move keeps every fact of another relation.
def hs_off(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +R2: T.Relation, +o: Nat, +s: Nat, +v: Nat, n1: {Nat.is_eq(F.relation_code(rel), F.relation_code(R2)) == False{} : Bool}, n2: {Nat.is_eq(F.relation_code(R2), F.relation_code(rel)) == False{} : Bool}) -> {F.has(F.set_field(xs, rel, root, d, 0n), T.Fact{R2, o, s, v}) == F.has(xs, T.Fact{R2, o, s, v}) : Bool}:
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(rel), F.relation_code(R2)), False{}, n1) : {(((_ && Nat.is_eq(root, o)) && Nat.is_eq(d, s)) && Nat.is_eq(0n, v)) || F.has(F.drop_field(xs, rel, root), T.Fact{R2, o, s, v}) == F.has(xs, T.Fact{R2, o, s, v}) : Bool}
  %Equal.sym(Bool, F.has(F.drop_field(xs, rel, root), T.Fact{R2, o, s, v}), F.has(xs, T.Fact{R2, o, s, v}) && H.keep_df(rel, root, T.Fact{R2, o, s, v}), H.has_drop_field(xs, rel, root, T.Fact{R2, o, s, v})) : {_ == F.has(xs, T.Fact{R2, o, s, v}) : Bool}
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(R2), F.relation_code(rel)), False{}, n2) : {F.has(xs, T.Fact{R2, o, s, v}) && Bool.not(_ && Nat.is_eq(o, root)) == F.has(xs, T.Fact{R2, o, s, v}) : Bool}
  H.andt(F.has(xs, T.Fact{R2, o, s, v}))

# A move keeps every field of another relation.
def fd_any(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +R2: T.Relation, +y: Nat, n1: {Nat.is_eq(F.relation_code(rel), F.relation_code(R2)) == False{} : Bool}, n2: {Nat.is_eq(F.relation_code(R2), F.relation_code(rel)) == False{} : Bool}) -> {F.field(F.set_field(xs, rel, root, d, 0n), R2, y) == F.field(xs, R2, y) : Maybe<&2, Nat>}:
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(rel), F.relation_code(R2)), False{}, n1) : {Bool.pick(Unit -> Maybe<&2, Nat>, _ && Nat.is_eq(root, y), z => Some{d}, z => F.field(F.drop_field(xs, rel, root), R2, y))(Unit{}) == F.field(xs, R2, y) : Maybe<&2, Nat>}
  PD.field_df(xs, rel, root, R2, y, L.and_false_l(F.same_relation(R2, rel), Nat.is_eq(y, root), n2))

def kdb(b: Bool, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +y: Nat, eb: {Nat.is_eq(root, y) == b : Bool}, kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}) -> {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), y) == Tree.node_kind(xs, y) : Nat}:
  match b:
    case True{}:
      %N.eq_of_is_eq(root, y, eb) : {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), _) == Tree.node_kind(xs, _) : Nat}
      kr0
    case False{}:
      +eb2 = eb
      MO.kd_off(xs, rel, root, d, y, eb2, MV2.nes(y, root, eb2))

# A move keeps the kind of every node, given the moved node keeps its kind.
def kd_all(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +y: Nat, kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}) -> {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), y) == Tree.node_kind(xs, y) : Nat}:
  kdb(Nat.is_eq(root, y), xs, rel, root, d, y, {==}, kr0)

def act_eq(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +u: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}) -> {Sub.active(F.set_field(xs, rel, root, d, 0n), u) == Sub.active(xs, u) : Bool}:
  %Equal.sym(Bool, F.flag(F.set_field(xs, rel, root, d, 0n), T.KnownUser{}, u), F.flag(xs, T.KnownUser{}, u), hs_off(xs, rel, root, d, T.KnownUser{}, u, 0n, 0n, nc(rel, 0n, kr, {==}, {==}), ncr(rel, 0n, kr, {==}, {==}))) : {_ && F.flag(F.set_field(xs, rel, root, d, 0n), T.Active{}, u) && Bool.not(F.flag(F.set_field(xs, rel, root, d, 0n), T.SyncDisabled{}, u) || F.flag(F.set_field(xs, rel, root, d, 0n), T.LocalDisabled{}, u)) == F.flag(xs, T.KnownUser{}, u) && F.flag(xs, T.Active{}, u) && Bool.not(F.flag(xs, T.SyncDisabled{}, u) || F.flag(xs, T.LocalDisabled{}, u)) : Bool}
  %Equal.sym(Bool, F.flag(F.set_field(xs, rel, root, d, 0n), T.Active{}, u), F.flag(xs, T.Active{}, u), hs_off(xs, rel, root, d, T.Active{}, u, 0n, 0n, nc(rel, 1n, kr, {==}, {==}), ncr(rel, 1n, kr, {==}, {==}))) : {F.flag(xs, T.KnownUser{}, u) && _ && Bool.not(F.flag(F.set_field(xs, rel, root, d, 0n), T.SyncDisabled{}, u) || F.flag(F.set_field(xs, rel, root, d, 0n), T.LocalDisabled{}, u)) == F.flag(xs, T.KnownUser{}, u) && F.flag(xs, T.Active{}, u) && Bool.not(F.flag(xs, T.SyncDisabled{}, u) || F.flag(xs, T.LocalDisabled{}, u)) : Bool}
  %Equal.sym(Bool, F.flag(F.set_field(xs, rel, root, d, 0n), T.SyncDisabled{}, u), F.flag(xs, T.SyncDisabled{}, u), hs_off(xs, rel, root, d, T.SyncDisabled{}, u, 0n, 0n, nc(rel, 32n, kr, {==}, {==}), ncr(rel, 32n, kr, {==}, {==}))) : {F.flag(xs, T.KnownUser{}, u) && F.flag(xs, T.Active{}, u) && Bool.not(_ || F.flag(F.set_field(xs, rel, root, d, 0n), T.LocalDisabled{}, u)) == F.flag(xs, T.KnownUser{}, u) && F.flag(xs, T.Active{}, u) && Bool.not(F.flag(xs, T.SyncDisabled{}, u) || F.flag(xs, T.LocalDisabled{}, u)) : Bool}
  %Equal.sym(Bool, F.flag(F.set_field(xs, rel, root, d, 0n), T.LocalDisabled{}, u), F.flag(xs, T.LocalDisabled{}, u), hs_off(xs, rel, root, d, T.LocalDisabled{}, u, 0n, 0n, nc(rel, 33n, kr, {==}, {==}), ncr(rel, 33n, kr, {==}, {==}))) : {F.flag(xs, T.KnownUser{}, u) && F.flag(xs, T.Active{}, u) && Bool.not(F.flag(xs, T.SyncDisabled{}, u) || _) == F.flag(xs, T.KnownUser{}, u) && F.flag(xs, T.Active{}, u) && Bool.not(F.flag(xs, T.SyncDisabled{}, u) || F.flag(xs, T.LocalDisabled{}, u)) : Bool}
  {==}

def hit_eq(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +z: Nat, +u: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}) -> {Sub.group_hit(F.set_field(xs, rel, root, d, 0n), z, u, True{}) == Sub.group_hit(xs, z, u, True{}) : Bool}:
  %Equal.sym(Bool, Sub.active(F.set_field(xs, rel, root, d, 0n), u), Sub.active(xs, u), act_eq(xs, rel, root, d, u, kr)) : {_ && (Nat.is_eq(z, 0n) || F.has(F.set_field(xs, rel, root, d, 0n), T.Fact{T.MemberUser{}, z, u, 0n})) == Sub.group_hit(xs, z, u, True{}) : Bool}
  %Equal.sym(Bool, F.has(F.set_field(xs, rel, root, d, 0n), T.Fact{T.MemberUser{}, z, u, 0n}), F.has(xs, T.Fact{T.MemberUser{}, z, u, 0n}), hs_off(xs, rel, root, d, T.MemberUser{}, z, u, 0n, nc(rel, 7n, kr, {==}, {==}), ncr(rel, 7n, kr, {==}, {==}))) : {Sub.active(xs, u) && (Nat.is_eq(z, 0n) || _) == Sub.group_hit(xs, z, u, True{}) : Bool}
  {==}

def tcode(-a: Nat, -b: Nat, eq: {a == b : Nat}, e: {Nat.is_eq(b, 8n) == False{} : Bool}) -> {Nat.is_eq(a, 8n) == False{} : Bool}:
  %Equal.sym(Nat, a, b, eq) : {Nat.is_eq(_, 8n) == False{} : Bool}
  e

def mek(K: Bool, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +D: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +z: Nat, eK: {Bool.not(F.same_relation(r, rel) && Nat.is_eq(o, root)) == K : Bool}, n8: {Nat.is_eq(F.relation_code(rel), 8n) == False{} : Bool}, ih: {Sub.member_edges(D, z) == Sub.member_edges(t, z) : List<&2, T.Fact>}) -> {Sub.member_edges(List.filter.put(T.Fact, T.Fact{r, o, s, v}, D, K), z) == List.filter.put(T.Fact, T.Fact{r, o, s, v}, Sub.member_edges(t, z), Nat.is_eq(F.relation_code(r), 8n) && Nat.is_eq(o, z)) : List<&2, T.Fact>}:
  match K:
    case True{}:
      %Equal.sym(List<&2, T.Fact>, Sub.member_edges(D, z), Sub.member_edges(t, z), ih) : {List.filter.put(T.Fact, T.Fact{r, o, s, v}, _, Nat.is_eq(F.relation_code(r), 8n) && Nat.is_eq(o, z)) == List.filter.put(T.Fact, T.Fact{r, o, s, v}, Sub.member_edges(t, z), Nat.is_eq(F.relation_code(r), 8n) && Nat.is_eq(o, z)) : List<&2, T.Fact>}
      {==}
    case False{}:
      +sr = L.not_true_t(F.same_relation(r, rel) && Nat.is_eq(o, root), eK)
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 8n), False{}, tcode(F.relation_code(r), F.relation_code(rel), N.eq_of_is_eq(F.relation_code(r), F.relation_code(rel), L.and_l(F.same_relation(r, rel), Nat.is_eq(o, root), sr)), n8)) : {Sub.member_edges(D, z) == List.filter.put(T.Fact, T.Fact{r, o, s, v}, Sub.member_edges(t, z), _ && Nat.is_eq(o, z)) : List<&2, T.Fact>}
      ih

def me_df(xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +z: Nat, +n8: {Nat.is_eq(F.relation_code(rel), 8n) == False{} : Bool}) -> {Sub.member_edges(F.drop_field(xs, rel, root), z) == Sub.member_edges(xs, z) : List<&2, T.Fact>}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      mek(Bool.not(F.same_relation(r, rel) && Nat.is_eq(o, root)), r, o, s, v, t, F.drop_field(t, rel, root), rel, root, z, {==}, n8, me_df(t, rel, root, z, n8))

# A move keeps every group's child edges.
def me_eq(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +z: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}) -> {Sub.member_edges(F.set_field(xs, rel, root, d, 0n), z) == Sub.member_edges(xs, z) : List<&2, T.Fact>}:
  +n8 = nc(rel, 8n, kr, {==}, {==})
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(rel), 8n), False{}, n8) : {List.filter.put(T.Fact, T.Fact{rel, root, d, 0n}, Sub.member_edges(F.drop_field(xs, rel, root), z), _ && Nat.is_eq(root, z)) == Sub.member_edges(xs, z) : List<&2, T.Fact>}
  me_df(xs, rel, root, z, n8)
