import Base

# Boolean, comparison and string-equality lemmas for the email-trust proofs.

def bool_motive(G: Type, b: Bool) -> Type:
  match b:
    case True{}:
      G
    case False{}:
      Unit

# A False/True clash proves anything.
def absurd_ft(-G: Type, e: {False{} == True{} : Bool}) -> G:
  %e : bool_motive(G, _)
  Unit{}

def absurd_tf(-G: Type, e: {True{} == False{} : Bool}) -> G:
  absurd_ft(G, Equal.sym(Bool, True{}, False{}, e))

def cmp_motive(G: Type, c: Cmp) -> Type:
  match c:
    case EQ{}:
      G
    case LT{}:
      Unit
    case GT{}:
      Unit

def absurd_lt(-G: Type, e: {LT{} == EQ{} : Cmp}) -> G:
  %e : cmp_motive(G, _)
  Unit{}

def absurd_gt(-G: Type, e: {GT{} == EQ{} : Cmp}) -> G:
  %e : cmp_motive(G, _)
  Unit{}

def maybe_motive(G: Type, m: Maybe<&2, String>) -> Type:
  match m:
    case Some{x}:
      G
    case None{}:
      Unit

# Two booleans that imply each other are equal.
def bool_ext(x: Bool, y: Bool, f: {x == True{} : Bool} -> {y == True{} : Bool}, g: {y == True{} : Bool} -> {x == True{} : Bool}) -> {x == y : Bool}:
  match x y:
    case True{} True{}:
      {==}
    case False{} False{}:
      {==}
    case True{} False{}:
      absurd_ft({True{} == False{} : Bool}, f({==}))
    case False{} True{}:
      absurd_ft({False{} == True{} : Bool}, g({==}))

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

def and_tt(a: Bool, -b: Bool, ea: {a == True{} : Bool}, eb: {b == True{} : Bool}) -> {a && b == True{} : Bool}:
  match a:
    case True{}:
      eb
    case False{}:
      absurd_ft({False{} && b == True{} : Bool}, ea)

def and_false_l(a: Bool, -b: Bool, e: {a == False{} : Bool}) -> {a && b == False{} : Bool}:
  match a:
    case False{}:
      {==}
    case True{}:
      absurd_tf({True{} && b == False{} : Bool}, e)

def and_false_r(a: Bool, b: Bool, e: {b == False{} : Bool}) -> {a && b == False{} : Bool}:
  match a b:
    case False{} _:
      {==}
    case True{} False{}:
      {==}
    case True{} True{}:
      absurd_tf({True{} && True{} == False{} : Bool}, e)

def and_assoc(a: Bool, -b: Bool, -c: Bool) -> {a && (b && c) == (a && b) && c : Bool}:
  match a:
    case True{}:
      {==}
    case False{}:
      {==}

def not_true(a: Bool, e: {Bool.not(a) == True{} : Bool}) -> {a == False{} : Bool}:
  match a:
    case False{}:
      {==}
    case True{}:
      absurd_ft({True{} == False{} : Bool}, e)

def not_false(a: Bool, e: {a == False{} : Bool}) -> {Bool.not(a) == True{} : Bool}:
  match a:
    case False{}:
      {==}
    case True{}:
      absurd_tf({Bool.not(True{}) == True{} : Bool}, e)

# Four true conjuncts in front of s leave s.
def strip4(a: Bool, b: Bool, c: Bool, d: Bool, -s: Bool, ea: {a == True{} : Bool}, eb: {b == True{} : Bool}, ec: {c == True{} : Bool}, ed: {d == True{} : Bool}) -> {(((a && b) && c) && d) && s == s : Bool}:
  match a b c d:
    case True{} True{} True{} True{}:
      {==}
    case False{} _ _ _:
      absurd_ft({(((False{} && b) && c) && d) && s == s : Bool}, ea)
    case True{} False{} _ _:
      absurd_ft({(((True{} && False{}) && c) && d) && s == s : Bool}, eb)
    case True{} True{} False{} _:
      absurd_ft({(((True{} && True{}) && False{}) && d) && s == s : Bool}, ec)
    case True{} True{} True{} False{}:
      absurd_ft({(((True{} && True{}) && True{}) && False{}) && s == s : Bool}, ed)

