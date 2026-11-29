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
def ne_of_false(a: Nat, e: {Nat.is_eq(a, a) == False{} : Bool}) -> {True{} == False{} : Bool}:
  Equal.trans(Bool, True{}, Nat.is_eq(a, a), False{}, Equal.sym(Bool, Nat.is_eq(a, a), True{}, is_eq_refl(a)), e)

def le_refl(a: Nat) -> {Nat.is_le(a, a) == True{} : Bool}:
  match a:
    case 0n:
      {==}
    case 1n+p:
      le_refl(p)

def le_succ(a: Nat) -> {Nat.is_le(a, 1n+a) == True{} : Bool}:
  match a:
    case 0n:
      {==}
    case 1n+p:
      le_succ(p)

def le_trans(a: Nat, b: Nat, c: Nat, x: {Nat.is_le(a, b) == True{} : Bool}, y: {Nat.is_le(b, c) == True{} : Bool}) -> {Nat.is_le(a, c) == True{} : Bool}:
  match a b c:
    case 0n _ 0n:
      {==}
    case 0n _ 1n+cp:
      {==}
    case 1n+ap 0n _:
      L.absurd_ft({Nat.is_le(1n+ap, c) == True{} : Bool}, x)
    case 1n+ap 1n+bp 0n:
      L.absurd_ft({Nat.is_le(1n+ap, 0n) == True{} : Bool}, y)
    case 1n+ap 1n+bp 1n+cp:
      le_trans(ap, bp, cp, x, y)

def not_le_succ(a: Nat) -> {Nat.is_le(1n+a, a) == False{} : Bool}:
  match a:
    case 0n:
      {==}
    case 1n+p:
      not_le_succ(p)

def le_succ_mono(a: Nat, b: Nat, x: {Nat.is_le(a, b) == True{} : Bool}) -> {Nat.is_le(1n+a, 1n+b) == True{} : Bool}:
  x

def le_zero(a: Nat) -> {Nat.is_le(0n, a) == True{} : Bool}:
  match a:
    case 0n:
      {==}
    case 1n+p:
      {==}

def pred(n: Nat) -> Nat:
  match n:
    case 0n:
      0n
    case 1n+p:
      p

def succ_inj(a: Nat, b: Nat, +e: {1n+a == 1n+b : Nat}) -> {a == b : Nat}:
  Equal.cong(Nat, Nat, n => pred(n), 1n+a, 1n+b, e)

def add_succ_r(+a: Nat, +b: Nat) -> {Nat.add(a, 1n+b) == 1n+Nat.add(a, b) : Nat}:
  match a:
    case 0n:
      {==}
    case 1n+(+p):
      %add_succ_r(p, b) : {1n+Nat.add(p, 1n+b) == 1n+_ : Nat}
      {==}

def le_add_l(+a: Nat, +b: Nat) -> {Nat.is_le(b, Nat.add(a, b)) == True{} : Bool}:
  match a:
    case 0n:
      le_refl(b)
    case 1n+(+p):
      le_trans(b, Nat.add(p, b), 1n+Nat.add(p, b), le_add_l(p, b), le_succ(Nat.add(p, b)))

def add_zero_r(+a: Nat) -> {Nat.add(a, 0n) == a : Nat}:
  match a:
    case 0n:
      {==}
    case 1n+(+p):
      %add_zero_r(p) : {1n+Nat.add(p, 0n) == 1n+_ : Nat}
      {==}
