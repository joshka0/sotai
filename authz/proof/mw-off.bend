import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./has.bend as H
import ./ph-df.bend as PD

# Setting the moved node's parent leaves every other node's fields alone.
def fd_off(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +R2: T.Relation, +y: Nat, ne: {Nat.is_eq(root, y) == False{} : Bool}, ne2: {Nat.is_eq(y, root) == False{} : Bool}) -> {F.field(F.set_field(xs, rel, root, d, 0n), R2, y) == F.field(xs, R2, y) : Maybe<&2, Nat>}:
  %Equal.sym(Bool, Nat.is_eq(root, y), False{}, ne) : {Bool.pick(Unit -> Maybe<&2, Nat>, Nat.is_eq(F.relation_code(rel), F.relation_code(R2)) && _, z => Some{d}, z => F.field(F.drop_field(xs, rel, root), R2, y))(Unit{}) == F.field(xs, R2, y) : Maybe<&2, Nat>}
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(rel), F.relation_code(R2)) && False{}, False{}, L.and_false_r(Nat.is_eq(F.relation_code(rel), F.relation_code(R2)), False{}, {==})) : {Bool.pick(Unit -> Maybe<&2, Nat>, _, z => Some{d}, z => F.field(F.drop_field(xs, rel, root), R2, y))(Unit{}) == F.field(xs, R2, y) : Maybe<&2, Nat>}
  PD.field_df(xs, rel, root, R2, y, L.and_false_r(F.same_relation(R2, rel), Nat.is_eq(y, root), ne2))

def kd_off(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +y: Nat, +ne: {Nat.is_eq(root, y) == False{} : Bool}, +ne2: {Nat.is_eq(y, root) == False{} : Bool}) -> {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), y) == Tree.node_kind(xs, y) : Nat}:
  %Equal.sym(Maybe<&2, Nat>, F.field(F.set_field(xs, rel, root, d, 0n), T.Space{}, y), F.field(xs, T.Space{}, y), fd_off(xs, rel, root, d, T.Space{}, y, ne, ne2)) : {Bool.pick(Nat, Nat.is_eq(y, 0n), 1n, Bool.pick(Nat, F.exists(_), 2n, Bool.pick(Nat, F.exists(F.field(F.set_field(xs, rel, root, d, 0n), T.Folder{}, y)), 3n, Bool.pick(Nat, F.exists(F.field(F.set_field(xs, rel, root, d, 0n), T.Page{}, y)), 4n, 0n)))) == Tree.node_kind(xs, y) : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(F.set_field(xs, rel, root, d, 0n), T.Folder{}, y), F.field(xs, T.Folder{}, y), fd_off(xs, rel, root, d, T.Folder{}, y, ne, ne2)) : {Bool.pick(Nat, Nat.is_eq(y, 0n), 1n, Bool.pick(Nat, F.exists(F.field(xs, T.Space{}, y)), 2n, Bool.pick(Nat, F.exists(_), 3n, Bool.pick(Nat, F.exists(F.field(F.set_field(xs, rel, root, d, 0n), T.Page{}, y)), 4n, 0n)))) == Tree.node_kind(xs, y) : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(F.set_field(xs, rel, root, d, 0n), T.Page{}, y), F.field(xs, T.Page{}, y), fd_off(xs, rel, root, d, T.Page{}, y, ne, ne2)) : {Bool.pick(Nat, Nat.is_eq(y, 0n), 1n, Bool.pick(Nat, F.exists(F.field(xs, T.Space{}, y)), 2n, Bool.pick(Nat, F.exists(F.field(xs, T.Folder{}, y)), 3n, Bool.pick(Nat, F.exists(_), 4n, 0n)))) == Tree.node_kind(xs, y) : Nat}
  {==}

def pa_off(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +y: Nat, +ne: {Nat.is_eq(root, y) == False{} : Bool}, +ne2: {Nat.is_eq(y, root) == False{} : Bool}) -> {Tree.parent(F.set_field(xs, rel, root, d, 0n), y) == Tree.parent(xs, y) : Nat}:
  %Equal.sym(Maybe<&2, Nat>, F.field(F.set_field(xs, rel, root, d, 0n), T.Folder{}, y), F.field(xs, T.Folder{}, y), fd_off(xs, rel, root, d, T.Folder{}, y, ne, ne2)) : {F.number(Bool.pick(Maybe<&2, Nat>, F.exists(_), _, F.field(F.set_field(xs, rel, root, d, 0n), T.Page{}, y))) == Tree.parent(xs, y) : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(F.set_field(xs, rel, root, d, 0n), T.Page{}, y), F.field(xs, T.Page{}, y), fd_off(xs, rel, root, d, T.Page{}, y, ne, ne2)) : {F.number(Bool.pick(Maybe<&2, Nat>, F.exists(F.field(xs, T.Folder{}, y)), F.field(xs, T.Folder{}, y), _)) == Tree.parent(xs, y) : Nat}
  {==}

def tb_off(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +y: Nat, n13: {Nat.is_eq(F.relation_code(rel), 13n) == False{} : Bool}, n13b: {Nat.is_eq(13n, F.relation_code(rel)) == False{} : Bool}) -> {F.has(F.set_field(xs, rel, root, d, 0n), T.Fact{T.Tombstone{}, y, 0n, 0n}) == F.has(xs, T.Fact{T.Tombstone{}, y, 0n, 0n}) : Bool}:
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(rel), 13n), False{}, n13) : {(((_ && Nat.is_eq(root, y)) && Nat.is_eq(d, 0n)) && Nat.is_eq(0n, 0n)) || F.has(F.drop_field(xs, rel, root), T.Fact{T.Tombstone{}, y, 0n, 0n}) == F.has(xs, T.Fact{T.Tombstone{}, y, 0n, 0n}) : Bool}
  %Equal.sym(Bool, F.has(F.drop_field(xs, rel, root), T.Fact{T.Tombstone{}, y, 0n, 0n}), F.has(xs, T.Fact{T.Tombstone{}, y, 0n, 0n}) && H.keep_df(rel, root, T.Fact{T.Tombstone{}, y, 0n, 0n}), H.has_drop_field(xs, rel, root, T.Fact{T.Tombstone{}, y, 0n, 0n})) : {_ == F.has(xs, T.Fact{T.Tombstone{}, y, 0n, 0n}) : Bool}
  %Equal.sym(Bool, Nat.is_eq(13n, F.relation_code(rel)), False{}, n13b) : {F.has(xs, T.Fact{T.Tombstone{}, y, 0n, 0n}) && Bool.not(_ && Nat.is_eq(y, root)) == F.has(xs, T.Fact{T.Tombstone{}, y, 0n, 0n}) : Bool}
  H.andt(F.has(xs, T.Fact{T.Tombstone{}, y, 0n, 0n}))
