import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./nat.bend as N

def orm(a: Bool, -b: Bool, -c: Bool, e: {a || b == True{} : Bool}, f: {b == True{} : Bool} -> {c == True{} : Bool}) -> {a || c == True{} : Bool}:
  match a:
    case True{}:
      {==}
    case False{}:
      f(e)

def fs_k(K: Bool, +h: Nat, +FT: List<&2, Nat>, +t: List<&2, Nat>, +x: Nat, e: {Sub.nat_member(List.filter.put(Nat, h, FT, K), x) == True{} : Bool}, ih: {Sub.nat_member(FT, x) == True{} : Bool} -> {Sub.nat_member(t, x) == True{} : Bool}) -> {Nat.is_eq(h, x) || Sub.nat_member(t, x) == True{} : Bool}:
  match K:
    case True{}:
      orm(Nat.is_eq(h, x), Sub.nat_member(FT, x), Sub.nat_member(t, x), e, ih)
    case False{}:
      L.or_true_r2(Nat.is_eq(h, x), Sub.nat_member(t, x), ih(e))

# Fresh ids only keep listed ids.
def fi_sub(ids: List<&2, Nat>, +S: List<&2, Nat>, +x: Nat, e: {Sub.nat_member(Sub.fresh_ids(ids, S), x) == True{} : Bool}) -> {Sub.nat_member(ids, x) == True{} : Bool}:
  match ids:
    case Nil{}:
      e
    case +h <> +t:
      fs_k(Bool.not(Sub.nat_member(S, h)), h, Sub.fresh_ids(t, h <> S), t, x, e, y => fi_sub(t, h <> S, x, y))

def rw(-P: Bool, -Q: Bool, a: Bool, ea: {a == False{} : Bool}, e: {P || (a || Q) == True{} : Bool}) -> {P || Q == True{} : Bool}:
  match a:
    case True{}:
      L.absurd({P || Q == True{} : Bool}, ea)
    case False{}:
      e

def cva(A: Bool, K: Bool, +h: Nat, +FT: List<&2, Nat>, +S: List<&2, Nat>, +t: List<&2, Nat>, +x: Nat, eA: {Nat.is_eq(h, x) == A : Bool}, eK: {Bool.not(Sub.nat_member(S, h)) == K : Bool}, e: {A || Sub.nat_member(t, x) == True{} : Bool}, ih: {Sub.nat_member(t, x) == True{} : Bool} -> {Sub.nat_member(FT, x) || (Nat.is_eq(h, x) || Sub.nat_member(S, x)) == True{} : Bool}) -> {Sub.nat_member(List.filter.put(Nat, h, FT, K), x) || Sub.nat_member(S, x) == True{} : Bool}:
  match A K:
    case True{} True{}:
      %Equal.sym(Bool, Nat.is_eq(h, x), True{}, eA) : {(_ || Sub.nat_member(FT, x)) || Sub.nat_member(S, x) == True{} : Bool}
      {==}
    case True{} False{}:
      %N.eq_of_is_eq(h, x, eA) : {Sub.nat_member(FT, _) || Sub.nat_member(S, _) == True{} : Bool}
      L.or_true_r2(Sub.nat_member(FT, h), Sub.nat_member(S, h), L.not_true_t(Sub.nat_member(S, h), eK))
    case False{} True{}:
      +eA2 = eA
      %Equal.sym(Bool, Nat.is_eq(h, x), False{}, eA2) : {(_ || Sub.nat_member(FT, x)) || Sub.nat_member(S, x) == True{} : Bool}
      rw(Sub.nat_member(FT, x), Sub.nat_member(S, x), Nat.is_eq(h, x), eA2, ih(e))
    case False{} False{}:
      rw(Sub.nat_member(FT, x), Sub.nat_member(S, x), Nat.is_eq(h, x), eA, ih(e))

# A listed id is kept by fresh ids unless it was seen.
def fi_cov(ids: List<&2, Nat>, +S: List<&2, Nat>, +x: Nat, e: {Sub.nat_member(ids, x) == True{} : Bool}) -> {Sub.nat_member(Sub.fresh_ids(ids, S), x) || Sub.nat_member(S, x) == True{} : Bool}:
  match ids:
    case Nil{}:
      L.absurd_ft({Sub.nat_member(Nil{}, x) || Sub.nat_member(S, x) == True{} : Bool}, e)
    case +h <> +t:
      cva(Nat.is_eq(h, x), Bool.not(Sub.nat_member(S, h)), h, Sub.fresh_ids(t, h <> S), S, t, x, {==}, {==}, e, y => fi_cov(t, h <> S, x, y))

def or3(a: Bool, -b: Bool, -c: Bool) -> {a || (b || c) == (a || b) || c : Bool}:
  match a:
    case True{}:
      {==}
    case False{}:
      {==}

def app_m(a: List<&2, Nat>, +b: List<&2, Nat>, +x: Nat) -> {Sub.nat_member(List.append(&2, Nat, a, b), x) == Sub.nat_member(a, x) || Sub.nat_member(b, x) : Bool}:
  match a:
    case Nil{}:
      {==}
    case +h <> +t:
      %Equal.sym(Bool, Sub.nat_member(List.append(&2, Nat, t, b), x), Sub.nat_member(t, x) || Sub.nat_member(b, x), app_m(t, b, x)) : {Nat.is_eq(h, x) || _ == (Nat.is_eq(h, x) || Sub.nat_member(t, x)) || Sub.nat_member(b, x) : Bool}
      or3(Nat.is_eq(h, x), Sub.nat_member(t, x), Sub.nat_member(b, x))
