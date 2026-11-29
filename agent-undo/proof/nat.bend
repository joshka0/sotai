import Base
import ./logic.bend as L

def eq_dec(-G: Type, a: Nat, b: Nat, yes: {Nat.is_eq(a, b) == True{} : Bool} -> G, no: {Nat.is_eq(a, b) == False{} : Bool} -> G) -> G:
  match a b:
    case 0n 0n:
      yes({==})
    case 0n 1n+bp:
      no({==})
    case 1n+ap 0n:
      no({==})
    case 1n+ap 1n+bp:
      eq_dec(G, ap, bp, yes, no)

def eq_of_is_eq(a: Nat, b: Nat, e: {Nat.is_eq(a, b) == True{} : Bool}) -> {a == b : Nat}:
  match a b:
    case 0n 0n:
      {==}
    case 0n 1n+bp:
      L.absurd_ft({0n == 1n+bp : Nat}, e)
    case 1n+ap 0n:
      L.absurd_ft({1n+ap == 0n : Nat}, e)
    case 1n+ap 1n+bp:
      %eq_of_is_eq(ap, bp, e) : {1n+ap == 1n+_ : Nat}
      {==}

def is_eq_refl(a: Nat) -> {Nat.is_eq(a, a) == True{} : Bool}:
  match a:
    case 0n:
      {==}
    case 1n+p:
      is_eq_refl(p)

def is_eq_of_eq(a: Nat, b: Nat, e: {a == b : Nat}) -> {Nat.is_eq(a, b) == True{} : Bool}:
  %e : {Nat.is_eq(a, _) == True{} : Bool}
  is_eq_refl(a)

def is_eq_sym(a: Nat, b: Nat) -> {Nat.is_eq(a, b) == Nat.is_eq(b, a) : Bool}:
  match a b:
    case 0n 0n:
      {==}
    case 0n 1n+bp:
      {==}
    case 1n+ap 0n:
      {==}
    case 1n+ap 1n+bp:
      is_eq_sym(ap, bp)

# Rewrite is_eq false: a == b gives a contradiction.

def le_zero(n: Nat) -> {Nat.is_le(0n, n) == True{} : Bool}:
  match n:
    case 0n: {==}
    case 1n+p: {==}

def le_succ(n: Nat) -> {Nat.is_le(n, 1n+n) == True{} : Bool}:
  match n:
    case 0n: {==}
    case 1n+p: le_succ(p)

def le_trans(a: Nat, b: Nat, c: Nat, +x: {Nat.is_le(a, b) == True{} : Bool}, +y: {Nat.is_le(b, c) == True{} : Bool}) -> {Nat.is_le(a, c) == True{} : Bool}:
  match a b c:
    case 0n _ 0n: {==}
    case 0n _ 1n+p: {==}
    case 1n+ap 0n _: L.absurd_ft({Nat.is_le(1n+ap, c) == True{} : Bool}, x)
    case 1n+ap 1n+bp 0n: L.absurd_ft({Nat.is_le(1n+ap, 0n) == True{} : Bool}, y)
    case 1n+ap 1n+bp 1n+cp: le_trans(ap, bp, cp, x, y)
