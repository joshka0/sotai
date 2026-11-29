import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ./logic.bend as L
import ./facts-lib.bend as FL

def comb(a: Bool, b: Bool, c: Bool, d: Bool, ea: {a == True{} : Bool}, ec: {c == True{} : Bool}, ebd: {b && d == True{} : Bool}) -> {(a && b) && (c && d) == True{} : Bool}:
  match a b c d:
    case True{} True{} True{} True{}:
      {==}
    case True{} True{} True{} False{}:
      L.absurd_ft({False{} == True{} : Bool}, ebd)
    case True{} True{} False{} _:
      L.absurd_ft({False{} == True{} : Bool}, ec)
    case True{} False{} _ _:
      L.absurd_ft({False{} == True{} : Bool}, ebd)
    case False{} _ _ _:
      L.absurd_ft({False{} == True{} : Bool}, ea)

def Ox_assoc(a: Bool, b: Bool, -c: Bool, e: {a && b && c == True{} : Bool}) -> {a && (b && c) == True{} : Bool}:
  match a b:
    case True{} True{}:
      e
    case True{} False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case False{} _:
      L.absurd_ft({False{} == True{} : Bool}, e)

def has_app_l(A: List<&2, T.Fact>, -B: List<&2, T.Fact>, +x: T.Fact, e: {F.has(A, x) == True{} : Bool}) -> {F.has(List.append(&2, T.Fact, A, B), x) == True{} : Bool}:
  match A:
    case Nil{}:
      L.absurd_ft({F.has(B, x) == True{} : Bool}, e)
    case +h <> +t:
      FL.or_elim(F.fact_eq(h, x), F.has(t, x), {F.has(h <> List.append(&2, T.Fact, t, B), x) == True{} : Bool}, e, he => L.or_true_l(F.fact_eq(h, x), F.has(List.append(&2, T.Fact, t, B), x), he), hr => L.or_true_r2(F.fact_eq(h, x), F.has(List.append(&2, T.Fact, t, B), x), has_app_l(t, B, x, hr)))

def has_app_r(A: List<&2, T.Fact>, -B: List<&2, T.Fact>, +x: T.Fact, e: {F.has(B, x) == True{} : Bool}) -> {F.has(List.append(&2, T.Fact, A, B), x) == True{} : Bool}:
  match A:
    case Nil{}:
      e
    case +h <> +t:
      L.or_true_r2(F.fact_eq(h, x), F.has(List.append(&2, T.Fact, t, B), x), has_app_r(t, B, x, e))

