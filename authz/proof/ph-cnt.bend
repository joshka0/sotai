import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ./logic.bend as L
import ./nat.bend as N
import ./rc-inh.bend as RI
import ./ni-lib2.bend as NL2

# Folder and page facts in a list.
def cnt(xs: List<&2, T.Fact>) -> Nat:
  match xs:
    case Nil{}:
      0n
    case T.Fact{+r, o, s, v} <> t:
      (Bool.pick(Nat, Nat.is_eq(F.relation_code(r), 11n) || Nat.is_eq(F.relation_code(r), 12n), 1n, 0n) + cnt(t) : Nat)

def ge_pk(c: Bool, +a: Nat, +b: Nat, e: {Nat.is_ge(a, b) == True{} : Bool}) -> {Nat.is_ge((Bool.pick(Nat, c, 1n, 0n) + a : Nat), (Bool.pick(Nat, c, 1n, 0n) + b : Nat)) == True{} : Bool}:
  match c:
    case True{}:
      e
    case False{}:
      e

def le_k(K: Bool, +q: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +D: List<&2, T.Fact>, ih: {Nat.is_ge(cnt(t), cnt(D)) == True{} : Bool}) -> {Nat.is_ge(cnt(T.Fact{q, o, s, v} <> t), cnt(List.filter.put(T.Fact, T.Fact{q, o, s, v}, D, K))) == True{} : Bool}:
  match K:
    case True{}:
      ge_pk(Nat.is_eq(F.relation_code(q), 11n) || Nat.is_eq(F.relation_code(q), 12n), cnt(t), cnt(D), ih)
    case False{}:
      N.ge_trans((Bool.pick(Nat, Nat.is_eq(F.relation_code(q), 11n) || Nat.is_eq(F.relation_code(q), 12n), 1n, 0n) + cnt(t) : Nat), cnt(t), cnt(D), RI.ge_add2(Bool.pick(Nat, Nat.is_eq(F.relation_code(q), 11n) || Nat.is_eq(F.relation_code(q), 12n), 1n, 0n), cnt(t)), ih)

def cnt_dfle(xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat) -> {Nat.is_ge(cnt(xs), cnt(F.drop_field(xs, rel, id))) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      le_k(Bool.not(F.same_relation(q, rel) && Nat.is_eq(o, id)), q, o, s, v, t, F.drop_field(t, rel, id), cnt_dfle(t, rel, id))

def cl_pk(c: Bool, +a: Nat, +b: Nat, e: {Nat.is_ge(a, b) == True{} : Bool}) -> {Nat.is_ge(1n+a, (Bool.pick(Nat, c, 1n, 0n) + b : Nat)) == True{} : Bool}:
  match c:
    case True{}:
      e
    case False{}:
      N.ge_trans(1n+a, a, b, RI.ge_s1(a), e)

def cnt_len(xs: List<&2, T.Fact>) -> {Nat.is_ge(List.length(&2, T.Fact, xs), cnt(xs)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      cl_pk(Nat.is_eq(F.relation_code(r), 11n) || Nat.is_eq(F.relation_code(r), 12n), List.length(&2, T.Fact, t), cnt(t), cnt_len(t))
