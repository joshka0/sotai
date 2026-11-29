import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/space-directory.bend as DIR
import ../laws/support.bend as S
import ./logic.bend as L

def g4(a: Bool, b: Bool, c: Bool, d: Bool, e: {a && b && c && True{} == True{} : Bool}, hd: {d == True{} : Bool}) -> {a && b && True{} && d && c == True{} : Bool}:
  match a b c d:
    case False{} _ _ _:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case True{} False{} _ _:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case True{} True{} False{} _:
      L.absurd_ft({d && False{} == True{} : Bool}, e)
    case True{} True{} True{} False{}:
      L.absurd_ft({False{} == True{} : Bool}, hd)
    case True{} True{} True{} True{}:
      {==}

def g4r(a: Bool, b: Bool, c: Bool, d: Bool, e: {a && b && True{} && d && c == True{} : Bool}) -> {a && b && c && True{} == True{} : Bool}:
  match a b c d:
    case False{} _ _ _:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case True{} False{} _ _:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case True{} True{} False{} True{}:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case True{} True{} False{} False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case True{} True{} True{} False{}:
      {==}
    case True{} True{} True{} True{}:
      {==}

def af(a: Bool, b: Bool, -x: Bool, -G: Type, e: {a && b && False{} && x == True{} : Bool}) -> G:
  match a b:
    case True{} True{}:
      L.absurd_ft(G, e)
    case True{} False{}:
      L.absurd_ft(G, e)
    case False{} _:
      L.absurd_ft(G, e)

def af2(a: Bool, b: Bool, -x: Bool, -y: Bool, -G: Type, e: {a && b && False{} && x && y == True{} : Bool}) -> G:
  match a b:
    case True{} True{}:
      L.absurd_ft(G, e)
    case True{} False{}:
      L.absurd_ft(G, e)
    case False{} _:
      L.absurd_ft(G, e)

def mc(+xs: List<&2, T.Fact>, +space: Nat, +rel: T.Relation, +r: Nat, +who: Nat, +rank: Nat) -> Bool:
  Nat.is_eq(r, space) && Nat.is_eq(rank, T.manager()) && DIR.active_assignment(xs, T.Fact{rel, r, who, rank}) && (F.same_relation(rel, T.GrantUser{}) || F.same_relation(rel, T.GrantGroup{}))