# Comparisons.
def bool_cmp_refl(+b: Bool) -> {Bool.cmp(b, b) == EQ{} : Cmp}:
  match b:
    case True{}:
      {==}
    case False{}:
      {==}

def is_eq_true(c: Cmp, e: {Cmp.is_eq(c) == True{} : Bool}) -> {c == EQ{} : Cmp}:
  match c:
    case EQ{}:
      {==}
    case LT{}:
      absurd_ft({LT{} == EQ{} : Cmp}, e)
    case GT{}:
      absurd_ft({GT{} == EQ{} : Cmp}, e)

def word_cmp_refl(+n: Nat, +w: Word(n)) -> {Word.cmp(n, w, w) == EQ{} : Cmp}:
  match n:
    case 0n:
      {==}
    case 1n+p:
      match w:
        case WCon{b, t}:
          %Equal.sym(Cmp, Word.cmp(p, t, t), EQ{}, word_cmp_refl(p, t)) : {Word.cmp.fin(b, b, _) == EQ{} : Cmp}
          bool_cmp_refl(b)

def bool_cmp_eq(a: Bool, b: Bool, e: {Bool.cmp(a, b) == EQ{} : Cmp}) -> {a == b : Bool}:
  match a b:
    case True{} True{}:
      {==}
    case False{} False{}:
      {==}
    case True{} False{}:
      absurd_gt({True{} == False{} : Bool}, e)
    case False{} True{}:
      absurd_lt({False{} == True{} : Bool}, e)

def fin_c(ab: Bool, bb: Bool, c: Cmp, e: {Word.cmp.fin(ab, bb, c) == EQ{} : Cmp}) -> {c == EQ{} : Cmp}:
  match c:
    case EQ{}:
      {==}
    case LT{}:
      absurd_lt({LT{} == EQ{} : Cmp}, e)
    case GT{}:
      absurd_gt({GT{} == EQ{} : Cmp}, e)

def fin_b(ab: Bool, bb: Bool, c: Cmp, e: {Word.cmp.fin(ab, bb, c) == EQ{} : Cmp}) -> {ab == bb : Bool}:
  match c:
    case EQ{}:
      bool_cmp_eq(ab, bb, e)
    case LT{}:
      absurd_lt({ab == bb : Bool}, e)
    case GT{}:
      absurd_gt({ab == bb : Bool}, e)

def word_cmp_sound(+n: Nat, +a: Word(n), +b: Word(n), +e: {Word.cmp(n, a, b) == EQ{} : Cmp}) -> {a == b : Word(n)}:
  match n:
    case 0n:
      match a b:
        case WNil{} WNil{}:
          {==}
    case 1n+p:
      match a b:
        case WCon{ab, at} WCon{bb, bt}:
          %fin_b(ab, bb, Word.cmp(p, at, bt), e) : {WCon{ab, at} == WCon{_, bt} : Word(1n+p)}
          %word_cmp_sound(p, at, bt, fin_c(ab, bb, Word.cmp(p, at, bt), e)) : {WCon{ab, at} == WCon{ab, _} : Word(1n+p)}
          {==}

def u32_cmp_refl(+x: U32) -> {U32.cmp(x, x) == EQ{} : Cmp}:
  match x:
    case U32{w}:
      word_cmp_refl(32n, w)

def u32_cmp_sound(+x: U32, +y: U32, e: {U32.cmp(x, y) == EQ{} : Cmp}) -> {x == y : U32}:
  match x y:
    case U32{wx} U32{wy}:
      %word_cmp_sound(32n, wx, wy, e) : {U32{wx} == U32{_} : U32}
      {==}

# Strings.
def go_refl(+a: String) -> {String.order.go(a, a, EQ{}) == EQ{} : Cmp}:
  match a:
    case SNil{}:
      {==}
    case SCon{Chr{x}, t}:
      %Equal.sym(Cmp, U32.cmp(x, x), EQ{}, u32_cmp_refl(x)) : {String.order.go(t, t, _) == EQ{} : Cmp}
      go_refl(t)

