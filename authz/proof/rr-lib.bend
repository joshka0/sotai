import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./has.bend as H
import ./proj.bend as P
import ./admin-facts.bend as AF
import ./ni-lib2.bend as NL2
import ./ts-frame.bend as TF

# A restriction origin names a resource that L restricts.
def rrok(+L0: List<&2, T.Fact>, h: T.Fact) -> Bool:
  match h:
    case T.Fact{r, o, u, v}:
      Bool.not(F.same_relation(r, T.RestrictGrant{})) || F.has(L0, T.Fact{T.Restricted{}, o, 0n, 0n})

def rr(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>) -> Bool:
  match scan:
    case Nil{}:
      True{}
    case +h <> t:
      rrok(L0, h) && rr(t, L0)

def rr_fp(+L0: List<&2, T.Fact>, +h: T.Fact, -D: List<&2, T.Fact>, K: Bool, eh: {rrok(L0, h) == True{} : Bool}, ed: {rr(D, L0) == True{} : Bool}) -> {rr(List.filter.put(T.Fact, h, D, K), L0) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(rrok(L0, h), rr(D, L0), eh, ed)
    case False{}:
      ed

def rr_fp2(+L0: List<&2, T.Fact>, +h: T.Fact, -D: List<&2, T.Fact>, K: Bool, eh: {K == True{} : Bool} -> {rrok(L0, h) == True{} : Bool}, ed: {rr(D, L0) == True{} : Bool}) -> {rr(List.filter.put(T.Fact, h, D, K), L0) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(rrok(L0, h), rr(D, L0), eh({==}), ed)
    case False{}:
      ed

def ok_L(+cs: List<&2, Nat>, +L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, h: T.Fact, +n16: {Sub.nat_member(cs, 16n) == True{} : Bool}, fr: {P.proj(cs, L1) == P.proj(cs, L2) : List<&2, T.Fact>}) -> {rrok(L1, h) == rrok(L2, h) : Bool}:
  match h:
    case T.Fact{+r, +o, +u, +v}:
      %Equal.sym(Bool, F.has(L1, T.Fact{T.Restricted{}, o, 0n, 0n}), F.has(L2, T.Fact{T.Restricted{}, o, 0n, 0n}), AF.has_tr(cs, L2, L1, T.Fact{T.Restricted{}, o, 0n, 0n}, fr, n16)) : {Bool.not(F.same_relation(r, T.RestrictGrant{})) || _ == rrok(L2, T.Fact{r, o, u, v}) : Bool}
      {==}

# Only restriction facts of L matter.
def rr_L(+cs: List<&2, Nat>, scan: List<&2, T.Fact>, +L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, +n16: {Sub.nat_member(cs, 16n) == True{} : Bool}, +fr: {P.proj(cs, L1) == P.proj(cs, L2) : List<&2, T.Fact>}, e: {rr(scan, L2) == True{} : Bool}) -> {rr(scan, L1) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      %Equal.sym(Bool, rrok(L1, h), rrok(L2, h), ok_L(cs, L1, L2, h, n16, fr)) : {_ && rr(t, L1) == True{} : Bool}
      Ox.and_true(rrok(L2, h), rr(t, L1), L.and_l(rrok(L2, h), rr(t, L2), e2), rr_L(cs, t, L1, L2, n16, fr, L.and_r(rrok(L2, h), rr(t, L2), e2)))

def om1(a: Bool, b: Bool, -c: Bool, e: {a || b == True{} : Bool}, f: {b == True{} : Bool} -> {c == True{} : Bool}) -> {a || c == True{} : Bool}:
  match a b:
    case True{} _:
      {==}
    case False{} True{}:
      f({==})
    case False{} False{}:
      L.absurd_ft({False{} || c == True{} : Bool}, e)

def om_put(+IN: Bool, +L0: List<&2, T.Fact>, +f: T.Fact, +o: Nat, e: {Bool.not(IN) || F.has(L0, T.Fact{T.Restricted{}, o, 0n, 0n}) == True{} : Bool}) -> {Bool.not(IN) || F.has(F.put(L0, f), T.Fact{T.Restricted{}, o, 0n, 0n}) == True{} : Bool}:
  om1(Bool.not(IN), F.has(L0, T.Fact{T.Restricted{}, o, 0n, 0n}), F.has(F.put(L0, f), T.Fact{T.Restricted{}, o, 0n, 0n}), e, x => H.put_mono(L0, f, T.Fact{T.Restricted{}, o, 0n, 0n}, x))

# Adding facts to L keeps every restriction.
def rr_Lput(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +f: T.Fact, e: {rr(scan, L0) == True{} : Bool}) -> {rr(scan, F.put(L0, f)) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      Ox.and_true(rrok(F.put(L0, f), T.Fact{r, o, u, v}), rr(t, F.put(L0, f)), om_put(F.same_relation(r, T.RestrictGrant{}), L0, f, o, L.and_l(rrok(L0, T.Fact{r, o, u, v}), rr(t, L0), e2)), rr_Lput(t, L0, f, L.and_r(rrok(L0, T.Fact{r, o, u, v}), rr(t, L0), e2)))
