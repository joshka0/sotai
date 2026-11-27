import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./frame.bend as FR
import ./ni-lib2.bend as NL2
import ./ni-lib3.bend as NL3
import ./ph-df.bend as PD
import ./na-lib.bend as NA
import ./af-lib.bend as AL
import ./af-cmd2.bend as AC2

def rg_at(+xs: List<&2, T.Fact>, +o: Nat, +n: Nat, eo: {o == n : Nat}, e: {AL.reg(xs, o) == True{} : Bool}) -> {AL.reg(xs, n) == True{} : Bool}:
  %eo : {AL.reg(xs, _) == True{} : Bool}
  e

def nfc(+q: T.Relation, +o: Nat, +s: Nat, +t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +rel: T.Relation, +n: Nat, c: Bool, ec: {Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, n) == c : Bool}, inr: {Sub.nat_member(AL.AFC(), F.relation_code(rel)) == True{} : Bool}, nr: {AL.reg(xs, n) == False{} : Bool}, ok: {Bool.not(Sub.nat_member(AL.AFC(), F.relation_code(q))) || AL.reg(xs, o) == True{} : Bool}, ih: {F.exists(F.field(t, rel, n)) == False{} : Bool}) -> {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, z => Some{s}, z => F.field(t, rel, n))(Unit{})) == False{} : Bool}:
  match c:
    case True{}:
      +ec2 = ec
      L.clash({True{} == False{} : Bool}, AL.reg(xs, n), rg_at(xs, o, n, N.eq_of_is_eq(o, n, L.and_r(Nat.is_eq(F.relation_code(q), F.relation_code(rel)), Nat.is_eq(o, n), ec2)), NL3.ont(Sub.nat_member(AL.AFC(), F.relation_code(q)), AL.reg(xs, o), ok, NL2.nm_t(AL.AFC(), F.relation_code(q), F.relation_code(rel), N.eq_of_is_eq(F.relation_code(q), F.relation_code(rel), L.and_l(Nat.is_eq(F.relation_code(q), F.relation_code(rel)), Nat.is_eq(o, n), ec2)), inr))), nr)
    case False{}:
      ih

# An unregistered agent has no scope or ceiling facts.
def nfs(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +rel: T.Relation, +n: Nat, +inr: {Sub.nat_member(AL.AFC(), F.relation_code(rel)) == True{} : Bool}, +nr: {AL.reg(xs, n) == False{} : Bool}, e: {AL.af(scan, xs) == True{} : Bool}) -> {F.exists(F.field(scan, rel, n)) == False{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      +e2 = e
      nfc(q, o, s, t, xs, rel, n, Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, n), {==}, inr, nr, L.and_l(AL.afok(xs, T.Fact{q, o, s, v}), AL.af(t, xs), e2), nfs(t, xs, rel, n, inr, nr, L.and_r(AL.afok(xs, T.Fact{q, o, s, v}), AL.af(t, xs), e2)))

def dn(c: Bool, +q: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, ec: {Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id) == c : Bool}, e: {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, z => Some{s}, z => F.field(t, rel, id))(Unit{})) == False{} : Bool}, ih: {F.exists(F.field(t, rel, id)) == False{} : Bool} -> {F.drop_field(t, rel, id) == t : List<&2, T.Fact>}) -> {List.filter.put(T.Fact, T.Fact{q, o, s, v}, F.drop_field(t, rel, id), Bool.not(c)) == T.Fact{q, o, s, v} <> t : List<&2, T.Fact>}:
  match c:
    case True{}:
      L.absurd({F.drop_field(t, rel, id) == T.Fact{q, o, s, v} <> t : List<&2, T.Fact>}, e)
    case False{}:
      %Equal.sym(List<&2, T.Fact>, F.drop_field(t, rel, id), t, ih(e)) : {T.Fact{q, o, s, v} <> _ == T.Fact{q, o, s, v} <> t : List<&2, T.Fact>}
      {==}

# Dropping an absent field changes nothing.
def df_none(xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, e: {F.exists(F.field(xs, rel, id)) == False{} : Bool}) -> {F.drop_field(xs, rel, id) == xs : List<&2, T.Fact>}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      dn(Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), q, o, s, v, t, rel, id, {==}, e, x => df_none(t, rel, id, x))

def ge_refl(n: Nat) -> {Nat.is_ge(n, n) == True{} : Bool}:
  match n:
    case 0n:
      {==}
    case 1n+p:
      ge_refl(p)

def ge_s(n: Nat) -> {Nat.is_ge(1n+n, n) == True{} : Bool}:
  match n:
    case 0n:
      {==}
    case 1n+p:
      ge_s(p)

def app_ge(A0: List<&2, T.Fact>, +B: List<&2, T.Fact>) -> {Nat.is_ge(List.length(&2, T.Fact, List.append(&2, T.Fact, A0, B)), List.length(&2, T.Fact, B)) == True{} : Bool}:
  match A0:
    case Nil{}:
      ge_refl(List.length(&2, T.Fact, B))
    case +h <> +t:
      N.ge_trans(1n+List.length(&2, T.Fact, List.append(&2, T.Fact, t, B)), List.length(&2, T.Fact, List.append(&2, T.Fact, t, B)), List.length(&2, T.Fact, B), ge_s(List.length(&2, T.Fact, List.append(&2, T.Fact, t, B))), app_ge(t, B))

