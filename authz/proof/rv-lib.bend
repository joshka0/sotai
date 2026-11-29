import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./admin-facts.bend as AF
import ./ni-lib2.bend as NL2

# An agent grant names an agent without a revocation fact in L.
def rok(+L0: List<&2, T.Fact>, h: T.Fact) -> Bool:
  match h:
    case T.Fact{r, o, u, v}:
      Bool.not(F.same_relation(r, T.GrantAgent{})) || Bool.not(F.has(L0, T.Fact{T.AgentRevoked{}, u, 0n, 0n}))

def rv(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>) -> Bool:
  match scan:
    case Nil{}:
      True{}
    case +h <> t:
      rok(L0, h) && rv(t, L0)

def rv_fp(+L0: List<&2, T.Fact>, +h: T.Fact, -D: List<&2, T.Fact>, K: Bool, eh: {rok(L0, h) == True{} : Bool}, ed: {rv(D, L0) == True{} : Bool}) -> {rv(List.filter.put(T.Fact, h, D, K), L0) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(rok(L0, h), rv(D, L0), eh, ed)
    case False{}:
      ed

def rok_L(+cs: List<&2, Nat>, +L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, h: T.Fact, +n22: {Sub.nat_member(cs, 22n) == True{} : Bool}, fr: {P.proj(cs, L1) == P.proj(cs, L2) : List<&2, T.Fact>}) -> {rok(L1, h) == rok(L2, h) : Bool}:
  match h:
    case T.Fact{+r, +o, +u, +v}:
      %Equal.sym(Bool, F.has(L1, T.Fact{T.AgentRevoked{}, u, 0n, 0n}), F.has(L2, T.Fact{T.AgentRevoked{}, u, 0n, 0n}), AF.has_tr(cs, L2, L1, T.Fact{T.AgentRevoked{}, u, 0n, 0n}, fr, n22)) : {Bool.not(F.same_relation(r, T.GrantAgent{})) || Bool.not(_) == rok(L2, T.Fact{r, o, u, v}) : Bool}
      {==}

# Only revocation facts of L matter.
def rv_L(+cs: List<&2, Nat>, scan: List<&2, T.Fact>, +L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, +n22: {Sub.nat_member(cs, 22n) == True{} : Bool}, +fr: {P.proj(cs, L1) == P.proj(cs, L2) : List<&2, T.Fact>}, e: {rv(scan, L2) == True{} : Bool}) -> {rv(scan, L1) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      %Equal.sym(Bool, rok(L1, h), rok(L2, h), rok_L(cs, L1, L2, h, n22, fr)) : {_ && rv(t, L1) == True{} : Bool}
      Ox.and_true(rok(L2, h), rv(t, L1), L.and_l(rok(L2, h), rv(t, L2), e2), rv_L(cs, t, L1, L2, n22, fr, L.and_r(rok(L2, h), rv(t, L2), e2)))