def go_stuck(a: String, b: String, c: Cmp, e: {String.order.go(a, b, c) == EQ{} : Cmp}) -> {c == EQ{} : Cmp}:
  match a b c:
    case _ _ EQ{}:
      {==}
    case SNil{} SNil{} LT{}:
      absurd_lt({LT{} == EQ{} : Cmp}, e)
    case SNil{} SNil{} GT{}:
      absurd_gt({GT{} == EQ{} : Cmp}, e)
    case SNil{} SCon{Chr{y}, t2} LT{}:
      absurd_lt({LT{} == EQ{} : Cmp}, e)
    case SNil{} SCon{Chr{y}, t2} GT{}:
      absurd_gt({GT{} == EQ{} : Cmp}, e)
    case SCon{Chr{x}, t1} SNil{} LT{}:
      absurd_lt({LT{} == EQ{} : Cmp}, e)
    case SCon{Chr{x}, t1} SNil{} GT{}:
      absurd_gt({GT{} == EQ{} : Cmp}, e)
    case SCon{Chr{x}, t1} SCon{Chr{y}, t2} LT{}:
      absurd_lt({LT{} == EQ{} : Cmp}, e)
    case SCon{Chr{x}, t1} SCon{Chr{y}, t2} GT{}:
      absurd_gt({GT{} == EQ{} : Cmp}, e)

def go_rw(-t1: String, -t2: String, -c: Cmp, h: {c == EQ{} : Cmp}, e: {String.order.go(t1, t2, c) == EQ{} : Cmp}) -> {String.order.go(t1, t2, EQ{}) == EQ{} : Cmp}:
  %h : {String.order.go(t1, t2, _) == EQ{} : Cmp}
  e

def go_sound(+a: String, +b: String, +e: {String.order.go(a, b, EQ{}) == EQ{} : Cmp}) -> {a == b : String}:
  match a b:
    case SNil{} SNil{}:
      {==}
    case SNil{} SCon{Chr{y}, t2}:
      absurd_lt({SNil{} == SCon{Chr{y}, t2} : String}, e)
    case SCon{Chr{x}, t1} SNil{}:
      absurd_gt({SCon{Chr{x}, t1} == SNil{} : String}, e)
    case SCon{Chr{x}, t1} SCon{Chr{y}, t2}:
      +hc = go_stuck(t1, t2, U32.cmp(x, y), e)
      +hx = u32_cmp_sound(x, y, hc)
      ht = go_sound(t1, t2, go_rw(t1, t2, U32.cmp(x, y), hc, e))
      %hx : {SCon{Chr{x}, t1} == SCon{Chr{_}, t2} : String}
      %ht : {SCon{Chr{x}, t1} == SCon{Chr{x}, _} : String}
      {==}

def str_eq_refl(+a: String) -> {String.eq(a, a) == True{} : Bool}:
  %Equal.sym(Cmp, String.order.go(a, a, EQ{}), EQ{}, go_refl(a)) : {Cmp.is_eq(_) == True{} : Bool}
  {==}

def str_eq_sound(+a: String, +b: String, e: {String.eq(a, b) == True{} : Bool}) -> {a == b : String}:
  go_sound(a, b, is_eq_true(String.order.go(a, b, EQ{}), e))

def str_eq_flip(+a: String, +b: String, e: {String.eq(a, b) == True{} : Bool}) -> {String.eq(b, a) == True{} : Bool}:
  %str_eq_sound(a, b, e) : {String.eq(_, a) == True{} : Bool}
  str_eq_refl(a)

def str_eq_sym(+a: String, +b: String) -> {String.eq(a, b) == String.eq(b, a) : Bool}:
  bool_ext(String.eq(a, b), String.eq(b, a), e => str_eq_flip(a, b, e), e => str_eq_flip(b, a, e))

# Generated conjunction lemmas (left-associated chains).
def c6_1(x1: Bool, -x2: Bool, -x3: Bool, -x4: Bool, -x5: Bool, -x6: Bool, h: {x1 && x2 && x3 && x4 && x5 && x6 == True{} : Bool}) -> {x1 == True{} : Bool}:
  match x1:
    case True{}:
      {==}
    case False{}:
      absurd_ft({False{} == True{} : Bool}, h)

