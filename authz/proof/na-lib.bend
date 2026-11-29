import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/allocation.bend as A
import ./logic.bend as L
import ./nat.bend as N
import ./facts-lib.bend as FL
import ./ni-lib3.bend as NL3

def na_top(+q: T.Relation, +o: Nat, +m: Nat, +t: List<&2, T.Fact>, b: Bool, eb: {b == True{} : Bool}, eo: {o == m : Nat}) -> {Nat.is_ge(Nat.max(Bool.pick(Nat, b, 1n+o, 1n), A.next_agent(t)), 1n+m) == True{} : Bool}:
  match b:
    case True{}:
      %Equal.sym(Nat, o, m, eo) : {Nat.is_ge(Nat.max(1n+_, A.next_agent(t)), 1n+m) == True{} : Bool}
      Nat.max_ge_l(1n+m, A.next_agent(t))
    case False{}:
      L.absurd_ft({Nat.is_ge(Nat.max(1n, A.next_agent(t)), 1n+m) == True{} : Bool}, eb)

def nf(+q: T.Relation, +o: Nat, +s: Nat, +t: List<&2, T.Fact>, +m: Nat, c: Bool, ec: {Nat.is_eq(F.relation_code(q), 18n) && Nat.is_eq(o, m) == c : Bool}, e: {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, T.AgentOwner{}, m))(Unit{})) == True{} : Bool}, ih: {F.exists(F.field(t, T.AgentOwner{}, m)) == True{} : Bool} -> {Nat.is_ge(A.next_agent(t), 1n+m) == True{} : Bool}) -> {Nat.is_ge(Nat.max(Bool.pick(Nat, F.same_relation(q, T.AgentOwner{}) || F.same_relation(q, T.AgentRevoked{}), 1n+o, 1n), A.next_agent(t)), 1n+m) == True{} : Bool}:
  match c:
    case True{}:
      +ec2 = ec
      na_top(q, o, m, t, F.same_relation(q, T.AgentOwner{}) || F.same_relation(q, T.AgentRevoked{}), L.or_true_l(F.same_relation(q, T.AgentOwner{}), F.same_relation(q, T.AgentRevoked{}), L.and_l(Nat.is_eq(F.relation_code(q), 18n), Nat.is_eq(o, m), ec2)), N.eq_of_is_eq(o, m, L.and_r(Nat.is_eq(F.relation_code(q), 18n), Nat.is_eq(o, m), ec2)))
    case False{}:
      N.ge_trans(Nat.max(Bool.pick(Nat, F.same_relation(q, T.AgentOwner{}) || F.same_relation(q, T.AgentRevoked{}), 1n+o, 1n), A.next_agent(t)), A.next_agent(t), 1n+m, Nat.max_ge_r(Bool.pick(Nat, F.same_relation(q, T.AgentOwner{}) || F.same_relation(q, T.AgentRevoked{}), 1n+o, 1n), A.next_agent(t)), ih(e))

