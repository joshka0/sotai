import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./has.bend as H
import ./ts-lib.bend as TS

# Scope and ceiling facts name an agent that has an owner or a revocation marker.
def AFC() -> List<&2, Nat>:
  [19n, 20n, 21n]

def AGC() -> List<&2, Nat>:
  [18n, 19n, 20n, 21n, 22n]

def reg(+L0: List<&2, T.Fact>, +o: Nat) -> Bool:
  F.exists(F.field(L0, T.AgentOwner{}, o)) || F.flag(L0, T.AgentRevoked{}, o)

def afok(+L0: List<&2, T.Fact>, h: T.Fact) -> Bool:
  match h:
    case T.Fact{+r, +o, s, v}:
      Bool.not(Sub.nat_member(AFC(), F.relation_code(r))) || reg(L0, o)

def af(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>) -> Bool:
  match scan:
    case Nil{}:
      True{}
    case +h <> t:
      afok(L0, h) && af(t, L0)

def AF(+xs: List<&2, T.Fact>) -> Bool:
  af(xs, xs)

def af_fp(+L0: List<&2, T.Fact>, +h: T.Fact, -D: List<&2, T.Fact>, K: Bool, eh: {afok(L0, h) == True{} : Bool}, ed: {af(D, L0) == True{} : Bool}) -> {af(List.filter.put(T.Fact, h, D, K), L0) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(afok(L0, h), af(D, L0), eh, ed)
    case False{}:
      ed

def af_rm(xs: List<&2, T.Fact>, +g: T.Fact, +L0: List<&2, T.Fact>, e: {af(xs, L0) == True{} : Bool}) -> {af(F.remove(xs, g), L0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      af_fp(L0, h, F.remove(t, g), Bool.not(F.fact_eq(h, g)), L.and_l(afok(L0, h), af(t, L0), e2), af_rm(t, g, L0, L.and_r(afok(L0, h), af(t, L0), e2)))

def af_df(xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +L0: List<&2, T.Fact>, e: {af(xs, L0) == True{} : Bool}) -> {af(F.drop_field(xs, rel, id), L0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      af_fp(L0, T.Fact{r, o, s, v}, F.drop_field(t, rel, id), Bool.not(F.same_relation(r, rel) && Nat.is_eq(o, id)), L.and_l(afok(L0, T.Fact{r, o, s, v}), af(t, L0), e2), af_df(t, rel, id, L0, L.and_r(afok(L0, T.Fact{r, o, s, v}), af(t, L0), e2)))

def af_put(+xs: List<&2, T.Fact>, +f: T.Fact, +L0: List<&2, T.Fact>, ef: {afok(L0, f) == True{} : Bool}, +e: {af(xs, L0) == True{} : Bool}) -> {af(F.put(xs, f), L0) == True{} : Bool}:
  Ox.and_true(afok(L0, f), af(F.remove(xs, f), L0), ef, af_rm(xs, f, L0, e))

def hp(+cs: List<&2, Nat>, +L0: List<&2, T.Fact>, +o: Nat, in22: {Sub.nat_member(cs, 22n) == True{} : Bool}) -> {F.has(L0, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) == F.has(P.proj(cs, L0), T.Fact{T.AgentRevoked{}, o, 0n, 0n}) : Bool}:
  %Equal.sym(Bool, F.has(P.proj(cs, L0), T.Fact{T.AgentRevoked{}, o, 0n, 0n}), F.has(L0, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) && P.in_fact(cs, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), P.has_proj(cs, L0, T.Fact{T.AgentRevoked{}, o, 0n, 0n})) : {F.has(L0, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) == _ : Bool}
  %Equal.sym(Bool, Sub.nat_member(cs, 22n), True{}, in22) : {F.has(L0, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) == F.has(L0, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) && _ : Bool}
  Equal.sym(Bool, F.has(L0, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) && True{}, F.has(L0, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), H.andt(F.has(L0, T.Fact{T.AgentRevoked{}, o, 0n, 0n})))

# Registration reads only owner and revocation facts.
def reg_L(+cs: List<&2, Nat>, +L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, +o: Nat, +in18: {Sub.nat_member(cs, 18n) == True{} : Bool}, +in22: {Sub.nat_member(cs, 22n) == True{} : Bool}, fr: {P.proj(cs, L1) == P.proj(cs, L2) : List<&2, T.Fact>}) -> {reg(L1, o) == reg(L2, o) : Bool}:
  +fr2 = fr
  %TS.field_proj(cs, L1, T.AgentOwner{}, o, in18) : {F.exists(_) || F.has(L1, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) == reg(L2, o) : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(cs, L1), P.proj(cs, L2), fr2) : {F.exists(F.field(_, T.AgentOwner{}, o)) || F.has(L1, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) == reg(L2, o) : Bool}
  %Equal.sym(Maybe<&2, Nat>, F.field(P.proj(cs, L2), T.AgentOwner{}, o), F.field(L2, T.AgentOwner{}, o), TS.field_proj(cs, L2, T.AgentOwner{}, o, in18)) : {F.exists(_) || F.has(L1, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) == reg(L2, o) : Bool}
  %Equal.sym(Bool, F.has(L1, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), F.has(P.proj(cs, L1), T.Fact{T.AgentRevoked{}, o, 0n, 0n}), hp(cs, L1, o, in22)) : {F.exists(F.field(L2, T.AgentOwner{}, o)) || _ == reg(L2, o) : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(cs, L1), P.proj(cs, L2), fr2) : {F.exists(F.field(L2, T.AgentOwner{}, o)) || F.has(_, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) == reg(L2, o) : Bool}
  %hp(cs, L2, o, in22) : {F.exists(F.field(L2, T.AgentOwner{}, o)) || _ == reg(L2, o) : Bool}
  {==}
