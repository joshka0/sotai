import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/allocation.bend as A
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./proj.bend as P
import ./ni-lib.bend as NL
import ./ni-lib2.bend as NL2

def ok_at(+n: Nat, +h: T.Fact, +x: T.Fact, e: {NL.ok(n, h) == True{} : Bool}, he: {F.fact_eq(h, x) == True{} : Bool}) -> {NL.ok(n, x) == True{} : Bool}:
  %FL.fact_eq_eq(h, x, he) : {NL.ok(n, _) == True{} : Bool}
  e

def allr_mem(+n: Nat, xs: List<&2, T.Fact>, +x: T.Fact, e: {NL.allr(n, xs) == True{} : Bool}, m: {F.has(xs, x) == True{} : Bool}) -> {NL.ok(n, x) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({NL.ok(n, x) == True{} : Bool}, m)
    case +h <> +t:
      +e2 = e
      FL.or_elim(F.fact_eq(h, x), F.has(t, x), {NL.ok(n, x) == True{} : Bool}, m, he => ok_at(n, h, x, L.and_l(NL.ok(n, h), NL.allr(n, t), e2), he), hr => allr_mem(n, t, x, L.and_r(NL.ok(n, h), NL.allr(n, t), e2), hr))

def ge_succ(n: Nat) -> {Nat.is_ge(n, 1n+n) == False{} : Bool}:
  match n:
    case 0n:
      {==}
    case 1n+p:
      ge_succ(p)

def ont(IN: Bool, x: Bool, e: {Bool.not(IN) || x == True{} : Bool}, ein: {IN == True{} : Bool}) -> {x == True{} : Bool}:
  match IN:
    case True{}:
      e
    case False{}:
      L.absurd_ft({x == True{} : Bool}, ein)

# A node fact names an id below the next free id.
def below(+xs: List<&2, T.Fact>, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, a: {NL.NI(xs) == True{} : Bool}, m: {F.has(xs, T.Fact{r, o, s, v}) == True{} : Bool}, inr: {Sub.nat_member(NL.NC(), F.relation_code(r)) == True{} : Bool}) -> {Nat.is_ge(A.next_id(xs), 1n+o) == True{} : Bool}:
  ont(Sub.nat_member(NL.NC(), F.relation_code(r)), Nat.is_ge(A.next_id(xs), 1n+o), allr_mem(A.next_id(xs), xs, T.Fact{r, o, s, v}, a, m), inr)

def tf(+xs: List<&2, T.Fact>, b: Bool, eb: {F.has(xs, T.Fact{T.Tombstone{}, A.next_id(xs), 0n, 0n}) == b : Bool}, a: {NL.NI(xs) == True{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case True{}:
      L.clash({True{} == False{} : Bool}, Nat.is_ge(A.next_id(xs), 1n+A.next_id(xs)), below(xs, T.Tombstone{}, A.next_id(xs), 0n, 0n, a, eb, {==}), ge_succ(A.next_id(xs)))
    case False{}:
      {==}

def tomb_fresh(+xs: List<&2, T.Fact>, a: {NL.NI(xs) == True{} : Bool}) -> {F.has(xs, T.Fact{T.Tombstone{}, A.next_id(xs), 0n, 0n}) == False{} : Bool}:
  tf(xs, F.has(xs, T.Fact{T.Tombstone{}, A.next_id(xs), 0n, 0n}), {==}, a)

def nh_hit(+r: T.Relation, +o: Nat, +s: Nat, +v: Nat, +m: Nat, +t: List<&2, T.Fact>, he: {F.fact_eq(T.Fact{r, o, s, v}, T.Fact{T.UsedId{}, m, 0n, 0n}) == True{} : Bool}) -> {Nat.is_ge(Nat.max(Bool.pick(Nat, F.same_relation(r, T.UsedId{}), 1n+o, 1n), A.next_id(t)), 1n+m) == True{} : Bool}:
  +h1 = L.and_l(Nat.is_eq(F.relation_code(r), 29n) && Nat.is_eq(o, m), Nat.is_eq(s, 0n), L.and_l(Nat.is_eq(F.relation_code(r), 29n) && Nat.is_eq(o, m) && Nat.is_eq(s, 0n), Nat.is_eq(v, 0n), he))
  %Equal.sym(Bool, F.same_relation(r, T.UsedId{}), True{}, L.and_l(Nat.is_eq(F.relation_code(r), 29n), Nat.is_eq(o, m), h1)) : {Nat.is_ge(Nat.max(Bool.pick(Nat, _, 1n+o, 1n), A.next_id(t)), 1n+m) == True{} : Bool}
  %Equal.sym(Nat, o, m, N.eq_of_is_eq(o, m, L.and_r(Nat.is_eq(F.relation_code(r), 29n), Nat.is_eq(o, m), h1))) : {Nat.is_ge(Nat.max(1n+_, A.next_id(t)), 1n+m) == True{} : Bool}
  Nat.max_ge_l(1n+m, A.next_id(t))

# A reserved id lies below the next free id.
def nid_has(xs: List<&2, T.Fact>, +m: Nat, e: {F.has(xs, T.Fact{T.UsedId{}, m, 0n, 0n}) == True{} : Bool}) -> {Nat.is_ge(A.next_id(xs), 1n+m) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({Nat.is_ge(1n, 1n+m) == True{} : Bool}, e)
    case T.Fact{+r, +o, +s, +v} <> +t:
      FL.or_elim(F.fact_eq(T.Fact{r, o, s, v}, T.Fact{T.UsedId{}, m, 0n, 0n}), F.has(t, T.Fact{T.UsedId{}, m, 0n, 0n}), {Nat.is_ge(Nat.max(Bool.pick(Nat, F.same_relation(r, T.UsedId{}), 1n+o, 1n), A.next_id(t)), 1n+m) == True{} : Bool}, e, he => nh_hit(r, o, s, v, m, t, he), hr => N.ge_trans(Nat.max(Bool.pick(Nat, F.same_relation(r, T.UsedId{}), 1n+o, 1n), A.next_id(t)), A.next_id(t), 1n+m, Nat.max_ge_r(Bool.pick(Nat, F.same_relation(r, T.UsedId{}), 1n+o, 1n), A.next_id(t)), nid_has(t, m, hr)))

def fg(+q: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +n: Nat, c: Bool, ec: {Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id) == c : Bool}, e: {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, rel, id))(Unit{})) == True{} : Bool}, inr: {Sub.nat_member(NL.NC(), F.relation_code(rel)) == True{} : Bool}, ok: {NL.ok(n, T.Fact{q, o, s, v}) == True{} : Bool}, ih: {F.exists(F.field(t, rel, id)) == True{} : Bool} -> {Nat.is_ge(n, 1n+id) == True{} : Bool}) -> {Nat.is_ge(n, 1n+id) == True{} : Bool}:
  match c:
    case True{}:
      +ec2 = ec
      %N.eq_of_is_eq(o, id, L.and_r(Nat.is_eq(F.relation_code(q), F.relation_code(rel)), Nat.is_eq(o, id), ec2)) : {Nat.is_ge(n, 1n+_) == True{} : Bool}
      ont(Sub.nat_member(NL.NC(), F.relation_code(q)), Nat.is_ge(n, 1n+o), ok, NL2.nm_t(NL.NC(), F.relation_code(q), F.relation_code(rel), N.eq_of_is_eq(F.relation_code(q), F.relation_code(rel), L.and_l(Nat.is_eq(F.relation_code(q), F.relation_code(rel)), Nat.is_eq(o, id), ec2)), inr))
    case False{}:
      ih(e)

# A node field names an id below the bound.
def field_ge(xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +n: Nat, e: {F.exists(F.field(xs, rel, id)) == True{} : Bool}, +inr: {Sub.nat_member(NL.NC(), F.relation_code(rel)) == True{} : Bool}, a: {NL.allr(n, xs) == True{} : Bool}) -> {Nat.is_ge(n, 1n+id) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({Nat.is_ge(n, 1n+id) == True{} : Bool}, e)
    case T.Fact{+q, +o, +s, +v} <> +t:
      +a2 = a
      fg(q, o, s, v, t, rel, id, n, Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), {==}, e, inr, L.and_l(NL.ok(n, T.Fact{q, o, s, v}), NL.allr(n, t), a2), x => field_ge(t, rel, id, n, x, inr, L.and_r(NL.ok(n, T.Fact{q, o, s, v}), NL.allr(n, t), a2)))