def c6_2(x1: Bool, x2: Bool, -x3: Bool, -x4: Bool, -x5: Bool, -x6: Bool, h: {x1 && x2 && x3 && x4 && x5 && x6 == True{} : Bool}) -> {x2 == True{} : Bool}:
  match x1 x2:
    case True{} True{}:
      {==}
    case False{} _:
      absurd_ft({x2 == True{} : Bool}, h)
    case True{} False{}:
      absurd_ft({False{} == True{} : Bool}, h)

def c6_3(x1: Bool, x2: Bool, x3: Bool, -x4: Bool, -x5: Bool, -x6: Bool, h: {x1 && x2 && x3 && x4 && x5 && x6 == True{} : Bool}) -> {x3 == True{} : Bool}:
  match x1 x2 x3:
    case True{} True{} True{}:
      {==}
    case False{} _ _:
      absurd_ft({x3 == True{} : Bool}, h)
    case True{} False{} _:
      absurd_ft({x3 == True{} : Bool}, h)
    case True{} True{} False{}:
      absurd_ft({False{} == True{} : Bool}, h)

def c6_4(x1: Bool, x2: Bool, x3: Bool, x4: Bool, -x5: Bool, -x6: Bool, h: {x1 && x2 && x3 && x4 && x5 && x6 == True{} : Bool}) -> {x4 == True{} : Bool}:
  match x1 x2 x3 x4:
    case True{} True{} True{} True{}:
      {==}
    case False{} _ _ _:
      absurd_ft({x4 == True{} : Bool}, h)
    case True{} False{} _ _:
      absurd_ft({x4 == True{} : Bool}, h)
    case True{} True{} False{} _:
      absurd_ft({x4 == True{} : Bool}, h)
    case True{} True{} True{} False{}:
      absurd_ft({False{} == True{} : Bool}, h)

def c6_5(x1: Bool, x2: Bool, x3: Bool, x4: Bool, x5: Bool, -x6: Bool, h: {x1 && x2 && x3 && x4 && x5 && x6 == True{} : Bool}) -> {x5 == True{} : Bool}:
  match x1 x2 x3 x4 x5:
    case True{} True{} True{} True{} True{}:
      {==}
    case False{} _ _ _ _:
      absurd_ft({x5 == True{} : Bool}, h)
    case True{} False{} _ _ _:
      absurd_ft({x5 == True{} : Bool}, h)
    case True{} True{} False{} _ _:
      absurd_ft({x5 == True{} : Bool}, h)
    case True{} True{} True{} False{} _:
      absurd_ft({x5 == True{} : Bool}, h)
    case True{} True{} True{} True{} False{}:
      absurd_ft({False{} == True{} : Bool}, h)

def c6_6(x1: Bool, x2: Bool, x3: Bool, x4: Bool, x5: Bool, x6: Bool, h: {x1 && x2 && x3 && x4 && x5 && x6 == True{} : Bool}) -> {x6 == True{} : Bool}:
  match x1 x2 x3 x4 x5 x6:
    case True{} True{} True{} True{} True{} True{}:
      {==}
    case False{} _ _ _ _ _:
      absurd_ft({x6 == True{} : Bool}, h)
    case True{} False{} _ _ _ _:
      absurd_ft({x6 == True{} : Bool}, h)
    case True{} True{} False{} _ _ _:
      absurd_ft({x6 == True{} : Bool}, h)
    case True{} True{} True{} False{} _ _:
      absurd_ft({x6 == True{} : Bool}, h)
    case True{} True{} True{} True{} False{} _:
      absurd_ft({x6 == True{} : Bool}, h)
    case True{} True{} True{} True{} True{} False{}:
      absurd_ft({False{} == True{} : Bool}, h)

def c3_1(x1: Bool, -x2: Bool, -x3: Bool, h: {x1 && x2 && x3 == True{} : Bool}) -> {x1 == True{} : Bool}:
  match x1:
    case True{}:
      {==}
    case False{}:
      absurd_ft({False{} == True{} : Bool}, h)

def c3_2(x1: Bool, x2: Bool, -x3: Bool, h: {x1 && x2 && x3 == True{} : Bool}) -> {x2 == True{} : Bool}:
  match x1 x2:
    case True{} True{}:
      {==}
    case False{} _:
      absurd_ft({x2 == True{} : Bool}, h)
    case True{} False{}:
      absurd_ft({False{} == True{} : Bool}, h)

