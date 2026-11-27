import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./nat.bend as N
import ./facts-lib.bend as FL
import ./has.bend as H

def in_fact(+codes: List<&2, Nat>, x: T.Fact) -> Bool:
  match x:
    case T.Fact{r, o, s, v}:
      Sub.nat_member(codes, F.relation_code(r))

# The facts whose relation code is listed.
def proj(+codes: List<&2, Nat>, xs: List<&2, T.Fact>) -> List<&2, T.Fact>:
  match xs:
    case Nil{}:
      Nil{}
    case +h <> t:
      List.filter.put(T.Fact, h, proj(codes, t), in_fact(codes, h))

def bcase(b: Bool, -G: Type, ft: {b == True{} : Bool} -> G, ff: {b == False{} : Bool} -> G) -> G:
  match b:
    case True{}:
      ft({==})
    case False{}:
      ff({==})

def same_in(+h: T.Fact, +x: T.Fact, +codes: List<&2, Nat>, e: {F.fact_eq(h, x) == True{} : Bool}) -> {in_fact(codes, h) == in_fact(codes, x) : Bool}:
  %Equal.sym(T.Fact, h, x, FL.fact_eq_eq(h, x, e)) : {in_fact(codes, _) == in_fact(codes, x) : Bool}
  {==}

def has_proj(+codes: List<&2, Nat>, xs: List<&2, T.Fact>, +x: T.Fact) -> {F.has(proj(codes, xs), x) == F.has(xs, x) && in_fact(codes, x) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      H.fstep(h, proj(codes, t), x, in_fact(codes, h), F.fact_eq(h, x), F.has(t, x), in_fact(codes, x), {==}, has_proj(codes, t, x), e => same_in(h, x, codes, e))

# One step of a filter that keeps every listed fact leaves the projection alone.
def pf_step(+codes: List<&2, Nat>, +h: T.Fact, -D: List<&2, T.Fact>, -t: List<&2, T.Fact>, K: Bool, IN: Bool, ein: {in_fact(codes, h) == IN : Bool}, link: {IN == True{} : Bool} -> {K == True{} : Bool}, ih: {proj(codes, D) == proj(codes, t) : List<&2, T.Fact>}) -> {proj(codes, List.filter.put(T.Fact, h, D, K)) == proj(codes, h <> t) : List<&2, T.Fact>}:
  match K IN:
    case True{} _:
      %ih : {List.filter.put(T.Fact, h, proj(codes, D), in_fact(codes, h)) == List.filter.put(T.Fact, h, _, in_fact(codes, h)) : List<&2, T.Fact>}
      {==}
    case False{} True{}:
      L.absurd_ft({proj(codes, D) == proj(codes, h <> t) : List<&2, T.Fact>}, link({==}))
    case False{} False{}:
      %Equal.sym(Bool, in_fact(codes, h), False{}, ein) : {proj(codes, D) == List.filter.put(T.Fact, h, proj(codes, t), _) : List<&2, T.Fact>}
      ih

# A listed relation differs from every unlisted one.
def out_at(+codes: List<&2, Nat>, +r: T.Relation, +X: T.Relation, e1: {Sub.nat_member(codes, F.relation_code(r)) == True{} : Bool}, ht: {Nat.is_eq(F.relation_code(r), F.relation_code(X)) == True{} : Bool}) -> {Sub.nat_member(codes, F.relation_code(X)) == True{} : Bool}:
  %N.eq_of_is_eq(F.relation_code(r), F.relation_code(X), ht) : {Sub.nat_member(codes, _) == True{} : Bool}
  e1

def out_ne(+codes: List<&2, Nat>, +r: T.Relation, +X: T.Relation, e1: {Sub.nat_member(codes, F.relation_code(r)) == True{} : Bool}, e2: {Sub.nat_member(codes, F.relation_code(X)) == False{} : Bool}) -> {F.same_relation(r, X) == False{} : Bool}:
  bcase(F.same_relation(r, X), {F.same_relation(r, X) == False{} : Bool}, ht => L.clash({F.same_relation(r, X) == False{} : Bool}, Sub.nat_member(codes, F.relation_code(X)), out_at(codes, r, X, e1, ht), e2), hf => hf)


def out_ne_r(+codes: List<&2, Nat>, +r: T.Relation, +X: T.Relation, e1: {Sub.nat_member(codes, F.relation_code(r)) == True{} : Bool}, e2: {Sub.nat_member(codes, F.relation_code(X)) == False{} : Bool}) -> {F.same_relation(X, r) == False{} : Bool}:
  %N.is_eq_sym(F.relation_code(r), F.relation_code(X)) : {_ == False{} : Bool}
  out_ne(codes, r, X, e1, e2)

def link_remove(+codes: List<&2, Nat>, +h: T.Fact, +g: T.Fact, ng: {in_fact(codes, g) == False{} : Bool}, e: {in_fact(codes, h) == True{} : Bool}) -> {Bool.not(F.fact_eq(h, g)) == True{} : Bool}:
  bcase(F.fact_eq(h, g), {Bool.not(F.fact_eq(h, g)) == True{} : Bool}, ht => L.clash({Bool.not(F.fact_eq(h, g)) == True{} : Bool}, in_fact(codes, g), Equal.trans(Bool, in_fact(codes, g), in_fact(codes, h), True{}, Equal.sym(Bool, in_fact(codes, h), in_fact(codes, g), same_in(h, g, codes, ht)), e), ng), hf => L.not_false(F.fact_eq(h, g), hf))

def proj_remove_out(+codes: List<&2, Nat>, xs: List<&2, T.Fact>, +g: T.Fact, +ng: {in_fact(codes, g) == False{} : Bool}) -> {proj(codes, F.remove(xs, g)) == proj(codes, xs) : List<&2, T.Fact>}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      pf_step(codes, h, F.remove(t, g), t, Bool.not(F.fact_eq(h, g)), in_fact(codes, h), {==}, e => link_remove(codes, h, g, ng, e), proj_remove_out(codes, t, g, ng))

def proj_put_out(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +g: T.Fact, +ng: {in_fact(codes, g) == False{} : Bool}) -> {proj(codes, F.put(xs, g)) == proj(codes, xs) : List<&2, T.Fact>}:
  %Equal.sym(Bool, in_fact(codes, g), False{}, ng) : {List.filter.put(T.Fact, g, proj(codes, F.remove(xs, g)), _) == proj(codes, xs) : List<&2, T.Fact>}
  proj_remove_out(codes, xs, g, ng)

def link_dk(+codes: List<&2, Nat>, h: T.Fact, key: T.Fact, nk: {in_fact(codes, key) == False{} : Bool}, e: {in_fact(codes, h) == True{} : Bool}) -> {H.keep_dk(key, h) == True{} : Bool}:
  match h key:
    case T.Fact{+a, b, c, d} T.Fact{+r, o, u, v}:
      %Equal.sym(Bool, F.same_relation(r, a), False{}, out_ne_r(codes, a, r, e, nk)) : {Bool.not(_ && Nat.is_eq(o, b) && Nat.is_eq(u, c)) == True{} : Bool}
      {==}

def proj_drop_key_out(+codes: List<&2, Nat>, xs: List<&2, T.Fact>, +key: T.Fact, +nk: {in_fact(codes, key) == False{} : Bool}) -> {proj(codes, F.drop_key(xs, key)) == proj(codes, xs) : List<&2, T.Fact>}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t:
      match key:
        case T.Fact{+r, +o, +u, +v}:
          pf_step(codes, T.Fact{a, b, c, d}, F.drop_key(t, T.Fact{r, o, u, v}), t, H.keep_dk(T.Fact{r, o, u, v}, T.Fact{a, b, c, d}), in_fact(codes, T.Fact{a, b, c, d}), {==}, e => link_dk(codes, T.Fact{a, b, c, d}, T.Fact{r, o, u, v}, nk, e), proj_drop_key_out(codes, t, T.Fact{r, o, u, v}, nk))

def link_df(+codes: List<&2, Nat>, h: T.Fact, +rel: T.Relation, +object: Nat, nr: {Sub.nat_member(codes, F.relation_code(rel)) == False{} : Bool}, e: {in_fact(codes, h) == True{} : Bool}) -> {H.keep_df(rel, object, h) == True{} : Bool}:
  match h:
    case T.Fact{+a, b, c, d}:
      %Equal.sym(Bool, F.same_relation(a, rel), False{}, out_ne(codes, a, rel, e, nr)) : {Bool.not(_ && Nat.is_eq(b, object)) == True{} : Bool}
      {==}

def proj_drop_field_out(+codes: List<&2, Nat>, xs: List<&2, T.Fact>, +rel: T.Relation, +object: Nat, +nr: {Sub.nat_member(codes, F.relation_code(rel)) == False{} : Bool}) -> {proj(codes, F.drop_field(xs, rel, object)) == proj(codes, xs) : List<&2, T.Fact>}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t:
      pf_step(codes, T.Fact{a, b, c, d}, F.drop_field(t, rel, object), t, H.keep_df(rel, object, T.Fact{a, b, c, d}), in_fact(codes, T.Fact{a, b, c, d}), {==}, e => link_df(codes, T.Fact{a, b, c, d}, rel, object, nr, e), proj_drop_field_out(codes, t, rel, object, nr))

def proj_set_field_out(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +rel: T.Relation, +object: Nat, +s: Nat, +v: Nat, +nr: {Sub.nat_member(codes, F.relation_code(rel)) == False{} : Bool}) -> {proj(codes, F.set_field(xs, rel, object, s, v)) == proj(codes, xs) : List<&2, T.Fact>}:
  %Equal.sym(Bool, Sub.nat_member(codes, F.relation_code(rel)), False{}, nr) : {List.filter.put(T.Fact, T.Fact{rel, object, s, v}, proj(codes, F.drop_field(xs, rel, object)), _) == proj(codes, xs) : List<&2, T.Fact>}
  proj_drop_field_out(codes, xs, rel, object, nr)

def pick_proj(c: Bool, +codes: List<&2, Nat>, -A: List<&2, T.Fact>, -B: List<&2, T.Fact>, -P: List<&2, T.Fact>, ea: {proj(codes, A) == P : List<&2, T.Fact>}, eb: {proj(codes, B) == P : List<&2, T.Fact>}) -> {proj(codes, Bool.pick(List<&2, T.Fact>, c, A, B)) == P : List<&2, T.Fact>}:
  match c:
    case True{}:
      ea
    case False{}:
      eb

def outs(+codes: List<&2, Nat>, ws: List<&2, Nat>) -> Bool:
  match ws:
    case Nil{}:
      True{}
    case w <> rest:
      Bool.not(Sub.nat_member(codes, w)) && outs(codes, rest)

def out_hit(+codes: List<&2, Nat>, +w: Nat, +k: Nat, e: {Bool.not(Sub.nat_member(codes, w)) == True{} : Bool}, h: {Nat.is_eq(w, k) == True{} : Bool}) -> {Sub.nat_member(codes, k) == False{} : Bool}:
  %N.eq_of_is_eq(w, k, h) : {Sub.nat_member(codes, _) == False{} : Bool}
  L.not_true(Sub.nat_member(codes, w), e)

# A code in the touched list is outside the projection.
def out_of(+codes: List<&2, Nat>, ws: List<&2, Nat>, +k: Nat, ok: {outs(codes, ws) == True{} : Bool}, m: {Sub.nat_member(ws, k) == True{} : Bool}) -> {Sub.nat_member(codes, k) == False{} : Bool}:
  match ws:
    case Nil{}:
      L.absurd_ft({Sub.nat_member(codes, k) == False{} : Bool}, m)
    case +w <> +rest:
      +o2 = ok
      FL.or_elim(Nat.is_eq(w, k), Sub.nat_member(rest, k), {Sub.nat_member(codes, k) == False{} : Bool}, m, h => out_hit(codes, w, k, L.and_l(Bool.not(Sub.nat_member(codes, w)), outs(codes, rest), o2), h), h => out_of(codes, rest, k, L.and_r(Bool.not(Sub.nat_member(codes, w)), outs(codes, rest), o2), h))

def app_step(K: Bool, -h: T.Fact, -X: List<&2, T.Fact>, -P1: List<&2, T.Fact>, -PB: List<&2, T.Fact>, ih: {X == List.append(&2, T.Fact, P1, PB) : List<&2, T.Fact>}) -> {List.filter.put(T.Fact, h, X, K) == List.append(&2, T.Fact, List.filter.put(T.Fact, h, P1, K), PB) : List<&2, T.Fact>}:
  match K:
    case True{}:
      %ih : {h <> X == h <> _ : List<&2, T.Fact>}
      {==}
    case False{}:
      ih

def proj_append(+codes: List<&2, Nat>, A: List<&2, T.Fact>, +B: List<&2, T.Fact>) -> {proj(codes, List.append(&2, T.Fact, A, B)) == List.append(&2, T.Fact, proj(codes, A), proj(codes, B)) : List<&2, T.Fact>}:
  match A:
    case Nil{}:
      {==}
    case +h <> +t:
      app_step(in_fact(codes, h), h, proj(codes, List.append(&2, T.Fact, t, B)), proj(codes, t), proj(codes, B), proj_append(codes, t, B))
