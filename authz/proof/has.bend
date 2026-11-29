import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ./logic.bend as L
import ./facts-lib.bend as FL

# One step of any List.filter.put scan, seen through has.
def fstep(-h: T.Fact, -D: List<&2, T.Fact>, -f: T.Fact, K: Bool, FE: Bool, HT: Bool, KF: Bool, efe: {F.fact_eq(h, f) == FE : Bool}, ih: {F.has(D, f) == HT && KF : Bool}, link: {FE == True{} : Bool} -> {K == KF : Bool}) -> {F.has(List.filter.put(T.Fact, h, D, K), f) == (F.fact_eq(h, f) || HT) && KF : Bool}:
  match K FE HT KF:
    case True{} True{} _ True{}:
      %Equal.sym(Bool, F.fact_eq(h, f), True{}, efe) : {_ || F.has(D, f) == (_ || HT) && True{} : Bool}
      {==}
    case True{} True{} _ False{}:
      L.absurd({F.has(List.filter.put(T.Fact, h, D, True{}), f) == (F.fact_eq(h, f) || HT) && False{} : Bool}, link({==}))
    case True{} False{} _ _:
      %Equal.sym(Bool, F.fact_eq(h, f), False{}, efe) : {_ || F.has(D, f) == (_ || HT) && KF : Bool}
      ih
    case False{} True{} _ True{}:
      L.absurd_ft({F.has(D, f) == (F.fact_eq(h, f) || HT) && True{} : Bool}, link({==}))
    case False{} True{} True{} False{}:
      %Equal.sym(Bool, F.fact_eq(h, f), True{}, efe) : {F.has(D, f) == (_ || True{}) && False{} : Bool}
      ih
    case False{} True{} False{} False{}:
      %Equal.sym(Bool, F.fact_eq(h, f), True{}, efe) : {F.has(D, f) == (_ || False{}) && False{} : Bool}
      ih
    case False{} False{} _ _:
      %Equal.sym(Bool, F.fact_eq(h, f), False{}, efe) : {F.has(D, f) == (_ || HT) && KF : Bool}
      ih

def same_not_eq(+h: T.Fact, +x: T.Fact, +g: T.Fact, e: {F.fact_eq(h, x) == True{} : Bool}) -> {Bool.not(F.fact_eq(h, g)) == Bool.not(F.fact_eq(x, g)) : Bool}:
  %Equal.sym(T.Fact, h, x, FL.fact_eq_eq(h, x, e)) : {Bool.not(F.fact_eq(_, g)) == Bool.not(F.fact_eq(x, g)) : Bool}
  {==}

