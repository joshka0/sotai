import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./lm-gw.bend as LG

# Grants, restriction origins and user flags name a known user.
def UKC() -> List<&2, Nat>:
  [14n, 28n, 30n, 32n, 33n]

def who(+r: T.Relation, +o: Nat, +s: Nat) -> Nat:
  Bool.pick(Nat, Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 28n), s, o)

def uok(+L0: List<&2, T.Fact>, h: T.Fact) -> Bool:
  match h:
    case T.Fact{+r, +o, +s, v}:
      Bool.not(Sub.nat_member(UKC(), F.relation_code(r))) || F.flag(L0, T.KnownUser{}, who(r, o, s))

def uk(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>) -> Bool:
  match scan:
    case Nil{}:
      True{}
    case +h <> t:
      uok(L0, h) && uk(t, L0)

def UK(+xs: List<&2, T.Fact>) -> Bool:
  uk(xs, xs)

def uk_fp(+L0: List<&2, T.Fact>, +h: T.Fact, -D: List<&2, T.Fact>, K: Bool, eh: {uok(L0, h) == True{} : Bool}, ed: {uk(D, L0) == True{} : Bool}) -> {uk(List.filter.put(T.Fact, h, D, K), L0) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(uok(L0, h), uk(D, L0), eh, ed)
    case False{}:
      ed

def uk_rm(xs: List<&2, T.Fact>, +g: T.Fact, +L0: List<&2, T.Fact>, e: {uk(xs, L0) == True{} : Bool}) -> {uk(F.remove(xs, g), L0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      uk_fp(L0, h, F.remove(t, g), Bool.not(F.fact_eq(h, g)), L.and_l(uok(L0, h), uk(t, L0), e2), uk_rm(t, g, L0, L.and_r(uok(L0, h), uk(t, L0), e2)))

def uk_put(+xs: List<&2, T.Fact>, +f: T.Fact, +L0: List<&2, T.Fact>, ef: {uok(L0, f) == True{} : Bool}, +e: {uk(xs, L0) == True{} : Bool}) -> {uk(F.put(xs, f), L0) == True{} : Bool}:
  Ox.and_true(uok(L0, f), uk(F.remove(xs, f), L0), ef, uk_rm(xs, f, L0, e))

def uk_df(xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +L0: List<&2, T.Fact>, e: {uk(xs, L0) == True{} : Bool}) -> {uk(F.drop_field(xs, rel, id), L0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      uk_fp(L0, T.Fact{r, o, s, v}, F.drop_field(t, rel, id), Bool.not(F.same_relation(r, rel) && Nat.is_eq(o, id)), L.and_l(uok(L0, T.Fact{r, o, s, v}), uk(t, L0), e2), uk_df(t, rel, id, L0, L.and_r(uok(L0, T.Fact{r, o, s, v}), uk(t, L0), e2)))

def uk_dk(xs: List<&2, T.Fact>, key: T.Fact, +L0: List<&2, T.Fact>, e: {uk(xs, L0) == True{} : Bool}) -> {uk(F.drop_key(xs, key), L0) == True{} : Bool}:
  match xs key:
    case Nil{} _:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t T.Fact{+r, +o, +u, +v}:
      +e2 = e
      uk_fp(L0, T.Fact{a, b, c, d}, F.drop_key(t, T.Fact{r, o, u, v}), Bool.not(F.same_relation(r, a) && Nat.is_eq(o, b) && Nat.is_eq(u, c)), L.and_l(uok(L0, T.Fact{a, b, c, d}), uk(t, L0), e2), uk_dk(t, T.Fact{r, o, u, v}, L0, L.and_r(uok(L0, T.Fact{a, b, c, d}), uk(t, L0), e2)))

def uk_pt(xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +root: Nat, +L0: List<&2, T.Fact>, e: {uk(xs, L0) == True{} : Bool}) -> {uk(M.prune_subtree(xs, ys, root), L0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      uk_fp(L0, h, M.prune_subtree(t, ys, root), M.keep_after_delete(ys, root, h), L.and_l(uok(L0, h), uk(t, L0), e2), uk_pt(t, ys, root, L0, L.and_r(uok(L0, h), uk(t, L0), e2)))

def uok_L(+L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, h: T.Fact, fr: {P.proj([0n], L1) == P.proj([0n], L2) : List<&2, T.Fact>}) -> {uok(L1, h) == uok(L2, h) : Bool}:
  match h:
    case T.Fact{+r, +o, +s, +v}:
      %Equal.sym(Bool, F.has(L1, T.Fact{T.KnownUser{}, who(r, o, s), 0n, 0n}), F.has(L2, T.Fact{T.KnownUser{}, who(r, o, s), 0n, 0n}), LG.has_eq([0n], L1, L2, T.Fact{T.KnownUser{}, who(r, o, s), 0n, 0n}, {==}, fr)) : {Bool.not(Sub.nat_member(UKC(), F.relation_code(r))) || _ == uok(L2, T.Fact{r, o, s, v}) : Bool}
      {==}

# Only known-user facts of L matter.
def uk_L(scan: List<&2, T.Fact>, +L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, +fr: {P.proj([0n], L1) == P.proj([0n], L2) : List<&2, T.Fact>}, e: {uk(scan, L2) == True{} : Bool}) -> {uk(scan, L1) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      %Equal.sym(Bool, uok(L1, h), uok(L2, h), uok_L(L1, L2, h, fr)) : {_ && uk(t, L1) == True{} : Bool}
      Ox.and_true(uok(L2, h), uk(t, L1), L.and_l(uok(L2, h), uk(t, L2), e2), uk_L(t, L1, L2, fr, L.and_r(uok(L2, h), uk(t, L2), e2)))
