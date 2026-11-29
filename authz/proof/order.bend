import Base
import ./logic.bend as L
import ./nat.bend as N

def le_refl(a: Nat) -> {Nat.is_le(a, a) == True{} : Bool}:
  match a:
    case 0n:
      {==}
    case 1n+p:
      le_refl(p)

def le_zero(k: Nat) -> {Nat.is_le(0n, k) == True{} : Bool}:
  match k:
    case 0n:
      {==}
    case 1n+p:
      {==}

def le_trans(a: Nat, b: Nat, c: Nat, e1: {Nat.is_le(a, b) == True{} : Bool}, e2: {Nat.is_le(b, c) == True{} : Bool}) -> {Nat.is_le(a, c) == True{} : Bool}:
  match a b c:
    case 0n _ _:
      le_zero(c)
    case 1n+ap 0n _:
      L.absurd_ft({Nat.is_le(1n+ap, c) == True{} : Bool}, e1)
    case 1n+ap 1n+bp 0n:
      L.absurd_ft({Nat.is_le(1n+ap, 0n) == True{} : Bool}, e2)
    case 1n+ap 1n+bp 1n+cp:
      le_trans(ap, bp, cp, e1, e2)

def le_max_l(a: Nat, b: Nat) -> {Nat.is_le(a, Nat.max(a, b)) == True{} : Bool}:
  match a b:
    case 0n _:
      le_zero(b)
    case 1n+ap 0n:
      le_refl(ap)
    case 1n+ap 1n+bp:
      le_max_l(ap, bp)

def le_max_r(a: Nat, b: Nat) -> {Nat.is_le(b, Nat.max(a, b)) == True{} : Bool}:
  match a b:
    case 0n _:
      le_refl(b)
    case 1n+ap 0n:
      {==}
    case 1n+ap 1n+bp:
      le_max_r(ap, bp)

def max_le(a: Nat, b: Nat, k: Nat, ea: {Nat.is_le(a, k) == True{} : Bool}, eb: {Nat.is_le(b, k) == True{} : Bool}) -> {Nat.is_le(Nat.max(a, b), k) == True{} : Bool}:
  match a b k:
    case 0n _ _:
      eb
    case 1n+ap 0n _:
      ea
    case 1n+ap 1n+bp 0n:
      L.absurd_ft({Nat.is_le(Nat.max(1n+ap, 1n+bp), 0n) == True{} : Bool}, ea)
    case 1n+ap 1n+bp 1n+kp:
      max_le(ap, bp, kp, ea, eb)

def min_le_l(a: Nat, b: Nat) -> {Nat.is_le(Nat.min(a, b), a) == True{} : Bool}:
  match a b:
    case 0n _:
      {==}
    case 1n+ap 0n:
      {==}
    case 1n+ap 1n+bp:
      min_le_l(ap, bp)

def min_le_r(a: Nat, b: Nat) -> {Nat.is_le(Nat.min(a, b), b) == True{} : Bool}:
  match a b:
    case 0n _:
      le_zero(b)
    case 1n+ap 0n:
      {==}
    case 1n+ap 1n+bp:
      min_le_r(ap, bp)

def max_mono(+a: Nat, +b: Nat, +c: Nat, +d: Nat, e1: {Nat.is_le(a, c) == True{} : Bool}, e2: {Nat.is_le(b, d) == True{} : Bool}) -> {Nat.is_le(Nat.max(a, b), Nat.max(c, d)) == True{} : Bool}:
  max_le(a, b, Nat.max(c, d), le_trans(a, c, Nat.max(c, d), e1, le_max_l(c, d)), le_trans(b, d, Nat.max(c, d), e2, le_max_r(c, d)))

def pick_le(b: Bool, -x: Nat, +k: Nat, e: {Nat.is_le(x, k) == True{} : Bool}) -> {Nat.is_le(Bool.pick(Nat, b, x, 0n), k) == True{} : Bool}:
  match b:
    case True{}:
      e
    case False{}:
      le_zero(k)

def ge_min_l(a: Nat, b: Nat, k: Nat, e: {Nat.is_ge(Nat.min(a, b), k) == True{} : Bool}) -> {Nat.is_ge(a, k) == True{} : Bool}:
  match a b k:
    case 0n _ 0n:
      {==}
    case 0n _ 1n+kp:
      L.absurd_ft({Nat.is_ge(0n, 1n+kp) == True{} : Bool}, e)
    case 1n+ap _ 0n:
      {==}
    case 1n+ap 0n 1n+kp:
      L.absurd_ft({Nat.is_ge(1n+ap, 1n+kp) == True{} : Bool}, e)
    case 1n+ap 1n+bp 1n+kp:
      ge_min_l(ap, bp, kp, e)

# A role at least editor after a max with a viewer-level part comes from the left.
def ge3_max_small(x: Nat, b: Bool, e: {Nat.is_ge(Nat.max(x, Bool.pick(Nat, b, 1n, 0n)), 3n) == True{} : Bool}) -> {Nat.is_ge(x, 3n) == True{} : Bool}:
  match x:
    case 0n:
      match b:
        case True{}:
          L.absurd_ft({Nat.is_ge(0n, 3n) == True{} : Bool}, e)
        case False{}:
          L.absurd_ft({Nat.is_ge(0n, 3n) == True{} : Bool}, e)
    case 1n+y:
      match y:
        case 0n:
          match b:
            case True{}:
              L.absurd_ft({Nat.is_ge(1n, 3n) == True{} : Bool}, e)
            case False{}:
              L.absurd_ft({Nat.is_ge(1n, 3n) == True{} : Bool}, e)
        case 1n+z:
          match z:
            case 0n:
              match b:
                case True{}:
                  L.absurd_ft({Nat.is_ge(2n, 3n) == True{} : Bool}, e)
                case False{}:
                  L.absurd_ft({Nat.is_ge(2n, 3n) == True{} : Bool}, e)
            case 1n+w:
              N.ge_zero(w)
