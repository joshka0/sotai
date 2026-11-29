import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ni-lib2.bend as NL2

# A folder or page fact names an id that L does not make a space.
def tsok(+L0: List<&2, T.Fact>, h: T.Fact) -> Bool:
  match h:
    case T.Fact{+r, o, s, v}:
      Bool.not(Nat.is_eq(F.relation_code(r), 11n) || Nat.is_eq(F.relation_code(r), 12n)) || Bool.not(F.exists(F.field(L0, T.Space{}, o)))

def ts(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>) -> Bool:
  match scan:
    case Nil{}:
      True{}
    case +h <> t:
      tsok(L0, h) && ts(t, L0)

def ts_fp(+L0: List<&2, T.Fact>, +h: T.Fact, -D: List<&2, T.Fact>, K: Bool, eh: {tsok(L0, h) == True{} : Bool}, ed: {ts(D, L0) == True{} : Bool}) -> {ts(List.filter.put(T.Fact, h, D, K), L0) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(tsok(L0, h), ts(D, L0), eh, ed)
    case False{}:
      ed

def ts_rm(xs: List<&2, T.Fact>, +g: T.Fact, +L0: List<&2, T.Fact>, e: {ts(xs, L0) == True{} : Bool}) -> {ts(F.remove(xs, g), L0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      ts_fp(L0, h, F.remove(t, g), Bool.not(F.fact_eq(h, g)), L.and_l(tsok(L0, h), ts(t, L0), e2), ts_rm(t, g, L0, L.and_r(tsok(L0, h), ts(t, L0), e2)))

def ts_df(xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +L0: List<&2, T.Fact>, e: {ts(xs, L0) == True{} : Bool}) -> {ts(F.drop_field(xs, rel, id), L0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      ts_fp(L0, T.Fact{r, o, s, v}, F.drop_field(t, rel, id), Bool.not(F.same_relation(r, rel) && Nat.is_eq(o, id)), L.and_l(tsok(L0, T.Fact{r, o, s, v}), ts(t, L0), e2), ts_df(t, rel, id, L0, L.and_r(tsok(L0, T.Fact{r, o, s, v}), ts(t, L0), e2)))

def ts_put(+xs: List<&2, T.Fact>, +f: T.Fact, +L0: List<&2, T.Fact>, ef: {tsok(L0, f) == True{} : Bool}, +e: {ts(xs, L0) == True{} : Bool}) -> {ts(F.put(xs, f), L0) == True{} : Bool}:
  Ox.and_true(tsok(L0, f), ts(F.remove(xs, f), L0), ef, ts_rm(xs, f, L0, e))

def cf(+cs: List<&2, Nat>, +q: T.Relation, +rel: T.Relation, -o: Nat, -id: Nat, b: Bool, eb: {Nat.is_eq(F.relation_code(q), F.relation_code(rel)) == b : Bool}, nin: {Sub.nat_member(cs, F.relation_code(q)) == False{} : Bool}, inr: {Sub.nat_member(cs, F.relation_code(rel)) == True{} : Bool}) -> {b && Nat.is_eq(o, id) == False{} : Bool}:
  match b:
    case True{}:
      L.clash({True{} && Nat.is_eq(o, id) == False{} : Bool}, Sub.nat_member(cs, F.relation_code(q)), NL2.nm_t(cs, F.relation_code(q), F.relation_code(rel), N.eq_of_is_eq(F.relation_code(q), F.relation_code(rel), eb), inr), nin)
    case False{}:
      {==}

def fp_step(+cs: List<&2, Nat>, +q: T.Relation, +o: Nat, +s: Nat, +v: Nat, -PT: List<&2, T.Fact>, -t: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, IN: Bool, ein: {Sub.nat_member(cs, F.relation_code(q)) == IN : Bool}, ih: {F.field(PT, rel, id) == F.field(t, rel, id) : Maybe<&2, Nat>}, inr: {Sub.nat_member(cs, F.relation_code(rel)) == True{} : Bool}) -> {F.field(List.filter.put(T.Fact, T.Fact{q, o, s, v}, PT, IN), rel, id) == F.field(T.Fact{q, o, s, v} <> t, rel, id) : Maybe<&2, Nat>}:
  match IN:
    case True{}:
      %ih : {Bool.pick(Unit -> Maybe<&2, Nat>, Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), u => Some{s}, u => F.field(PT, rel, id))(Unit{}) == Bool.pick(Unit -> Maybe<&2, Nat>, Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), u => Some{s}, u => _)(Unit{}) : Maybe<&2, Nat>}
      {==}
    case False{}:
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), False{}, cf(cs, q, rel, o, id, Nat.is_eq(F.relation_code(q), F.relation_code(rel)), {==}, ein, inr)) : {F.field(PT, rel, id) == Bool.pick(Unit -> Maybe<&2, Nat>, _, u => Some{s}, u => F.field(t, rel, id))(Unit{}) : Maybe<&2, Nat>}
      ih

# A field reads only facts of its own relation.
def field_proj(+cs: List<&2, Nat>, xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +inr: {Sub.nat_member(cs, F.relation_code(rel)) == True{} : Bool}) -> {F.field(P.proj(cs, xs), rel, id) == F.field(xs, rel, id) : Maybe<&2, Nat>}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      fp_step(cs, q, o, s, v, P.proj(cs, t), t, rel, id, Sub.nat_member(cs, F.relation_code(q)), {==}, field_proj(cs, t, rel, id, inr), inr)
