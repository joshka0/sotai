import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/allocation.bend as A
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P

# Node ids and reserved ids stay below the next free id.
def NC() -> List<&2, Nat>:
  [10n, 11n, 12n, 13n, 29n, 35n]

def obj(h: T.Fact) -> Nat:
  match h:
    case T.Fact{r, o, s, v}:
      o

def ok(+n: Nat, +h: T.Fact) -> Bool:
  Bool.not(P.in_fact(NC(), h)) || Nat.is_ge(n, 1n+obj(h))

def allr(+n: Nat, xs: List<&2, T.Fact>) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case +h <> t:
      ok(n, h) && allr(n, t)

def NI(+xs: List<&2, T.Fact>) -> Bool:
  allr(A.next_id(xs), xs)

def allr_fp(+n: Nat, +h: T.Fact, -D: List<&2, T.Fact>, K: Bool, eh: {ok(n, h) == True{} : Bool}, ed: {allr(n, D) == True{} : Bool}) -> {allr(n, List.filter.put(T.Fact, h, D, K)) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(ok(n, h), allr(n, D), eh, ed)
    case False{}:
      ed

def allr_rm(+n: Nat, xs: List<&2, T.Fact>, +g: T.Fact, e: {allr(n, xs) == True{} : Bool}) -> {allr(n, F.remove(xs, g)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      allr_fp(n, h, F.remove(t, g), Bool.not(F.fact_eq(h, g)), L.and_l(ok(n, h), allr(n, t), e2), allr_rm(n, t, g, L.and_r(ok(n, h), allr(n, t), e2)))

def allr_df(+n: Nat, xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, e: {allr(n, xs) == True{} : Bool}) -> {allr(n, F.drop_field(xs, rel, id)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      allr_fp(n, T.Fact{r, o, s, v}, F.drop_field(t, rel, id), Bool.not(F.same_relation(r, rel) && Nat.is_eq(o, id)), L.and_l(ok(n, T.Fact{r, o, s, v}), allr(n, t), e2), allr_df(n, t, rel, id, L.and_r(ok(n, T.Fact{r, o, s, v}), allr(n, t), e2)))

def om(IN: Bool, a: Bool, b: Bool, e: {Bool.not(IN) || a == True{} : Bool}, f: {a == True{} : Bool} -> {b == True{} : Bool}) -> {Bool.not(IN) || b == True{} : Bool}:
  match IN:
    case True{}:
      f(e)
    case False{}:
      {==}

def allr_mono(+n: Nat, +m: Nat, xs: List<&2, T.Fact>, +ge: {Nat.is_ge(m, n) == True{} : Bool}, e: {allr(n, xs) == True{} : Bool}) -> {allr(m, xs) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      Ox.and_true(ok(m, h), allr(m, t), om(P.in_fact(NC(), h), Nat.is_ge(n, 1n+obj(h)), Nat.is_ge(m, 1n+obj(h)), L.and_l(ok(n, h), allr(n, t), e2), x => N.ge_trans(m, n, 1n+obj(h), ge, x)), allr_mono(n, m, t, ge, L.and_r(ok(n, h), allr(n, t), e2)))

def ap_step(+n: Nat, +h: T.Fact, -PT: List<&2, T.Fact>, -t: List<&2, T.Fact>, IN: Bool, ein: {P.in_fact(NC(), h) == IN : Bool}, ih: {allr(n, PT) == allr(n, t) : Bool}) -> {allr(n, List.filter.put(T.Fact, h, PT, IN)) == ok(n, h) && allr(n, t) : Bool}:
  match IN:
    case True{}:
      %ih : {ok(n, h) && allr(n, PT) == ok(n, h) && _ : Bool}
      {==}
    case False{}:
      %Equal.sym(Bool, P.in_fact(NC(), h), False{}, ein) : {allr(n, PT) == (Bool.not(_) || Nat.is_ge(n, 1n+obj(h))) && allr(n, t) : Bool}
      ih

def allr_proj(+n: Nat, xs: List<&2, T.Fact>) -> {allr(n, P.proj(NC(), xs)) == allr(n, xs) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      ap_step(n, h, P.proj(NC(), t), t, P.in_fact(NC(), h), {==}, allr_proj(n, t))