def nr_n(+xs: List<&2, T.Fact>) -> {AL.reg(xs, A.next_agent(xs)) == False{} : Bool}:
  Ox.or_false(F.exists(F.field(xs, T.AgentOwner{}, A.next_agent(xs))), F.flag(xs, T.AgentRevoked{}, A.next_agent(xs)), NA.fresh_ao(xs), NA.fresh_ar(xs))

def fx(-m1: Maybe<&2, Nat>, -m2: Maybe<&2, Nat>, eq: {m1 == m2 : Maybe<&2, Nat>}, e: {F.exists(m2) == False{} : Bool}) -> {F.exists(m1) == False{} : Bool}:
  %Equal.sym(Maybe<&2, Nat>, m1, m2, eq) : {F.exists(_) == False{} : Bool}
  e

def len_t(+xs: List<&2, T.Fact>, +mx: Nat, +sc: Maybe<&2, List<&2, Nat>>) -> {Nat.is_ge(1n+List.length(&2, T.Fact, List.append(&2, T.Fact, R.scope_facts(A.next_agent(xs), sc), T.Fact{T.AgentMaximum{}, A.next_agent(xs), mx, 0n} <> xs)), List.length(&2, T.Fact, xs)) == True{} : Bool}:
  N.ge_trans(1n+List.length(&2, T.Fact, List.append(&2, T.Fact, R.scope_facts(A.next_agent(xs), sc), T.Fact{T.AgentMaximum{}, A.next_agent(xs), mx, 0n} <> xs)), List.length(&2, T.Fact, List.append(&2, T.Fact, R.scope_facts(A.next_agent(xs), sc), T.Fact{T.AgentMaximum{}, A.next_agent(xs), mx, 0n} <> xs)), List.length(&2, T.Fact, xs), ge_s(List.length(&2, T.Fact, List.append(&2, T.Fact, R.scope_facts(A.next_agent(xs), sc), T.Fact{T.AgentMaximum{}, A.next_agent(xs), mx, 0n} <> xs))), N.ge_trans(List.length(&2, T.Fact, List.append(&2, T.Fact, R.scope_facts(A.next_agent(xs), sc), T.Fact{T.AgentMaximum{}, A.next_agent(xs), mx, 0n} <> xs)), 1n+List.length(&2, T.Fact, xs), List.length(&2, T.Fact, xs), app_ge(R.scope_facts(A.next_agent(xs), sc), T.Fact{T.AgentMaximum{}, A.next_agent(xs), mx, 0n} <> xs), ge_s(List.length(&2, T.Fact, xs))))

# Creating an agent only adds facts.
def ys_len(+xs: List<&2, T.Fact>, +actor: T.Actor, +mx: Nat, +sc: Maybe<&2, List<&2, Nat>>, +u: Nat, +af: {AL.AF(xs) == True{} : Bool}) -> {Nat.is_ge(List.length(&2, T.Fact, F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n)), List.length(&2, T.Fact, xs)) == True{} : Bool}:
  %Equal.sym(List<&2, T.Fact>, F.drop_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs)), R.agent_ceiling(xs, A.next_agent(xs), mx, sc), df_none(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), fx(F.field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs)), F.field(xs, T.AgentOwner{}, A.next_agent(xs)), AC2.fd_eq([18n], R.agent_ceiling(xs, A.next_agent(xs), mx, sc), xs, A.next_agent(xs), {==}, FR.frame([18n], xs, actor, T.EditAgent{A.next_agent(xs), mx, sc}, {==})), NA.fresh_ao(xs)))) : {Nat.is_ge(1n+List.length(&2, T.Fact, _), List.length(&2, T.Fact, xs)) == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, F.drop_field(xs, T.AgentScope{}, A.next_agent(xs)), xs, df_none(xs, T.AgentScope{}, A.next_agent(xs), nfs(xs, xs, T.AgentScope{}, A.next_agent(xs), {==}, nr_n(xs), af))) : {Nat.is_ge(1n+List.length(&2, T.Fact, List.append(&2, T.Fact, R.scope_facts(A.next_agent(xs), sc), T.Fact{T.AgentMaximum{}, A.next_agent(xs), mx, 0n} <> F.drop_field(F.drop_field(_, T.AgentBounded{}, A.next_agent(xs)), T.AgentMaximum{}, A.next_agent(xs)))), List.length(&2, T.Fact, xs)) == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, F.drop_field(xs, T.AgentBounded{}, A.next_agent(xs)), xs, df_none(xs, T.AgentBounded{}, A.next_agent(xs), nfs(xs, xs, T.AgentBounded{}, A.next_agent(xs), {==}, nr_n(xs), af))) : {Nat.is_ge(1n+List.length(&2, T.Fact, List.append(&2, T.Fact, R.scope_facts(A.next_agent(xs), sc), T.Fact{T.AgentMaximum{}, A.next_agent(xs), mx, 0n} <> F.drop_field(_, T.AgentMaximum{}, A.next_agent(xs)))), List.length(&2, T.Fact, xs)) == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, F.drop_field(xs, T.AgentMaximum{}, A.next_agent(xs)), xs, df_none(xs, T.AgentMaximum{}, A.next_agent(xs), nfs(xs, xs, T.AgentMaximum{}, A.next_agent(xs), {==}, nr_n(xs), af))) : {Nat.is_ge(1n+List.length(&2, T.Fact, List.append(&2, T.Fact, R.scope_facts(A.next_agent(xs), sc), T.Fact{T.AgentMaximum{}, A.next_agent(xs), mx, 0n} <> _)), List.length(&2, T.Fact, xs)) == True{} : Bool}
  len_t(xs, mx, sc)
