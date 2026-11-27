import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L

def r1(b1: Bool, -b2: Bool, -b3: Bool, -b4: Bool, e: {Nat.is_ge(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 3n) == True{} : Bool}) -> {b1 == False{} : Bool}:
  match b1:
    case True{}:
      L.absurd_ft({True{} == False{} : Bool}, e)
    case False{}:
      {==}

def k4f(b1: Bool, b2: Bool, b3: Bool, -b4: Bool, e: {Nat.is_ge(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 3n) == True{} : Bool}, eb: {Nat.is_eq(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 3n) == False{} : Bool}) -> {b3 == False{} : Bool}:
  match b1 b2 b3:
    case True{} _ _:
      L.absurd_ft({b3 == False{} : Bool}, e)
    case False{} True{} _:
      L.absurd_ft({b3 == False{} : Bool}, e)
    case False{} False{} True{}:
      L.absurd({True{} == False{} : Bool}, eb)
    case False{} False{} False{}:
      {==}
