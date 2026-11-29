import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox

# No restriction origin names resource r.
def norg(scan: List<&2, T.Fact>, +r: Nat) -> Bool:
  match scan:
    case Nil{}:
      True{}
    case T.Fact{+q, o, s, v} <> t:
      Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)) && norg(t, r)

def nf_pick(c: Bool, -s: Nat, -t: List<&2, T.Fact>, +r: Nat, e: {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, T.RestrictGrant{}, r))(Unit{})) == False{} : Bool}, ih: {F.exists(F.field(t, T.RestrictGrant{}, r)) == False{} : Bool} -> {norg(t, r) == True{} : Bool}) -> {Bool.not(c) && norg(t, r) == True{} : Bool}:
  match c:
    case True{}:
      L.absurd({Bool.not(True{}) && norg(t, r) == True{} : Bool}, e)
    case False{}:
      ih(e)

# Without an origin field there is no origin fact.
def none_norg(scan: List<&2, T.Fact>, +r: Nat, e: {F.exists(F.field(scan, T.RestrictGrant{}, r)) == False{} : Bool}) -> {norg(scan, r) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      nf_pick(Nat.is_eq(F.relation_code(q), F.relation_code(T.RestrictGrant{})) && Nat.is_eq(o, r), s, t, r, e, x => none_norg(t, r, x))

def fn_pick(c: Bool, -s: Nat, -t: List<&2, T.Fact>, +r: Nat, e: {Bool.not(c) && norg(t, r) == True{} : Bool}, ih: {norg(t, r) == True{} : Bool} -> {F.field(t, T.RestrictGrant{}, r) == None{} : Maybe<&2, Nat>}) -> {Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, T.RestrictGrant{}, r))(Unit{}) == None{} : Maybe<&2, Nat>}:
  match c:
    case True{}:
      L.absurd_ft({Some{s} == None{} : Maybe<&2, Nat>}, e)
    case False{}:
      ih(e)

def norg_none(scan: List<&2, T.Fact>, +r: Nat, e: {norg(scan, r) == True{} : Bool}) -> {F.field(scan, T.RestrictGrant{}, r) == None{} : Maybe<&2, Nat>}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      fn_pick(Nat.is_eq(F.relation_code(q), F.relation_code(T.RestrictGrant{})) && Nat.is_eq(o, r), s, t, r, e, x => norg_none(t, r, x))

def ng_cons(h: T.Fact, -D: List<&2, T.Fact>, +r: Nat, eh: {norg([h], r) == True{} : Bool}, ed: {norg(D, r) == True{} : Bool}) -> {norg(h <> D, r) == True{} : Bool}:
  match h:
    case T.Fact{+q, +o, +s, +v}:
      Ox.and_true(Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)), norg(D, r), L.and_l(Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)), True{}, eh), ed)

def ng_hd(h: T.Fact, -t: List<&2, T.Fact>, +r: Nat, e: {norg(h <> t, r) == True{} : Bool}) -> {norg([h], r) == True{} : Bool}:
  match h:
    case T.Fact{+q, +o, +s, +v}:
      Ox.and_true(Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)), True{}, L.and_l(Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)), norg(t, r), e), {==})

def ng_head(+h: T.Fact, -t: List<&2, T.Fact>, +r: Nat, e: {norg(h <> t, r) == True{} : Bool}) -> {norg([h], r) == True{} : Bool}:
  ng_hd(h, t, r, e)

def ng_tail(h: T.Fact, -t: List<&2, T.Fact>, +r: Nat, e: {norg(h <> t, r) == True{} : Bool}) -> {norg(t, r) == True{} : Bool}:
  match h:
    case T.Fact{+q, +o, +s, +v}:
      L.and_r(Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)), norg(t, r), e)

def ng_fp(+h: T.Fact, -D: List<&2, T.Fact>, K: Bool, +r: Nat, eh: {norg([h], r) == True{} : Bool}, ed: {norg(D, r) == True{} : Bool}) -> {norg(List.filter.put(T.Fact, h, D, K), r) == True{} : Bool}:
  match K:
    case True{}:
      ng_cons(h, D, r, eh, ed)
    case False{}:
      ed
