import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/allocation.bend as A
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./proj-grants.bend as PG
import ./ni-lib.bend as NL
import ./ni-lib2.bend as NL2
import ./ni-lib3.bend as NL3
import ./ts-lib.bend as TS
import ./ts-frame.bend as TF

def er(c: Bool, K: Bool, +q: T.Relation, +o: Nat, +s: Nat, -v: Nat, -R: List<&2, T.Fact>, -t: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, ec: {Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id) == c : Bool}, e: {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, rel, id))(Unit{})) == False{} : Bool}, ih: {F.exists(F.field(t, rel, id)) == False{} : Bool} -> {F.exists(F.field(R, rel, id)) == False{} : Bool}) -> {F.exists(F.field(List.filter.put(T.Fact, T.Fact{q, o, s, v}, R, K), rel, id)) == False{} : Bool}:
  match c K:
    case True{} _:
      L.absurd({F.exists(F.field(List.filter.put(T.Fact, T.Fact{q, o, s, v}, R, K), rel, id)) == False{} : Bool}, e)
    case False{} True{}:
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), False{}, ec) : {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, _, u => Some{s}, u => F.field(R, rel, id))(Unit{})) == False{} : Bool}
      ih(e)
    case False{} False{}:
      ih(e)

# Removing facts never creates a field.
def ex_rm(xs: List<&2, T.Fact>, +f: T.Fact, +rel: T.Relation, +id: Nat, e: {F.exists(F.field(xs, rel, id)) == False{} : Bool}) -> {F.exists(F.field(F.remove(xs, f), rel, id)) == False{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      er(Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), Bool.not(F.fact_eq(T.Fact{q, o, s, v}, f)), q, o, s, v, F.remove(t, f), t, rel, id, {==}, e, x => ex_rm(t, f, rel, id, x))

def ex_Z(+xs: List<&2, T.Fact>, +o: Nat, ne: {Nat.is_eq(A.next_id(xs), o) == False{} : Bool}, e: {F.exists(F.field(xs, T.Space{}, o)) == False{} : Bool}) -> {F.exists(F.field(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Space{}, o)) == False{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(A.next_id(xs), o), False{}, ne) : {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, True{} && _, u => Some{0n}, u => F.field(F.remove(T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n} <> F.remove(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Space{}, o))(Unit{})) == False{} : Bool}
  ex_rm(T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n} <> F.remove(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}, T.Space{}, o, ex_rm(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, T.Space{}, o, e))

def ne_sym(+a: Nat, +b: Nat, e: {Nat.is_eq(a, b) == False{} : Bool}) -> {Nat.is_eq(b, a) == False{} : Bool}:
  %N.is_eq_sym(a, b) : {_ == False{} : Bool}
  e

def tz_ex(b: Bool, -x: Bool, bt: {b == True{} : Bool}, e: {Bool.not(b) || Bool.not(x) == True{} : Bool}) -> {Bool.not(x) == True{} : Bool}:
  match b:
    case True{}:
      e
    case False{}:
      L.absurd_ft({Bool.not(x) == True{} : Bool}, bt)

def tz_hit(+xs: List<&2, T.Fact>, +r: T.Relation, +o: Nat, -s: Nat, -v: Nat, ink: {Sub.nat_member(NL.NC(), F.relation_code(r)) == True{} : Bool}, bt: {Nat.is_eq(F.relation_code(r), 11n) || Nat.is_eq(F.relation_code(r), 12n) == True{} : Bool}, okh: {NL.ok(A.next_id(xs), T.Fact{r, o, s, v}) == True{} : Bool}, tsh: {TS.tsok(xs, T.Fact{r, o, s, v}) == True{} : Bool}) -> {TS.tsok(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Fact{r, o, s, v}) == True{} : Bool}:
  +bt2 = bt
  +nx = L.not_true(F.exists(F.field(xs, T.Space{}, o)), tz_ex(Nat.is_eq(F.relation_code(r), 11n) || Nat.is_eq(F.relation_code(r), 12n), F.exists(F.field(xs, T.Space{}, o)), bt2, tsh))
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 11n) || Nat.is_eq(F.relation_code(r), 12n), True{}, bt2) : {Bool.not(_) || Bool.not(F.exists(F.field(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Space{}, o))) == True{} : Bool}
  L.not_false(F.exists(F.field(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Space{}, o)), ex_Z(xs, o, ne_sym(o, A.next_id(xs), N.ne_of_ge_succ(o, A.next_id(xs), NL3.ont(Sub.nat_member(NL.NC(), F.relation_code(r)), Nat.is_ge(A.next_id(xs), 1n+o), okh, ink))), nx))
