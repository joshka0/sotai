import Base
import ./logic.bend as L

def ge_zero(b: Nat) -> {Nat.is_ge(b, 0n) == True{} : Bool}:
  match b:
    case 0n:
      {==}
    case 1n+p:
      {==}

def ge_max_l(a: Nat, +b: Nat, +k: Nat, e: {Nat.is_ge(a, k) == True{} : Bool}) -> {Nat.is_ge(Nat.max(a, b), k) == True{} : Bool}:
  match a b k:
    case 0n _ 0n:
      ge_zero(b)
    case 0n _ 1n+kp:
      L.absurd_ft({Nat.is_ge(Nat.max(0n, b), 1n+kp) == True{} : Bool}, e)
    case 1n+ap 0n _:
      e
    case 1n+ap 1n+bp 0n:
      {==}
    case 1n+ap 1n+bp 1n+kp:
      ge_max_l(ap, bp, kp, e)

# A role that compares below manager after max cannot equal manager.
def eq4_of_max(p: Nat, +x: Nat, e: {Nat.is_ge(Nat.max(p, x), 4n) == False{} : Bool}) -> {Nat.is_eq(p, 4n) == False{} : Bool}:
  match p:
    case 0n:
      {==}
    case 1n+a:
      match a:
        case 0n:
          {==}
        case 1n+b:
          match b:
            case 0n:
              {==}
            case 1n+c:
              match c:
                case 0n:
                  {==}
                case 1n+d:
                  match d:
                    case 0n:
                      L.clash({Nat.is_eq(4n, 4n) == False{} : Bool}, Nat.is_ge(Nat.max(4n, x), 4n), ge_max_l(4n, x, 4n, {==}), e)
                    case 1n+f:
                      {==}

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

def cmp_lt_of_ge(c: Cmp, e: {Cmp.is_ge(c) == True{} : Bool}) -> {Cmp.is_lt(c) == False{} : Bool}:
  match c:
    case LT{}:
      L.absurd_ft({Cmp.is_lt(LT{}) == False{} : Bool}, e)
    case EQ{}:
      {==}
    case GT{}:
      {==}

def cmp_ge_of_lt(c: Cmp, e: {Cmp.is_lt(c) == True{} : Bool}) -> {Cmp.is_ge(c) == False{} : Bool}:
  match c:
    case LT{}:
      {==}
    case EQ{}:
      L.absurd_ft({Cmp.is_ge(EQ{}) == False{} : Bool}, e)
    case GT{}:
      L.absurd_ft({Cmp.is_ge(GT{}) == False{} : Bool}, e)

def eq_false_of_ne(c: Cmp, e: {Bool.not(Cmp.is_eq(c)) == True{} : Bool}) -> {Cmp.is_eq(c) == False{} : Bool}:
  match c:
    case LT{}:
      {==}
    case EQ{}:
      L.absurd_ft({Cmp.is_eq(EQ{}) == False{} : Bool}, e)
    case GT{}:
      {==}

def ge_max_r(+a: Nat, b: Nat, +k: Nat, e: {Nat.is_ge(b, k) == True{} : Bool}) -> {Nat.is_ge(Nat.max(a, b), k) == True{} : Bool}:
  match a b k:
    case 0n _ _:
      e
    case 1n+ap 0n 0n:
      {==}
    case 1n+ap 0n 1n+kp:
      L.absurd_ft({Nat.is_ge(Nat.max(1n+ap, 0n), 1n+kp) == True{} : Bool}, e)
    case 1n+ap 1n+bp 0n:
      {==}
    case 1n+ap 1n+bp 1n+kp:
      ge_max_r(ap, bp, kp, e)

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

def ge_split_l(n: Nat, a: Nat, b: Nat, e: {Nat.is_ge(n, Nat.max(a, b)) == True{} : Bool}) -> {Nat.is_ge(n, a) == True{} : Bool}:
  match n a b:
    case _ 0n _:
      ge_zero(n)
    case 0n 1n+ap 0n:
      L.absurd_ft({Nat.is_ge(0n, 1n+ap) == True{} : Bool}, e)
    case 0n 1n+ap 1n+bp:
      L.absurd_ft({Nat.is_ge(0n, 1n+ap) == True{} : Bool}, e)
    case 1n+np 1n+ap 0n:
      e
    case 1n+np 1n+ap 1n+bp:
      ge_split_l(np, ap, bp, e)

def ge_split_r(n: Nat, a: Nat, b: Nat, e: {Nat.is_ge(n, Nat.max(a, b)) == True{} : Bool}) -> {Nat.is_ge(n, b) == True{} : Bool}:
  match n a b:
    case _ _ 0n:
      ge_zero(n)
    case 0n 0n 1n+bp:
      L.absurd_ft({Nat.is_ge(0n, 1n+bp) == True{} : Bool}, e)
    case 0n 1n+ap 1n+bp:
      L.absurd_ft({Nat.is_ge(0n, 1n+bp) == True{} : Bool}, e)
    case 1n+np 0n 1n+bp:
      e
    case 1n+np 1n+ap 1n+bp:
      ge_split_r(np, ap, bp, e)

def ne_of_ge_succ(o: Nat, n: Nat, e: {Nat.is_ge(n, 1n+o) == True{} : Bool}) -> {Nat.is_eq(o, n) == False{} : Bool}:
  match o n:
    case 0n 0n:
      L.absurd_ft({Nat.is_eq(0n, 0n) == False{} : Bool}, e)
    case 0n 1n+np:
      {==}
    case 1n+op 0n:
      {==}
    case 1n+op 1n+np:
      ne_of_ge_succ(op, np, e)

def ge_trans(a: Nat, b: Nat, c: Nat, e1: {Nat.is_ge(a, b) == True{} : Bool}, e2: {Nat.is_ge(b, c) == True{} : Bool}) -> {Nat.is_ge(a, c) == True{} : Bool}:
  match a b c:
    case _ _ 0n:
      ge_zero(a)
    case _ 0n 1n+cp:
      L.absurd_ft({Nat.is_ge(a, 1n+cp) == True{} : Bool}, e2)
    case 0n 1n+bp 1n+cp:
      L.absurd_ft({Nat.is_ge(0n, 1n+cp) == True{} : Bool}, e1)
    case 1n+ap 1n+bp 1n+cp:
      ge_trans(ap, bp, cp, e1, e2)