def c3_3(x1: Bool, x2: Bool, x3: Bool, h: {x1 && x2 && x3 == True{} : Bool}) -> {x3 == True{} : Bool}:
  match x1 x2 x3:
    case True{} True{} True{}:
      {==}
    case False{} _ _:
      absurd_ft({x3 == True{} : Bool}, h)
    case True{} False{} _:
      absurd_ft({x3 == True{} : Bool}, h)
    case True{} True{} False{}:
      absurd_ft({False{} == True{} : Bool}, h)

def c2_1(x1: Bool, -x2: Bool, h: {x1 && x2 == True{} : Bool}) -> {x1 == True{} : Bool}:
  match x1:
    case True{}:
      {==}
    case False{}:
      absurd_ft({False{} == True{} : Bool}, h)

def c2_2(x1: Bool, x2: Bool, h: {x1 && x2 == True{} : Bool}) -> {x2 == True{} : Bool}:
  match x1 x2:
    case True{} True{}:
      {==}
    case False{} _:
      absurd_ft({x2 == True{} : Bool}, h)
    case True{} False{}:
      absurd_ft({False{} == True{} : Bool}, h)

def all6(x1: Bool, x2: Bool, x3: Bool, x4: Bool, x5: Bool, x6: Bool, e1: {x1 == True{} : Bool}, e2: {x2 == True{} : Bool}, e3: {x3 == True{} : Bool}, e4: {x4 == True{} : Bool}, e5: {x5 == True{} : Bool}, e6: {x6 == True{} : Bool}) -> {x1 && x2 && x3 && x4 && x5 && x6 == True{} : Bool}:
  match x1 x2 x3 x4 x5 x6:
    case True{} True{} True{} True{} True{} True{}:
      {==}
    case False{} _ _ _ _ _:
      absurd_ft({False{} == True{} : Bool}, e1)
    case True{} False{} _ _ _ _:
      absurd_ft({False{} == True{} : Bool}, e2)
    case True{} True{} False{} _ _ _:
      absurd_ft({False{} == True{} : Bool}, e3)
    case True{} True{} True{} False{} _ _:
      absurd_ft({False{} == True{} : Bool}, e4)
    case True{} True{} True{} True{} False{} _:
      absurd_ft({False{} == True{} : Bool}, e5)
    case True{} True{} True{} True{} True{} False{}:
      absurd_ft({False{} == True{} : Bool}, e6)

def all3(x1: Bool, x2: Bool, x3: Bool, e1: {x1 == True{} : Bool}, e2: {x2 == True{} : Bool}, e3: {x3 == True{} : Bool}) -> {x1 && x2 && x3 == True{} : Bool}:
  match x1 x2 x3:
    case True{} True{} True{}:
      {==}
    case False{} _ _:
      absurd_ft({False{} == True{} : Bool}, e1)
    case True{} False{} _:
      absurd_ft({False{} == True{} : Bool}, e2)
    case True{} True{} False{}:
      absurd_ft({False{} == True{} : Bool}, e3)


# Four identity conjuncts in front of a source decision.
def strip_true(a: Bool, b: Bool, c: Bool, d: Bool, -s: Bool, ea: {a == True{} : Bool}, eb: {b == True{} : Bool}, ec: {c == True{} : Bool}, ed: {d == True{} : Bool}, h: {a && b && c && d && s == True{} : Bool}) -> {s == True{} : Bool}:
  match a b c d:
    case True{} True{} True{} True{}:
      h
    case False{} _ _ _:
      absurd_ft({s == True{} : Bool}, ea)
    case True{} False{} _ _:
      absurd_ft({s == True{} : Bool}, eb)
    case True{} True{} False{} _:
      absurd_ft({s == True{} : Bool}, ec)
    case True{} True{} True{} False{}:
      absurd_ft({s == True{} : Bool}, ed)

def build_true(a: Bool, b: Bool, c: Bool, d: Bool, -s: Bool, ea: {a == True{} : Bool}, eb: {b == True{} : Bool}, ec: {c == True{} : Bool}, ed: {d == True{} : Bool}, es: {s == True{} : Bool}) -> {a && b && c && d && s == True{} : Bool}:
  match a b c d:
    case True{} True{} True{} True{}:
      es
    case False{} _ _ _:
      absurd_ft({False{} == True{} : Bool}, ea)
    case True{} False{} _ _:
      absurd_ft({False{} == True{} : Bool}, eb)
    case True{} True{} False{} _:
      absurd_ft({False{} == True{} : Bool}, ec)
    case True{} True{} True{} False{}:
      absurd_ft({False{} == True{} : Bool}, ed)