# An owned agent id lies below the next agent id.
def na_field(xs: List<&2, T.Fact>, +m: Nat, e: {F.exists(F.field(xs, T.AgentOwner{}, m)) == True{} : Bool}) -> {Nat.is_ge(A.next_agent(xs), 1n+m) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({Nat.is_ge(1n, 1n+m) == True{} : Bool}, e)
    case T.Fact{+q, +o, +s, +v} <> +t:
      nf(q, o, s, t, m, Nat.is_eq(F.relation_code(q), 18n) && Nat.is_eq(o, m), {==}, e, x => na_field(t, m, x))

def ar_hit(+q: T.Relation, +o: Nat, +s: Nat, +v: Nat, +m: Nat, +t: List<&2, T.Fact>, he: {F.fact_eq(T.Fact{q, o, s, v}, T.Fact{T.AgentRevoked{}, m, 0n, 0n}) == True{} : Bool}) -> {Nat.is_ge(Nat.max(Bool.pick(Nat, F.same_relation(q, T.AgentOwner{}) || F.same_relation(q, T.AgentRevoked{}), 1n+o, 1n), A.next_agent(t)), 1n+m) == True{} : Bool}:
  +h1 = L.and_l(Nat.is_eq(F.relation_code(q), 22n) && Nat.is_eq(o, m), Nat.is_eq(s, 0n), L.and_l(Nat.is_eq(F.relation_code(q), 22n) && Nat.is_eq(o, m) && Nat.is_eq(s, 0n), Nat.is_eq(v, 0n), he))
  na_top(q, o, m, t, F.same_relation(q, T.AgentOwner{}) || F.same_relation(q, T.AgentRevoked{}), L.or_true_r2(F.same_relation(q, T.AgentOwner{}), F.same_relation(q, T.AgentRevoked{}), L.and_l(Nat.is_eq(F.relation_code(q), 22n), Nat.is_eq(o, m), h1)), N.eq_of_is_eq(o, m, L.and_r(Nat.is_eq(F.relation_code(q), 22n), Nat.is_eq(o, m), h1)))

# A revoked agent id lies below the next agent id.
def na_flag(xs: List<&2, T.Fact>, +m: Nat, e: {F.has(xs, T.Fact{T.AgentRevoked{}, m, 0n, 0n}) == True{} : Bool}) -> {Nat.is_ge(A.next_agent(xs), 1n+m) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({Nat.is_ge(1n, 1n+m) == True{} : Bool}, e)
    case T.Fact{+q, +o, +s, +v} <> +t:
      FL.or_elim(F.fact_eq(T.Fact{q, o, s, v}, T.Fact{T.AgentRevoked{}, m, 0n, 0n}), F.has(t, T.Fact{T.AgentRevoked{}, m, 0n, 0n}), {Nat.is_ge(Nat.max(Bool.pick(Nat, F.same_relation(q, T.AgentOwner{}) || F.same_relation(q, T.AgentRevoked{}), 1n+o, 1n), A.next_agent(t)), 1n+m) == True{} : Bool}, e, he => ar_hit(q, o, s, v, m, t, he), hr => N.ge_trans(Nat.max(Bool.pick(Nat, F.same_relation(q, T.AgentOwner{}) || F.same_relation(q, T.AgentRevoked{}), 1n+o, 1n), A.next_agent(t)), A.next_agent(t), 1n+m, Nat.max_ge_r(Bool.pick(Nat, F.same_relation(q, T.AgentOwner{}) || F.same_relation(q, T.AgentRevoked{}), 1n+o, 1n), A.next_agent(t)), na_flag(t, m, hr)))

def fa_b(b: Bool, +xs: List<&2, T.Fact>, eb: {F.exists(F.field(xs, T.AgentOwner{}, A.next_agent(xs))) == b : Bool}) -> {b == False{} : Bool}:
  match b:
    case True{}:
      L.clash({True{} == False{} : Bool}, Nat.is_ge(A.next_agent(xs), 1n+A.next_agent(xs)), na_field(xs, A.next_agent(xs), eb), NL3.ge_succ(A.next_agent(xs)))
    case False{}:
      {==}

def fr_b(b: Bool, +xs: List<&2, T.Fact>, eb: {F.has(xs, T.Fact{T.AgentRevoked{}, A.next_agent(xs), 0n, 0n}) == b : Bool}) -> {b == False{} : Bool}:
  match b:
    case True{}:
      L.clash({True{} == False{} : Bool}, Nat.is_ge(A.next_agent(xs), 1n+A.next_agent(xs)), na_flag(xs, A.next_agent(xs), eb), NL3.ge_succ(A.next_agent(xs)))
    case False{}:
      {==}

# The next agent id has no owner and no revocation marker.
def fresh_ao(+xs: List<&2, T.Fact>) -> {F.exists(F.field(xs, T.AgentOwner{}, A.next_agent(xs))) == False{} : Bool}:
  fa_b(F.exists(F.field(xs, T.AgentOwner{}, A.next_agent(xs))), xs, {==})

def fresh_ar(+xs: List<&2, T.Fact>) -> {F.flag(xs, T.AgentRevoked{}, A.next_agent(xs)) == False{} : Bool}:
  fr_b(F.has(xs, T.Fact{T.AgentRevoked{}, A.next_agent(xs), 0n, 0n}), xs, {==})
