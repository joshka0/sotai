import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./has.bend as H
import ./ph-df.bend as PD

def fld_lx(+L0: List<&2, T.Fact>, +x: Nat, +y: Nat, +rel: T.Relation, +ne: {Nat.is_eq(y, x) == False{} : Bool}) -> {F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), rel, y) == F.field(L0, rel, y) : Maybe<&2, Nat>}:
  %Equal.sym(Maybe<&2, Nat>, F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), rel, y), F.field(F.drop_field(L0, T.Folder{}, x), rel, y), PD.field_df(F.drop_field(L0, T.Folder{}, x), T.Page{}, x, rel, y, L.and_false_r(F.same_relation(rel, T.Page{}), Nat.is_eq(y, x), ne))) : {_ == F.field(L0, rel, y) : Maybe<&2, Nat>}
  PD.field_df(L0, T.Folder{}, x, rel, y, L.and_false_r(F.same_relation(rel, T.Folder{}), Nat.is_eq(y, x), ne))

def kd_lx(+L0: List<&2, T.Fact>, +x: Nat, +y: Nat, +ne: {Nat.is_eq(y, x) == False{} : Bool}) -> {Tree.node_kind(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), y) == Tree.node_kind(L0, y) : Nat}:
  %Equal.sym(Maybe<&2, Nat>, F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Space{}, y), F.field(L0, T.Space{}, y), fld_lx(L0, x, y, T.Space{}, ne)) : {Bool.pick(Nat, Nat.is_eq(y, 0n), 1n, Bool.pick(Nat, F.exists(_), 2n, Bool.pick(Nat, F.exists(F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Folder{}, y)), 3n, Bool.pick(Nat, F.exists(F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Page{}, y)), 4n, 0n)))) == Tree.node_kind(L0, y) : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Folder{}, y), F.field(L0, T.Folder{}, y), fld_lx(L0, x, y, T.Folder{}, ne)) : {Bool.pick(Nat, Nat.is_eq(y, 0n), 1n, Bool.pick(Nat, F.exists(F.field(L0, T.Space{}, y)), 2n, Bool.pick(Nat, F.exists(_), 3n, Bool.pick(Nat, F.exists(F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Page{}, y)), 4n, 0n)))) == Tree.node_kind(L0, y) : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Page{}, y), F.field(L0, T.Page{}, y), fld_lx(L0, x, y, T.Page{}, ne)) : {Bool.pick(Nat, Nat.is_eq(y, 0n), 1n, Bool.pick(Nat, F.exists(F.field(L0, T.Space{}, y)), 2n, Bool.pick(Nat, F.exists(F.field(L0, T.Folder{}, y)), 3n, Bool.pick(Nat, F.exists(_), 4n, 0n)))) == Tree.node_kind(L0, y) : Nat}
  {==}

def pa_lx(+L0: List<&2, T.Fact>, +x: Nat, +y: Nat, +ne: {Nat.is_eq(y, x) == False{} : Bool}) -> {Tree.parent(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), y) == Tree.parent(L0, y) : Nat}:
  %Equal.sym(Maybe<&2, Nat>, F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Folder{}, y), F.field(L0, T.Folder{}, y), fld_lx(L0, x, y, T.Folder{}, ne)) : {F.number(Bool.pick(Maybe<&2, Nat>, F.exists(_), _, F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Page{}, y))) == Tree.parent(L0, y) : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Page{}, y), F.field(L0, T.Page{}, y), fld_lx(L0, x, y, T.Page{}, ne)) : {F.number(Bool.pick(Maybe<&2, Nat>, F.exists(F.field(L0, T.Folder{}, y)), F.field(L0, T.Folder{}, y), _)) == Tree.parent(L0, y) : Nat}
  {==}

def tb_lx(+L0: List<&2, T.Fact>, +x: Nat, +y: Nat) -> {F.has(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Fact{T.Tombstone{}, y, 0n, 0n}) == F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n}) : Bool}:
  %Equal.sym(Bool, F.has(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Fact{T.Tombstone{}, y, 0n, 0n}), F.has(F.drop_field(L0, T.Folder{}, x), T.Fact{T.Tombstone{}, y, 0n, 0n}) && H.keep_df(T.Page{}, x, T.Fact{T.Tombstone{}, y, 0n, 0n}), H.has_drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x, T.Fact{T.Tombstone{}, y, 0n, 0n})) : {_ == F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n}) : Bool}
  %Equal.sym(Bool, F.has(F.drop_field(L0, T.Folder{}, x), T.Fact{T.Tombstone{}, y, 0n, 0n}), F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n}) && H.keep_df(T.Folder{}, x, T.Fact{T.Tombstone{}, y, 0n, 0n}), H.has_drop_field(L0, T.Folder{}, x, T.Fact{T.Tombstone{}, y, 0n, 0n})) : {_ && True{} == F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n}) : Bool}
  %Equal.sym(Bool, F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n}) && True{} && True{}, F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n}) && True{}, H.andt(F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n}) && True{})) : {_ == F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n}) : Bool}
  H.andt(F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n}))

def fs_c(c: Bool, +q: T.Relation, +o: Nat, +s: Nat, +v: Nat, -t: List<&2, T.Fact>, -D: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, ec: {Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id) == c : Bool}, ih: {F.field(D, rel, id) == None{} : Maybe<&2, Nat>}) -> {F.field(List.filter.put(T.Fact, T.Fact{q, o, s, v}, D, Bool.not(c)), rel, id) == None{} : Maybe<&2, Nat>}:
  match c:
    case True{}:
      ih
    case False{}:
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), False{}, ec) : {Bool.pick(Unit -> Maybe<&2, Nat>, _, u => Some{s}, u => F.field(D, rel, id))(Unit{}) == None{} : Maybe<&2, Nat>}
      ih

# Dropping a field removes every fact of it.
def field_dfself(xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat) -> {F.field(F.drop_field(xs, rel, id), rel, id) == None{} : Maybe<&2, Nat>}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      fs_c(Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), q, o, s, v, t, F.drop_field(t, rel, id), rel, id, {==}, field_dfself(t, rel, id))
