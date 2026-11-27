import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ./has.bend as H
import ./directory.bend as Dir

def pick_keep(c: Bool, +acc: List<&2, T.Fact>, +g: T.Fact, +x: T.Fact, e: {F.has(acc, x) == True{} : Bool}) -> {F.has(Bool.pick(List<&2, T.Fact>, c, F.put(acc, g), acc), x) == True{} : Bool}:
  match c:
    case True{}:
      H.put_mono(acc, g, x, e)
    case False{}:
      e

def tomb_keep(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +root: Nat, +acc: List<&2, T.Fact>, +x: T.Fact, e: {F.has(acc, x) == True{} : Bool}) -> {F.has(M.tombstones(scan, xs, root, acc), x) == True{} : Bool}:
  match scan:
    case Nil{}:
      e
    case T.Fact{+rel, +o, +u, +v} <> +rest:
      tomb_keep(rest, xs, root, Bool.pick(List<&2, T.Fact>, (F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(xs, root, o), F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc), x, pick_keep((F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(xs, root, o), acc, T.Fact{T.Tombstone{}, o, 0n, 0n}, x, e))

def hit(+rel: T.Relation, +o: Nat, +REL: T.Relation, +r: Nat, +xs: List<&2, T.Fact>, +root: Nat, +acc: List<&2, T.Fact>, +rest: List<&2, T.Fact>, +hc: {Nat.is_eq(F.relation_code(rel), F.relation_code(REL)) && Nat.is_eq(o, r) == True{} : Bool}, inrel: {F.same_relation(REL, T.Space{}) || F.same_relation(REL, T.Folder{}) || F.same_relation(REL, T.Page{}) == True{} : Bool}, b: {Tree.beneath(xs, root, r) == True{} : Bool}) -> {F.has(M.tombstones(rest, xs, root, Bool.pick(List<&2, T.Fact>, (F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(xs, root, o), F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc)), T.Fact{T.Tombstone{}, r, 0n, 0n}) == True{} : Bool}:
  %Equal.sym(Nat, o, r, N.eq_of_is_eq(o, r, L.and_r(Nat.is_eq(F.relation_code(rel), F.relation_code(REL)), Nat.is_eq(o, r), hc))) : {F.has(M.tombstones(rest, xs, root, Bool.pick(List<&2, T.Fact>, (F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(xs, root, _), F.put(acc, T.Fact{T.Tombstone{}, _, 0n, 0n}), acc)), T.Fact{T.Tombstone{}, r, 0n, 0n}) == True{} : Bool}
  %Equal.sym(Nat, F.relation_code(rel), F.relation_code(REL), N.eq_of_is_eq(F.relation_code(rel), F.relation_code(REL), L.and_l(Nat.is_eq(F.relation_code(rel), F.relation_code(REL)), Nat.is_eq(o, r), hc))) : {F.has(M.tombstones(rest, xs, root, Bool.pick(List<&2, T.Fact>, (Nat.is_eq(_, 10n) || Nat.is_eq(_, 11n) || Nat.is_eq(_, 12n)) && Tree.beneath(xs, root, r), F.put(acc, T.Fact{T.Tombstone{}, r, 0n, 0n}), acc)), T.Fact{T.Tombstone{}, r, 0n, 0n}) == True{} : Bool}
  %Equal.sym(Bool, (Nat.is_eq(F.relation_code(REL), 10n) || Nat.is_eq(F.relation_code(REL), 11n) || Nat.is_eq(F.relation_code(REL), 12n)) && Tree.beneath(xs, root, r), True{}, O.and_true(F.same_relation(REL, T.Space{}) || F.same_relation(REL, T.Folder{}) || F.same_relation(REL, T.Page{}), Tree.beneath(xs, root, r), inrel, b)) : {F.has(M.tombstones(rest, xs, root, Bool.pick(List<&2, T.Fact>, _, F.put(acc, T.Fact{T.Tombstone{}, r, 0n, 0n}), acc)), T.Fact{T.Tombstone{}, r, 0n, 0n}) == True{} : Bool}
  tomb_keep(rest, xs, root, F.put(acc, T.Fact{T.Tombstone{}, r, 0n, 0n}), T.Fact{T.Tombstone{}, r, 0n, 0n}, H.put_self(acc, T.Fact{T.Tombstone{}, r, 0n, 0n}))

# A tree fact below the deleted root yields its tombstone.
def tomb_hit(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +root: Nat, +acc: List<&2, T.Fact>, +REL: T.Relation, +r: Nat, +inrel: {F.same_relation(REL, T.Space{}) || F.same_relation(REL, T.Folder{}) || F.same_relation(REL, T.Page{}) == True{} : Bool}, +b: {Tree.beneath(xs, root, r) == True{} : Bool}, ex: {F.exists(F.field(scan, REL, r)) == True{} : Bool}) -> {F.has(M.tombstones(scan, xs, root, acc), T.Fact{T.Tombstone{}, r, 0n, 0n}) == True{} : Bool}:
  match scan:
    case Nil{}:
      L.absurd_ft({F.has(acc, T.Fact{T.Tombstone{}, r, 0n, 0n}) == True{} : Bool}, ex)
    case T.Fact{+rel, +o, +u, +v} <> +rest:
      Dir.cstep(Nat.is_eq(F.relation_code(rel), F.relation_code(REL)) && Nat.is_eq(o, r), u, F.field(rest, REL, r), {F.has(M.tombstones(T.Fact{rel, o, u, v} <> rest, xs, root, acc), T.Fact{T.Tombstone{}, r, 0n, 0n}) == True{} : Bool}, ex, hc => hit(rel, o, REL, r, xs, root, acc, rest, hc, inrel, b), hf => tomb_hit(rest, xs, root, Bool.pick(List<&2, T.Fact>, (F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(xs, root, o), F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc), REL, r, inrel, b, hf))
