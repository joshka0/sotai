import Base

def goal_if(G: Type, b: Bool) -> Type:
  match b:
    case True{}:
      Unit
    case False{}:
      G

def absurd(-G: Type, e: {True{} == False{} : Bool}) -> G:
  %e : goal_if(G, _)
  Unit{}

def absurd_ft(-G: Type, e: {False{} == True{} : Bool}) -> G:
  absurd(G, Equal.sym(Bool, False{}, True{}, e))

# Transport along an equation.
def subst(-A: Type, -a: A, -b: A, -P: A -> Type, e: {a == b : A}, p: P(a)) -> P(b):
  %e : P(_)
  p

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

def and_i(a: Bool, -b: Bool, x: {a == True{} : Bool}, y: {b == True{} : Bool}) -> {a && b == True{} : Bool}:
  match a:
    case True{}:
      y
    case False{}:
      absurd_ft({False{} && b == True{} : Bool}, x)

def or_true_l(a: Bool, -b: Bool, e: {a == True{} : Bool}) -> {a || b == True{} : Bool}:
  match a:
    case True{}:
      {==}
    case False{}:
      absurd_ft({False{} || b == True{} : Bool}, e)

def or_true_r(a: Bool, b: Bool, e: {b == True{} : Bool}) -> {a || b == True{} : Bool}:
  match a:
    case True{}:
      {==}
    case False{}:
      e

def or_cases(-G: Type, a: Bool, b: Bool, e: {a || b == True{} : Bool}, l: {a == True{} : Bool} -> G, r: {b == True{} : Bool} -> G) -> G:
  match a:
    case True{}:
      l({==})
    case False{}:
      r(e)

def not_true(x: Bool, e: {Bool.not(x) == True{} : Bool}) -> {x == False{} : Bool}:
  match x:
    case True{}:
      absurd_ft({True{} == False{} : Bool}, e)
    case False{}:
      {==}

def not_false(x: Bool, e: {x == False{} : Bool}) -> {Bool.not(x) == True{} : Bool}:
  match x:
    case True{}:
      absurd({False{} == True{} : Bool}, e)
    case False{}:
      {==}

def clash(-G: Type, t: Bool, e1: {t == True{} : Bool}, e2: {t == False{} : Bool}) -> G:
  absurd(G, Equal.trans(Bool, True{}, t, False{}, Equal.sym(Bool, t, True{}, e1), e2))

def pick_t(-A: Data, +a: A, +b: A, c: Bool, +e: {c == True{} : Bool}) -> {Bool.pick(Unit -> A, c, u => a, u => b)(Unit{}) == a : A}:
  match c:
    case True{}:
      {==}
    case False{}:
      absurd_ft({Bool.pick(Unit -> A, False{}, u => a, u => b)(Unit{}) == a : A}, e)

def pick_f(-A: Data, +a: A, +b: A, c: Bool, +e: {c == False{} : Bool}) -> {Bool.pick(Unit -> A, c, u => a, u => b)(Unit{}) == b : A}:
  match c:
    case True{}:
      absurd({Bool.pick(Unit -> A, True{}, u => a, u => b)(Unit{}) == b : A}, e)
    case False{}:
      {==}

def and_f_r(a: Bool, b: Bool, +e: {b == False{} : Bool}) -> {a && b == False{} : Bool}:
  match a:
    case True{}:
      e
    case False{}:
      {==}

def and_f_l(a: Bool, +b: Bool, +e: {a == False{} : Bool}) -> {a && b == False{} : Bool}:
  match a:
    case True{}:
      absurd({True{} && b == False{} : Bool}, e)
    case False{}:
      {==}

def empty_elim(-G: Type, e: Empty) -> G:
  match e:

def NoneTy(-A: Data, m: Maybe<&2, A>) -> Type:
  match m:
    case None{}:
      Unit
    case Some{x}:
      Empty

def none_not_some(-A: Data, -G: Type, +x: A, e: {None{} == Some{x} : Maybe<&2, A>}) -> G:
  empty_elim(G, subst(Maybe<&2, A>, None{}, Some{x}, w => NoneTy(A, w), e, Unit{}))

def some_inj(-A: Data, +x: A, +y: A, e: {Some{x} == Some{y} : Maybe<&2, A>}) -> {x == y : A}:
  Equal.cong(Maybe<&2, A>, A, w => Maybe.default(&2, A, w, x), Some{x}, Some{y}, e)

def demorgan(h: Bool, r: Bool, +e: {Bool.not(h) && r == False{} : Bool}) -> {h || Bool.not(r) == True{} : Bool}:
  match h r:
    case True{} _:
      {==}
    case False{} True{}:
      absurd({False{} == True{} : Bool}, e)
    case False{} False{}:
      {==}

def or_f_l(a: Bool, b: Bool, +e: {a || b == False{} : Bool}) -> {a == False{} : Bool}:
  match a:
    case True{}:
      absurd({True{} == False{} : Bool}, e)
    case False{}:
      {==}

def or_f_r(a: Bool, b: Bool, +e: {a || b == False{} : Bool}) -> {b == False{} : Bool}:
  match a:
    case True{}:
      absurd({b == False{} : Bool}, e)
    case False{}:
      e

def and_t_r(a: Bool, b: Bool, +h: {a == True{} : Bool}, +e: {a && b == False{} : Bool}) -> {b == False{} : Bool}:
  match a:
    case True{}:
      e
    case False{}:
      absurd_ft({b == False{} : Bool}, h)

def bpick_t(-A: Data, +a: A, +b: A, c: Bool, +e: {c == True{} : Bool}) -> {Bool.pick(A, c, a, b) == a : A}:
  match c:
    case True{}:
      {==}
    case False{}:
      absurd_ft({Bool.pick(A, False{}, a, b) == a : A}, e)

def bpick_f(-A: Data, +a: A, +b: A, c: Bool, +e: {c == False{} : Bool}) -> {Bool.pick(A, c, a, b) == b : A}:
  match c:
    case True{}:
      absurd({Bool.pick(A, True{}, a, b) == b : A}, e)
    case False{}:
      {==}

def bool_cases(-G: Type, b: Bool, yes: {b == True{} : Bool} -> G, no: {b == False{} : Bool} -> G) -> G:
  match b:
    case True{}: yes({==})
    case False{}: no({==})

def or_tail(a: Bool, +b: Bool, +ha: {a == False{} : Bool}, +h: {a || b == True{} : Bool}) -> {b == True{} : Bool}:
  match a:
    case True{}: absurd({b == True{} : Bool}, ha)
    case False{}: h
