import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./tm-inv.bend as TI

def aws(+h: T.Fact, +t: List<&2, T.Fact>, +z: Nat, e: {TI.es(t, z) == True{} : Bool}) -> {TI.es(h <> t, z) == True{} : Bool}:
  match h:
    case T.Fact{+r, +o, +s, +v}:
      L.or_true_r2(Nat.is_eq(F.relation_code(r), 8n) && Nat.is_eq(z, s), TI.es(t, z), e)

def aw(zs: List<&2, Nat>, +h: T.Fact, +t: List<&2, T.Fact>, e: {TI.alles(zs, t) == True{} : Bool}) -> {TI.alles(zs, h <> t) == True{} : Bool}:
  match zs:
    case Nil{}:
      {==}
    case +z <> +rest:
      +e2 = e
      Ox.and_true(TI.es(h <> t, z), TI.alles(rest, h <> t), aws(h, t, z, L.and_l(TI.es(t, z), TI.alles(rest, t), e2)), aw(rest, h, t, L.and_r(TI.es(t, z), TI.alles(rest, t), e2)))

def ceb(K: Bool, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +g: Nat, eK: {Nat.is_eq(F.relation_code(r), 8n) && Nat.is_eq(o, g) == K : Bool}, ih: {TI.alles(Sub.group_children(Sub.member_edges(t, g)), t) == True{} : Bool}) -> {TI.alles(Sub.group_children(List.filter.put(T.Fact, T.Fact{r, o, s, v}, Sub.member_edges(t, g), K)), T.Fact{r, o, s, v} <> t) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(TI.es(T.Fact{r, o, s, v} <> t, s), TI.alles(Sub.group_children(Sub.member_edges(t, g)), T.Fact{r, o, s, v} <> t), L.or_true_l(Nat.is_eq(F.relation_code(r), 8n) && Nat.is_eq(s, s), TI.es(t, s), Ox.and_true(Nat.is_eq(F.relation_code(r), 8n), Nat.is_eq(s, s), L.and_l(Nat.is_eq(F.relation_code(r), 8n), Nat.is_eq(o, g), eK), N.is_eq_refl(s))), aw(Sub.group_children(Sub.member_edges(t, g)), T.Fact{r, o, s, v}, t, ih))
    case False{}:
      aw(Sub.group_children(Sub.member_edges(t, g)), T.Fact{r, o, s, v}, t, ih)

# Every child group of g is named by some member edge.
def ce(scan: List<&2, T.Fact>, +g: Nat) -> {TI.alles(Sub.group_children(Sub.member_edges(scan, g)), scan) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      ceb(Nat.is_eq(F.relation_code(r), 8n) && Nat.is_eq(o, g), r, o, s, v, t, g, {==}, ce(t, g))

def aap(a: List<&2, Nat>, +b: List<&2, Nat>, +xs: List<&2, T.Fact>, ea: {TI.alles(a, xs) == True{} : Bool}, eb: {TI.alles(b, xs) == True{} : Bool}) -> {TI.alles(List.append(&2, Nat, a, b), xs) == True{} : Bool}:
  match a:
    case Nil{}:
      eb
    case +z <> +t:
      +ea2 = ea
      Ox.and_true(TI.es(xs, z), TI.alles(List.append(&2, Nat, t, b), xs), L.and_l(TI.es(xs, z), TI.alles(t, xs), ea2), aap(t, b, xs, L.and_r(TI.es(xs, z), TI.alles(t, xs), ea2), eb))

def afk(K: Bool, +h: Nat, +D: List<&2, Nat>, +xs: List<&2, T.Fact>, eh: {TI.es(xs, h) == True{} : Bool}, ed: {TI.alles(D, xs) == True{} : Bool}) -> {TI.alles(List.filter.put(Nat, h, D, K), xs) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(TI.es(xs, h), TI.alles(D, xs), eh, ed)
    case False{}:
      ed

def afi(ids: List<&2, Nat>, +S: List<&2, Nat>, +xs: List<&2, T.Fact>, e: {TI.alles(ids, xs) == True{} : Bool}) -> {TI.alles(Sub.fresh_ids(ids, S), xs) == True{} : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      afk(Bool.not(Sub.nat_member(S, h)), h, Sub.fresh_ids(t, h <> S), xs, L.and_l(TI.es(xs, h), TI.alles(t, xs), e2), afi(t, h <> S, xs, L.and_r(TI.es(xs, h), TI.alles(t, xs), e2)))

def nw(a: Bool, -b: Bool, e: {Bool.not(a || b) == True{} : Bool}) -> {Bool.not(b) == True{} : Bool}:
  match a:
    case True{}:
      L.absurd_ft({Bool.not(b) == True{} : Bool}, e)
    case False{}:
      e

def nsw(zs: List<&2, Nat>, +h: Nat, +S: List<&2, Nat>, e: {TI.allns(zs, h <> S) == True{} : Bool}) -> {TI.allns(zs, S) == True{} : Bool}:
  match zs:
    case Nil{}:
      {==}
    case +z <> +t:
      +e2 = e
      Ox.and_true(Bool.not(Sub.nat_member(S, z)), TI.allns(t, S), nw(Nat.is_eq(h, z), Sub.nat_member(S, z), L.and_l(Bool.not(Sub.nat_member(h <> S, z)), TI.allns(t, h <> S), e2)), nsw(t, h, S, L.and_r(Bool.not(Sub.nat_member(h <> S, z)), TI.allns(t, h <> S), e2)))

def nsk(K: Bool, +h: Nat, +D: List<&2, Nat>, +S: List<&2, Nat>, eK: {Bool.not(Sub.nat_member(S, h)) == K : Bool}, ed: {TI.allns(D, S) == True{} : Bool}) -> {TI.allns(List.filter.put(Nat, h, D, K), S) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(Bool.not(Sub.nat_member(S, h)), TI.allns(D, S), eK, ed)
    case False{}:
      ed

# Fresh ids are never already seen.
def fi_ns(ids: List<&2, Nat>, +S: List<&2, Nat>) -> {TI.allns(Sub.fresh_ids(ids, S), S) == True{} : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +h <> +t:
      nsk(Bool.not(Sub.nat_member(S, h)), h, Sub.fresh_ids(t, h <> S), S, {==}, nsw(Sub.fresh_ids(t, h <> S), h, S, fi_ns(t, h <> S)))
