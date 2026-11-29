import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ./logic.bend as L
import ./nat.bend as N

def nec(+q: T.Relation, +o: Nat, +rel: T.Relation, +id: Nat, +rel2: T.Relation, +id2: Nat, ec: {Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id) == True{} : Bool}, ek: {F.same_relation(q, rel2) && Nat.is_eq(o, id2) == True{} : Bool}) -> {F.same_relation(rel, rel2) && Nat.is_eq(id, id2) == True{} : Bool}:
  +ec2 = ec
  +ek2 = ek
  %N.eq_of_is_eq(F.relation_code(q), F.relation_code(rel), L.and_l(Nat.is_eq(F.relation_code(q), F.relation_code(rel)), Nat.is_eq(o, id), ec2)) : {Nat.is_eq(_, F.relation_code(rel2)) && Nat.is_eq(id, id2) == True{} : Bool}
  %N.eq_of_is_eq(o, id, L.and_r(Nat.is_eq(F.relation_code(q), F.relation_code(rel)), Nat.is_eq(o, id), ec2)) : {Nat.is_eq(F.relation_code(q), F.relation_code(rel2)) && Nat.is_eq(_, id2) == True{} : Bool}
  ek2

def fd_c(c: Bool, +q: T.Relation, +o: Nat, +s: Nat, +v: Nat, -t: List<&2, T.Fact>, -D: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +rel2: T.Relation, +id2: Nat, ec: {Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id) == c : Bool}, ek: {F.same_relation(q, rel2) && Nat.is_eq(o, id2) == True{} : Bool}, ne: {F.same_relation(rel, rel2) && Nat.is_eq(id, id2) == False{} : Bool}, ih: {F.field(D, rel, id) == F.field(t, rel, id) : Maybe<&2, Nat>}) -> {F.field(D, rel, id) == Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, rel, id))(Unit{}) : Maybe<&2, Nat>}:
  match c:
    case True{}:
      L.clash({F.field(D, rel, id) == Some{s} : Maybe<&2, Nat>}, F.same_relation(rel, rel2) && Nat.is_eq(id, id2), nec(q, o, rel, id, rel2, id2, ec, ek), ne)
    case False{}:
      ih

def fd_k(K: Bool, +q: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +rel2: T.Relation, +id2: Nat, ek: {Bool.not(F.same_relation(q, rel2) && Nat.is_eq(o, id2)) == K : Bool}, ne: {F.same_relation(rel, rel2) && Nat.is_eq(id, id2) == False{} : Bool}, ih: {F.field(F.drop_field(t, rel2, id2), rel, id) == F.field(t, rel, id) : Maybe<&2, Nat>}) -> {F.field(List.filter.put(T.Fact, T.Fact{q, o, s, v}, F.drop_field(t, rel2, id2), K), rel, id) == F.field(T.Fact{q, o, s, v} <> t, rel, id) : Maybe<&2, Nat>}:
  match K:
    case True{}:
      %Equal.sym(Maybe<&2, Nat>, F.field(F.drop_field(t, rel2, id2), rel, id), F.field(t, rel, id), ih) : {Bool.pick(Unit -> Maybe<&2, Nat>, Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), u => Some{s}, u => _)(Unit{}) == Bool.pick(Unit -> Maybe<&2, Nat>, Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), u => Some{s}, u => F.field(t, rel, id))(Unit{}) : Maybe<&2, Nat>}
      {==}
    case False{}:
      fd_c(Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), q, o, s, v, t, F.drop_field(t, rel2, id2), rel, id, rel2, id2, {==}, L.not_true_t(F.same_relation(q, rel2) && Nat.is_eq(o, id2), ek), ne, ih)

# Dropping another field keeps this field.
def field_df(xs: List<&2, T.Fact>, +rel2: T.Relation, +id2: Nat, +rel: T.Relation, +id: Nat, +ne: {F.same_relation(rel, rel2) && Nat.is_eq(id, id2) == False{} : Bool}) -> {F.field(F.drop_field(xs, rel2, id2), rel, id) == F.field(xs, rel, id) : Maybe<&2, Nat>}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      fd_k(Bool.not(F.same_relation(q, rel2) && Nat.is_eq(o, id2)), q, o, s, v, t, rel, id, rel2, id2, {==}, ne, field_df(t, rel2, id2, rel, id, ne))