def has_remove(xs: List<&2, T.Fact>, +g: T.Fact, +x: T.Fact) -> {F.has(F.remove(xs, g), x) == F.has(xs, x) && Bool.not(F.fact_eq(x, g)) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      fstep(h, F.remove(t, g), x, Bool.not(F.fact_eq(h, g)), F.fact_eq(h, x), F.has(t, x), Bool.not(F.fact_eq(x, g)), {==}, has_remove(t, g, x), e => same_not_eq(h, x, g, e))

def has_put(+xs: List<&2, T.Fact>, +g: T.Fact, +x: T.Fact) -> {F.has(F.put(xs, g), x) == F.fact_eq(g, x) || (F.has(xs, x) && Bool.not(F.fact_eq(x, g))) : Bool}:
  %Equal.sym(Bool, F.has(F.remove(xs, g), x), F.has(xs, x) && Bool.not(F.fact_eq(x, g)), has_remove(xs, g, x)) : {F.fact_eq(g, x) || _ == F.fact_eq(g, x) || (F.has(xs, x) && Bool.not(F.fact_eq(x, g))) : Bool}
  {==}

def keep_dk(+key: T.Fact, x: T.Fact) -> Bool:
  match key x:
    case T.Fact{r, o, u, v} T.Fact{a, b, c, d}:
      Bool.not(F.same_relation(r, a) && Nat.is_eq(o, b) && Nat.is_eq(u, c))

def same_dk(+h: T.Fact, +x: T.Fact, +key: T.Fact, e: {F.fact_eq(h, x) == True{} : Bool}) -> {keep_dk(key, h) == keep_dk(key, x) : Bool}:
  %Equal.sym(T.Fact, h, x, FL.fact_eq_eq(h, x, e)) : {keep_dk(key, _) == keep_dk(key, x) : Bool}
  {==}

def has_drop_key(xs: List<&2, T.Fact>, key: T.Fact, +x: T.Fact) -> {F.has(F.drop_key(xs, key), x) == F.has(xs, x) && keep_dk(key, x) : Bool}:
  match xs key:
    case Nil{} +k:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t T.Fact{+r, +o, +u, +v}:
      fstep(T.Fact{a, b, c, d}, F.drop_key(t, T.Fact{r, o, u, v}), x, keep_dk(T.Fact{r, o, u, v}, T.Fact{a, b, c, d}), F.fact_eq(T.Fact{a, b, c, d}, x), F.has(t, x), keep_dk(T.Fact{r, o, u, v}, x), {==}, has_drop_key(t, T.Fact{r, o, u, v}, x), e => same_dk(T.Fact{a, b, c, d}, x, T.Fact{r, o, u, v}, e))

def keep_df(+rel: T.Relation, +object: Nat, x: T.Fact) -> Bool:
  match x:
    case T.Fact{r, o, u, v}:
      Bool.not(F.same_relation(r, rel) && Nat.is_eq(o, object))

def same_df(+h: T.Fact, +x: T.Fact, +rel: T.Relation, +object: Nat, e: {F.fact_eq(h, x) == True{} : Bool}) -> {keep_df(rel, object, h) == keep_df(rel, object, x) : Bool}:
  %Equal.sym(T.Fact, h, x, FL.fact_eq_eq(h, x, e)) : {keep_df(rel, object, _) == keep_df(rel, object, x) : Bool}
  {==}

def has_drop_field(xs: List<&2, T.Fact>, +rel: T.Relation, +object: Nat, +x: T.Fact) -> {F.has(F.drop_field(xs, rel, object), x) == F.has(xs, x) && keep_df(rel, object, x) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t:
      fstep(T.Fact{a, b, c, d}, F.drop_field(t, rel, object), x, keep_df(rel, object, T.Fact{a, b, c, d}), F.fact_eq(T.Fact{a, b, c, d}, x), F.has(t, x), keep_df(rel, object, x), {==}, has_drop_field(t, rel, object, x), e => same_df(T.Fact{a, b, c, d}, x, rel, object, e))

def put_keep(+xs: List<&2, T.Fact>, +g: T.Fact, +x: T.Fact, e: {F.has(xs, x) == True{} : Bool}, fe: {F.fact_eq(x, g) == False{} : Bool}) -> {F.has(F.put(xs, g), x) == True{} : Bool}:
  %Equal.sym(Bool, F.has(F.put(xs, g), x), F.fact_eq(g, x) || (F.has(xs, x) && Bool.not(F.fact_eq(x, g))), has_put(xs, g, x)) : {_ == True{} : Bool}
  %Equal.sym(Bool, F.has(xs, x), True{}, e) : {F.fact_eq(g, x) || (_ && Bool.not(F.fact_eq(x, g))) == True{} : Bool}
  %Equal.sym(Bool, F.fact_eq(x, g), False{}, fe) : {F.fact_eq(g, x) || (True{} && Bool.not(_)) == True{} : Bool}
  L.or_true_r2(F.fact_eq(g, x), True{} && Bool.not(False{}), {==})

def put_self(+xs: List<&2, T.Fact>, +g: T.Fact) -> {F.has(F.put(xs, g), g) == True{} : Bool}:
  L.or_true_l(F.fact_eq(g, g), F.has(F.remove(xs, g), g), FL.fact_eq_refl(g))

def dk_keep(+xs: List<&2, T.Fact>, +key: T.Fact, +x: T.Fact, e: {F.has(xs, x) == True{} : Bool}, k: {keep_dk(key, x) == True{} : Bool}) -> {F.has(F.drop_key(xs, key), x) == True{} : Bool}:
  %Equal.sym(Bool, F.has(F.drop_key(xs, key), x), F.has(xs, x) && keep_dk(key, x), has_drop_key(xs, key, x)) : {_ == True{} : Bool}
  %Equal.sym(Bool, F.has(xs, x), True{}, e) : {_ && keep_dk(key, x) == True{} : Bool}
  k

def df_keep(+xs: List<&2, T.Fact>, +rel: T.Relation, +object: Nat, +x: T.Fact, e: {F.has(xs, x) == True{} : Bool}, k: {keep_df(rel, object, x) == True{} : Bool}) -> {F.has(F.drop_field(xs, rel, object), x) == True{} : Bool}:
  %Equal.sym(Bool, F.has(F.drop_field(xs, rel, object), x), F.has(xs, x) && keep_df(rel, object, x), has_drop_field(xs, rel, object, x)) : {_ == True{} : Bool}
  %Equal.sym(Bool, F.has(xs, x), True{}, e) : {_ && keep_df(rel, object, x) == True{} : Bool}
  k

def or_not_self(b: Bool) -> {b || (True{} && Bool.not(b)) == True{} : Bool}:
  match b:
    case True{}:
      {==}
    case False{}:
      {==}

# Putting a fact never removes another one.
def put_mono(+xs: List<&2, T.Fact>, +g: T.Fact, +x: T.Fact, e: {F.has(xs, x) == True{} : Bool}) -> {F.has(F.put(xs, g), x) == True{} : Bool}:
  %Equal.sym(Bool, F.has(F.put(xs, g), x), F.fact_eq(g, x) || (F.has(xs, x) && Bool.not(F.fact_eq(x, g))), has_put(xs, g, x)) : {_ == True{} : Bool}
  %Equal.sym(Bool, F.has(xs, x), True{}, e) : {F.fact_eq(g, x) || (_ && Bool.not(F.fact_eq(x, g))) == True{} : Bool}
  %FL.fact_eq_sym(g, x) : {F.fact_eq(g, x) || (True{} && Bool.not(_)) == True{} : Bool}
  or_not_self(F.fact_eq(g, x))

def andt(b: Bool) -> {b && True{} == b : Bool}:
  match b:
    case True{}:
      {==}
    case False{}:
      {==}

def has_put_other(+xs: List<&2, T.Fact>, +g: T.Fact, +x: T.Fact, e1: {F.fact_eq(g, x) == False{} : Bool}, e2: {F.fact_eq(x, g) == False{} : Bool}) -> {F.has(F.put(xs, g), x) == F.has(xs, x) : Bool}:
  %Equal.sym(Bool, F.has(F.put(xs, g), x), F.fact_eq(g, x) || (F.has(xs, x) && Bool.not(F.fact_eq(x, g))), has_put(xs, g, x)) : {_ == F.has(xs, x) : Bool}
  %Equal.sym(Bool, F.fact_eq(g, x), False{}, e1) : {_ || (F.has(xs, x) && Bool.not(F.fact_eq(x, g))) == F.has(xs, x) : Bool}
  %Equal.sym(Bool, F.fact_eq(x, g), False{}, e2) : {False{} || (F.has(xs, x) && Bool.not(_)) == F.has(xs, x) : Bool}
  andt(F.has(xs, x))


def remove_absent(xs: List<&2, T.Fact>, +g: T.Fact, e: {F.has(xs, g) == False{} : Bool}) -> {F.remove(xs, g) == xs : List<&2, T.Fact>}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      %Equal.sym(Bool, F.fact_eq(h, g), False{}, L.or_false_l(F.fact_eq(h, g), F.has(t, g), e2)) : {List.filter.put(T.Fact, h, F.remove(t, g), Bool.not(_)) == h <> t : List<&2, T.Fact>}
      %Equal.sym(List<&2, T.Fact>, F.remove(t, g), t, remove_absent(t, g, L.or_false_r(F.fact_eq(h, g), F.has(t, g), e2))) : {h <> _ == h <> t : List<&2, T.Fact>}
      {==}