def build_false(a: Bool, b: Bool, c: Bool, d: Bool, -s: Bool, es: {s == False{} : Bool}) -> {a && b && c && d && s == False{} : Bool}:
  match a b c d:
    case True{} True{} True{} True{}:
      es
    case False{} _ _ _:
      {==}
    case True{} False{} _ _:
      {==}
    case True{} True{} False{} _:
      {==}
    case True{} True{} True{} False{}:
      {==}

def nand2(a: Bool, b: Bool, h: {Bool.not(a) || Bool.not(b) == True{} : Bool}) -> {a && b == False{} : Bool}:
  match a b:
    case True{} True{}:
      absurd_ft({True{} == False{} : Bool}, h)
    case False{} _:
      {==}
    case True{} False{}:
      {==}

def rej4(a: Bool, b: Bool, c: Bool, d: Bool, h: {Bool.not(a) || b || Bool.not(c) || Bool.not(d) == True{} : Bool}) -> {a && Bool.not(b) && c && d == False{} : Bool}:
  match a b c d:
    case False{} _ _ _:
      {==}
    case True{} True{} _ _:
      {==}
    case True{} False{} False{} _:
      {==}
    case True{} False{} True{} False{}:
      {==}
    case True{} False{} True{} True{}:
      absurd_ft({True{} == False{} : Bool}, h)

def kill3(x: Bool, nb: Bool, -d: Bool, -f: Bool, h: {nb == True{} : Bool}) -> {x && Bool.not(nb) && d && f == False{} : Bool}:
  match x nb:
    case False{} _:
      {==}
    case True{} True{}:
      {==}
    case True{} False{}:
      absurd_ft({True{} && Bool.not(False{}) && d && f == False{} : Bool}, h)

def assoc_true(x: Bool, -l1: Bool, -l2: Bool, h: {x && l1 && l2 == True{} : Bool}) -> {x && (l1 && l2) == True{} : Bool}:
  match x:
    case True{}:
      h
    case False{}:
      absurd_ft({False{} == True{} : Bool}, h)

def assoc_true_rev(x: Bool, -l1: Bool, -l2: Bool, h: {x && (l1 && l2) == True{} : Bool}) -> {x && l1 && l2 == True{} : Bool}:
  match x:
    case True{}:
      h
    case False{}:
      absurd_ft({False{} == True{} : Bool}, h)

def flip_false(+a: String, +b: String, h: {Bool.not(String.eq(a, b)) == True{} : Bool}) -> {String.eq(b, a) == False{} : Bool}:
  %str_eq_sym(a, b) : {_ == False{} : Bool}
  not_true(String.eq(a, b), h)

def wrong_at_1(o: Bool, -v: Bool, -n: Bool, -d: Bool, -f: Bool, h: {o == False{} : Bool}) -> {o && v && n && d && f == False{} : Bool}:
  match o:
    case False{}:
      {==}
    case True{}:
      absurd_tf({True{} && v && n && d && f == False{} : Bool}, h)

def wrong_at_2(o: Bool, v: Bool, -n: Bool, -d: Bool, -f: Bool, h: {v == False{} : Bool}) -> {o && v && n && d && f == False{} : Bool}:
  match o v:
    case False{} _:
      {==}
    case True{} False{}:
      {==}
    case True{} True{}:
      absurd_tf({True{} && True{} && n && d && f == False{} : Bool}, h)

def wrong_at_4(o: Bool, v: Bool, n: Bool, d: Bool, -f: Bool, h: {d == False{} : Bool}) -> {o && v && n && d && f == False{} : Bool}:
  match o v n d:
    case False{} _ _ _:
      {==}
    case True{} False{} _ _:
      {==}
    case True{} True{} False{} _:
      {==}
    case True{} True{} True{} False{}:
      {==}
    case True{} True{} True{} True{}:
      absurd_tf({True{} && True{} && True{} && True{} && f == False{} : Bool}, h)
