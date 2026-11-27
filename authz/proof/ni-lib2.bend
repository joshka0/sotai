import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/allocation.bend as A
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./proj.bend as P
import ./ni-lib.bend as NL

def nid_ge1(xs: List<&2, T.Fact>) -> {Nat.is_ge(A.next_id(xs), 1n) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      N.ge_trans(Nat.max(Bool.pick(Nat, F.same_relation(r, T.UsedId{}), 1n+o, 1n), A.next_id(t)), A.next_id(t), 1n, Nat.max_ge_r(Bool.pick(Nat, F.same_relation(r, T.UsedId{}), 1n+o, 1n), A.next_id(t)), nid_ge1(t))

def max1(k: Nat, e: {Nat.is_ge(k, 1n) == True{} : Bool}) -> {Nat.max(1n, k) == k : Nat}:
  match k:
    case 0n:
      L.absurd_ft({Nat.max(1n, 0n) == 0n : Nat}, e)
    case 1n+p:
      {==}

def nm_t(+c: List<&2, Nat>, -a: Nat, -b: Nat, e: {a == b : Nat}, h: {Sub.nat_member(c, b) == True{} : Bool}) -> {Sub.nat_member(c, a) == True{} : Bool}:
  %Equal.sym(Nat, a, b, e) : {Sub.nat_member(c, _) == True{} : Bool}
  h

def nu_off(+c: List<&2, Nat>, +r: T.Relation, b: Bool, eb: {Nat.is_eq(F.relation_code(r), 29n) == b : Bool}, nin: {Sub.nat_member(c, F.relation_code(r)) == False{} : Bool}, in29: {Sub.nat_member(c, 29n) == True{} : Bool}) -> {F.same_relation(r, T.UsedId{}) == False{} : Bool}:
  match b:
    case True{}:
      L.clash({F.same_relation(r, T.UsedId{}) == False{} : Bool}, Sub.nat_member(c, F.relation_code(r)), nm_t(c, F.relation_code(r), 29n, N.eq_of_is_eq(F.relation_code(r), 29n, eb), in29), nin)
    case False{}:
      eb

def np_step(+c: List<&2, Nat>, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, -PT: List<&2, T.Fact>, +t: List<&2, T.Fact>, IN: Bool, ein: {Sub.nat_member(c, F.relation_code(r)) == IN : Bool}, ih: {A.next_id(PT) == A.next_id(t) : Nat}, in29: {Sub.nat_member(c, 29n) == True{} : Bool}) -> {A.next_id(List.filter.put(T.Fact, T.Fact{r, o, s, v}, PT, IN)) == A.next_id(T.Fact{r, o, s, v} <> t) : Nat}:
  match IN:
    case True{}:
      %ih : {Nat.max(Bool.pick(Nat, F.same_relation(r, T.UsedId{}), 1n+o, 1n), A.next_id(PT)) == Nat.max(Bool.pick(Nat, F.same_relation(r, T.UsedId{}), 1n+o, 1n), _) : Nat}
      {==}
    case False{}:
      %Equal.sym(Bool, F.same_relation(r, T.UsedId{}), False{}, nu_off(c, r, Nat.is_eq(F.relation_code(r), 29n), {==}, ein, in29)) : {A.next_id(PT) == Nat.max(Bool.pick(Nat, _, 1n+o, 1n), A.next_id(t)) : Nat}
      %Equal.sym(Nat, Nat.max(1n, A.next_id(t)), A.next_id(t), max1(A.next_id(t), nid_ge1(t))) : {A.next_id(PT) == _ : Nat}
      ih

# The next free id only reads reserved ids.
def nid_proj(+c: List<&2, Nat>, xs: List<&2, T.Fact>, +in29: {Sub.nat_member(c, 29n) == True{} : Bool}) -> {A.next_id(P.proj(c, xs)) == A.next_id(xs) : Nat}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      np_step(c, r, o, s, v, P.proj(c, t), t, Sub.nat_member(c, F.relation_code(r)), {==}, nid_proj(c, t, in29), in29)

def ni_proj(+xs: List<&2, T.Fact>) -> {NL.NI(xs) == NL.allr(A.next_id(P.proj(NL.NC(), xs)), P.proj(NL.NC(), xs)) : Bool}:
  %Equal.sym(Nat, A.next_id(P.proj(NL.NC(), xs)), A.next_id(xs), nid_proj(NL.NC(), xs, {==})) : {NL.allr(A.next_id(xs), xs) == NL.allr(_, P.proj(NL.NC(), xs)) : Bool}
  %Equal.sym(Bool, NL.allr(A.next_id(xs), P.proj(NL.NC(), xs)), NL.allr(A.next_id(xs), xs), NL.allr_proj(A.next_id(xs), xs)) : {NL.allr(A.next_id(xs), xs) == _ : Bool}
  {==}

# Commands that leave node and reserved-id facts alone keep the invariant.
def ni_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, fr: {P.proj(NL.NC(), ys) == P.proj(NL.NC(), xs) : List<&2, T.Fact>}, e: {NL.NI(xs) == True{} : Bool}) -> {NL.NI(ys) == True{} : Bool}:
  %Equal.sym(Bool, NL.NI(ys), NL.allr(A.next_id(P.proj(NL.NC(), ys)), P.proj(NL.NC(), ys)), ni_proj(ys)) : {_ == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(NL.NC(), ys), P.proj(NL.NC(), xs), fr) : {NL.allr(A.next_id(_), _) == True{} : Bool}
  %ni_proj(xs) : {_ == True{} : Bool}
  e
