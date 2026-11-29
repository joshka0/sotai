import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./has.bend as H
import ./proj.bend as P
import ./inv-rank.bend as IR

def ar_drop_key(xs: List<&2, T.Fact>, key: T.Fact, e: {IR.allr(P.proj(IR.rcodes(), xs)) == True{} : Bool}) -> {IR.allr(P.proj(IR.rcodes(), F.drop_key(xs, key))) == True{} : Bool}:
  match xs key:
    case Nil{} +k:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t T.Fact{+r, +o, +u, +v}:
      IR.fstep_r(T.Fact{a, b, c, d}, F.drop_key(t, T.Fact{r, o, u, v}), t, H.keep_dk(T.Fact{r, o, u, v}, T.Fact{a, b, c, d}), P.in_fact(IR.rcodes(), T.Fact{a, b, c, d}), {==}, x => ar_drop_key(t, T.Fact{r, o, u, v}, x), e)

def tail_r(+h: T.Fact, -t: List<&2, T.Fact>, +e: {IR.allr(P.proj(IR.rcodes(), h <> t)) == True{} : Bool}) -> {IR.allr(P.proj(IR.rcodes(), t)) == True{} : Bool}:
  P.bcase(P.in_fact(IR.rcodes(), h), {IR.allr(P.proj(IR.rcodes(), t)) == True{} : Bool}, ht => L.and_r(IR.rok(h), IR.allr(P.proj(IR.rcodes(), t)), IR.cast_in(h, t, True{}, ht, e)), hf => IR.cast_in(h, t, False{}, hf, e))

def head_r(+h: T.Fact, -t: List<&2, T.Fact>, ein: {P.in_fact(IR.rcodes(), h) == True{} : Bool}, e: {IR.allr(P.proj(IR.rcodes(), h <> t)) == True{} : Bool}) -> {IR.rok(h) == True{} : Bool}:
  L.and_l(IR.rok(h), IR.allr(P.proj(IR.rcodes(), t)), IR.cast_in(h, t, True{}, ein, e))

def put_in(+xs: List<&2, T.Fact>, +g: T.Fact, ht: {P.in_fact(IR.rcodes(), g) == True{} : Bool}, rg: {IR.rok(g) == True{} : Bool}, er: {IR.allr(P.proj(IR.rcodes(), F.remove(xs, g))) == True{} : Bool}) -> {IR.allr(P.proj(IR.rcodes(), F.put(xs, g))) == True{} : Bool}:
  %Equal.sym(Bool, P.in_fact(IR.rcodes(), g), True{}, ht) : {IR.allr(List.filter.put(T.Fact, g, P.proj(IR.rcodes(), F.remove(xs, g)), _)) == True{} : Bool}
  Ox.and_true(IR.rok(g), IR.allr(P.proj(IR.rcodes(), F.remove(xs, g))), rg, er)

def put_out(+xs: List<&2, T.Fact>, +g: T.Fact, hf: {P.in_fact(IR.rcodes(), g) == False{} : Bool}, er: {IR.allr(P.proj(IR.rcodes(), F.remove(xs, g))) == True{} : Bool}) -> {IR.allr(P.proj(IR.rcodes(), F.put(xs, g))) == True{} : Bool}:
  %Equal.sym(Bool, P.in_fact(IR.rcodes(), g), False{}, hf) : {IR.allr(List.filter.put(T.Fact, g, P.proj(IR.rcodes(), F.remove(xs, g)), _)) == True{} : Bool}
  er

def ar_put(+xs: List<&2, T.Fact>, +g: T.Fact, +rg: {IR.rok(g) == True{} : Bool}, e: {IR.allr(P.proj(IR.rcodes(), xs)) == True{} : Bool}) -> {IR.allr(P.proj(IR.rcodes(), F.put(xs, g))) == True{} : Bool}:
  +er = IR.ar_remove(xs, g, e)
  P.bcase(P.in_fact(IR.rcodes(), g), {IR.allr(P.proj(IR.rcodes(), F.put(xs, g))) == True{} : Bool}, ht => put_in(xs, g, ht, rg, er), hf => put_out(xs, g, hf, er))

