import Base

def goal_if(G: Type, b: Bool) -> Type:
  match b:
    case True{}:
      Unit
    case False{}:
      G

# A True/False clash proves anything.
def absurd(-G: Type, e: {True{} == False{} : Bool}) -> G:
  %e : goal_if(G, _)
  Unit{}

def absurd_ft(-G: Type, e: {False{} == True{} : Bool}) -> G:
  absurd(G, Equal.sym(Bool, False{}, True{}, e))

def and_l(a: Bool, -b: Bool, e: {a && b == True{} : Bool}) -> {a == True{} : Bool}:
  match a:
    case True{}:
      {==}
    case False{}:
      absurd_ft({False{} == True{} : Bool}, e)

def and_r(a: Bool, -b: Bool, e: {a && b == True{} : Bool}) -> {b == True{} : Bool}:
  match a:
    case True{}:
      e
    case False{}:
      absurd_ft({b == True{} : Bool}, e)

def and_false_r(a: Bool, -b: Bool, e: {b == False{} : Bool}) -> {a && b == False{} : Bool}:
  match a:
    case True{}:
      e
    case False{}:
      {==}

def not_false(-a: Bool, e: {a == False{} : Bool}) -> {Bool.not(a) == True{} : Bool}:
  %Equal.sym(Bool, a, False{}, e) : {Bool.not(_) == True{} : Bool}
  {==}

def or_true_l(a: Bool, -b: Bool, e: {a == True{} : Bool}) -> {a || b == True{} : Bool}:
  match a:
    case True{}:
      {==}
    case False{}:
      absurd_ft({False{} || b == True{} : Bool}, e)


def dup(-A: Type, -a: A, -b: A, e: {a == b : A}) -> {a == b : A} & {a == b : A}:
  %e : {a == _ : A} & {a == _ : A}
  ({==}, {==})

def and_false_l(-a: Bool, -b: Bool, e: {a == False{} : Bool}) -> {a && b == False{} : Bool}:
  %Equal.sym(Bool, a, False{}, e) : {_ && b == False{} : Bool}
  {==}

def clash(-G: Type, -t: Bool, e1: {t == True{} : Bool}, e2: {t == False{} : Bool}) -> G:
  absurd(G, Equal.trans(Bool, True{}, t, False{}, Equal.sym(Bool, t, True{}, e1), e2))

def or_true_r(a: Bool) -> {a || True{} == True{} : Bool}:
  match a:
    case True{}:
      {==}
    case False{}:
      {==}

def or_false_r(+a: Bool, b: Bool, e: {a || b == False{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case False{}:
      {==}
    case True{}:
      clash({True{} == False{} : Bool}, a || True{}, or_true_r(a), e)

def or_true_r2(a: Bool, -b: Bool, e: {b == True{} : Bool}) -> {a || b == True{} : Bool}:
  match a:
    case True{}:
      {==}
    case False{}:
      e

def impl_intro(p: Bool, -q: Bool, f: {p == True{} : Bool} -> {q == True{} : Bool}) -> {Bool.not(p) || q == True{} : Bool}:
  match p:
    case True{}:
      f({==})
    case False{}:
      {==}

def and_true_id(x: Bool, -y: Bool, e: {x || y == True{} : Bool}) -> {(x && True{}) || y == True{} : Bool}:
  match x:
    case True{}:
      {==}
    case False{}:
      e

def not_true(x: Bool, e: {Bool.not(x) == True{} : Bool}) -> {x == False{} : Bool}:
  match x:
    case True{}:
      absurd_ft({True{} == False{} : Bool}, e)
    case False{}:
      {==}

def imp_not(p: Bool, -q: Bool, f: {p == True{} : Bool} -> {q == False{} : Bool}) -> {Bool.not(p) || Bool.not(q) == True{} : Bool}:
  match p:
    case True{}:
      not_false(q, f({==}))
    case False{}:
      {==}

def or_false_l(a: Bool, -b: Bool, e: {a || b == False{} : Bool}) -> {a == False{} : Bool}:
  match a:
    case True{}:
      absurd({True{} == False{} : Bool}, e)
    case False{}:
      {==}

def not_true_t(x: Bool, e: {Bool.not(x) == False{} : Bool}) -> {x == True{} : Bool}:
  match x:
    case True{}:
      {==}
    case False{}:
      absurd({False{} == True{} : Bool}, e)
