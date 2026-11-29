import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/users.bend as Users
import ../kernel/replay.bend as R
import ./logic.bend as L
import ./proj.bend as P
import ./proj-grants.bend as PG
import ./revoke-audit.bend as RA

def proj_scope_entries(+codes: List<&2, Nat>, ss: List<&2, Nat>, +a: Nat, +n20: {Sub.nat_member(codes, 20n) == False{} : Bool}) -> {P.proj(codes, R.scope_entries(ss, a)) == Nil{} : List<&2, T.Fact>}:
  match ss:
    case Nil{}:
      {==}
    case +h <> +rest:
      PG.tr(P.proj(codes, R.scope_entries(h <> rest, a)), P.proj(codes, R.scope_entries(rest, a)), Nil{}, P.proj_put_out(codes, R.scope_entries(rest, a), T.Fact{T.AgentScope{}, a, h, 0n}, n20), proj_scope_entries(codes, rest, a, n20))

def proj_scope_facts(+codes: List<&2, Nat>, +a: Nat, scopes: Maybe<&2, List<&2, Nat>>, +n20: {Sub.nat_member(codes, 20n) == False{} : Bool}, +n21: {Sub.nat_member(codes, 21n) == False{} : Bool}) -> {P.proj(codes, R.scope_facts(a, scopes)) == Nil{} : List<&2, T.Fact>}:
  match scopes:
    case None{}:
      {==}
    case Some{+ss}:
      %Equal.sym(Bool, Sub.nat_member(codes, 21n), False{}, n21) : {List.filter.put(T.Fact, T.Fact{T.AgentBounded{}, a, 0n, 0n}, P.proj(codes, R.scope_entries(ss, a)), _) == Nil{} : List<&2, T.Fact>}
      proj_scope_entries(codes, ss, a, n20)

def proj_ceiling(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +a: Nat, +maximum: Nat, +scopes: Maybe<&2, List<&2, Nat>>, +n19: {Sub.nat_member(codes, 19n) == False{} : Bool}, +n20: {Sub.nat_member(codes, 20n) == False{} : Bool}, +n21: {Sub.nat_member(codes, 21n) == False{} : Bool}) -> {P.proj(codes, R.agent_ceiling(xs, a, maximum, scopes)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  %Equal.sym(List<&2, T.Fact>, P.proj(codes, R.agent_ceiling(xs, a, maximum, scopes)), List.append(&2, T.Fact, P.proj(codes, R.scope_facts(a, scopes)), P.proj(codes, F.set_field(F.drop_field(F.drop_field(xs, T.AgentScope{}, a), T.AgentBounded{}, a), T.AgentMaximum{}, a, maximum, 0n))), P.proj_append(codes, R.scope_facts(a, scopes), F.set_field(F.drop_field(F.drop_field(xs, T.AgentScope{}, a), T.AgentBounded{}, a), T.AgentMaximum{}, a, maximum, 0n))) : {_ == P.proj(codes, xs) : List<&2, T.Fact>}
  %Equal.sym(List<&2, T.Fact>, P.proj(codes, R.scope_facts(a, scopes)), Nil{}, proj_scope_facts(codes, a, scopes, n20, n21)) : {List.append(&2, T.Fact, _, P.proj(codes, F.set_field(F.drop_field(F.drop_field(xs, T.AgentScope{}, a), T.AgentBounded{}, a), T.AgentMaximum{}, a, maximum, 0n))) == P.proj(codes, xs) : List<&2, T.Fact>}
  PG.tr(P.proj(codes, F.set_field(F.drop_field(F.drop_field(xs, T.AgentScope{}, a), T.AgentBounded{}, a), T.AgentMaximum{}, a, maximum, 0n)), P.proj(codes, F.drop_field(F.drop_field(xs, T.AgentScope{}, a), T.AgentBounded{}, a)), P.proj(codes, xs), P.proj_set_field_out(codes, F.drop_field(F.drop_field(xs, T.AgentScope{}, a), T.AgentBounded{}, a), T.AgentMaximum{}, a, maximum, 0n, n19), PG.tr(P.proj(codes, F.drop_field(F.drop_field(xs, T.AgentScope{}, a), T.AgentBounded{}, a)), P.proj(codes, F.drop_field(xs, T.AgentScope{}, a)), P.proj(codes, xs), P.proj_drop_field_out(codes, F.drop_field(xs, T.AgentScope{}, a), T.AgentBounded{}, a, n21), P.proj_drop_field_out(codes, xs, T.AgentScope{}, a, n20)))

def proj_owner(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +a: Nat, owner: Maybe<&2, Nat>, +n18: {Sub.nat_member(codes, 18n) == False{} : Bool}) -> {P.proj(codes, R.agent_owner(xs, a, owner)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match owner:
    case None{}:
      {==}
    case Some{+u}:
      P.proj_set_field_out(codes, xs, T.AgentOwner{}, a, u, 0n, n18)

def link_dag(+codes: List<&2, Nat>, h: T.Fact, +a: Nat, e: {P.in_fact(codes, h) == True{} : Bool}, +n27: {Sub.nat_member(codes, 27n) == False{} : Bool}) -> {RA.keep_dag(a, h) == True{} : Bool}:
  match h:
    case T.Fact{+r, o, +w, k}:
      %Equal.sym(Bool, F.same_relation(r, T.GrantAgent{}), False{}, P.out_ne(codes, r, T.GrantAgent{}, e, n27)) : {Bool.not(_ && Nat.is_eq(w, a)) == True{} : Bool}
      {==}

def proj_dag(+codes: List<&2, Nat>, xs: List<&2, T.Fact>, +a: Nat, +n27: {Sub.nat_member(codes, 27n) == False{} : Bool}) -> {P.proj(codes, Users.drop_agent_grants(xs, a)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +w, +k} <> +t:
      P.pf_step(codes, T.Fact{r, o, w, k}, Users.drop_agent_grants(t, a), t, RA.keep_dag(a, T.Fact{r, o, w, k}), P.in_fact(codes, T.Fact{r, o, w, k}), {==}, e => link_dag(codes, T.Fact{r, o, w, k}, a, e, n27), proj_dag(codes, t, a, n27))