def or_f(x: Bool, e: {x || False{} == True{} : Bool}) -> {x == True{} : Bool}:
  match x:
    case True{}:
      {==}
    case False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)

def ng_in(g: T.Subject, -r: Nat, -v: Nat) -> {P.in_fact(IR.rcodes(), F.numbered_grant(g, r, v)) == True{} : Bool}:
  match g:
    case T.User{u}:
      {==}
    case T.Group{h}:
      {==}
    case T.Agent{a}:
      {==}
    case T.Anonymous{}:
      {==}

def in_of_eq(+h: T.Fact, +x: T.Fact, he: {F.fact_eq(h, x) == True{} : Bool}, ex: {P.in_fact(IR.rcodes(), x) == True{} : Bool}) -> {P.in_fact(IR.rcodes(), h) == True{} : Bool}:
  %Equal.sym(T.Fact, h, x, FL.fact_eq_eq(h, x, he)) : {P.in_fact(IR.rcodes(), _) == True{} : Bool}
  ex

def gv_pick(c: Bool, +h: T.Fact, +v: Nat, -rest: Nat, ehv: {c == True{} : Bool} -> {Nat.is_le(v, 4n) == True{} : Bool}, ih: {Nat.is_le(rest, 4n) == True{} : Bool}) -> {Nat.is_le(Bool.pick(Nat, c, v, rest), 4n) == True{} : Bool}:
  match c:
    case True{}:
      ehv({==})
    case False{}:
      ih

# A grant value read from a state is at most manager.
def gv_le4(xs: List<&2, T.Fact>, +g: T.Subject, +ob: Nat, e: {IR.allr(P.proj(IR.rcodes(), xs)) == True{} : Bool}) -> {Nat.is_le(F.grant_value(xs, g, ob), 4n) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      gv_pick(F.has([T.Fact{r, o, u, v}], F.numbered_grant(g, ob, v)), T.Fact{r, o, u, v}, v, F.grant_value(t, g, ob), hc => head_r(T.Fact{r, o, u, v}, t, in_of_eq(T.Fact{r, o, u, v}, F.numbered_grant(g, ob, v), or_f(F.fact_eq(T.Fact{r, o, u, v}, F.numbered_grant(g, ob, v)), hc), ng_in(g, ob, v)), e2), gv_le4(t, g, ob, tail_r(T.Fact{r, o, u, v}, t, e2)))

def rg_in(+rel: T.Relation, -o: Nat, -s: Nat, -v: Nat, e: {F.same_relation(rel, T.RestrictGrant{}) == True{} : Bool}) -> {P.in_fact(IR.rcodes(), T.Fact{rel, o, s, v}) == True{} : Bool}:
  %Equal.sym(T.Relation, rel, T.RestrictGrant{}, FL.code_inj(rel, T.RestrictGrant{}, N.eq_of_is_eq(F.relation_code(rel), F.relation_code(T.RestrictGrant{}), e))) : {P.in_fact(IR.rcodes(), T.Fact{_, o, s, v}) == True{} : Bool}
  {==}

def pr_le4(xs: List<&2, T.Fact>, +r: Nat, +u: Nat, e: {IR.allr(P.proj(IR.rcodes(), xs)) == True{} : Bool}) -> {Nat.is_le(M.previous_role(xs, r, u), 4n) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+rel, +o, +w, +k} <> +t:
      +e2 = e
      gv_pick(F.same_relation(rel, T.RestrictGrant{}) && Nat.is_eq(o, r) && Nat.is_eq(w, u), T.Fact{rel, o, w, k}, k, M.previous_role(t, r, u), hc => head_r(T.Fact{rel, o, w, k}, t, rg_in(rel, o, w, k, L.and_l(F.same_relation(rel, T.RestrictGrant{}), Nat.is_eq(o, r), L.and_l(F.same_relation(rel, T.RestrictGrant{}) && Nat.is_eq(o, r), Nat.is_eq(w, u), hc))), e2), pr_le4(t, r, u, tail_r(T.Fact{rel, o, w, k}, t, e2)))
