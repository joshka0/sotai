import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/roles.bend as Roles
import ../laws/move-progress.bend as MP
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox

def ot(+xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, -o: Nat, -a: Nat, e: {o == a : Nat}, oa: {MP.on_parent_chains(xs, S, root, d, a) == True{} : Bool}) -> {MP.on_parent_chains(xs, S, root, d, o) == True{} : Bool}:
  %Equal.sym(Nat, o, a, e) : {MP.on_parent_chains(xs, S, root, d, _) == True{} : Bool}
  oa

def vi(+r: T.Relation, +o: Nat, +s: Nat, +xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, -G: Type, el: {Bool.not(((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o)) || (Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s))) == True{} : Bool}, x: {((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o)) == True{} : Bool}) -> G:
  L.clash(G, ((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o)) || (Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s)), L.or_true_l((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o), Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s), x), L.not_true(((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o)) || (Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s)), el))

def nx_rc(c1: Bool, c2: Bool, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, +xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, +a: Nat, e1: {Nat.is_eq(F.relation_code(r), 16n) == c1 : Bool}, e2: {Nat.is_eq(o, a) == c2 : Bool}, el: {Bool.not(((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o)) || (Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s))) == True{} : Bool}, oa: {MP.on_parent_chains(xs, S, root, d, a) == True{} : Bool}) -> {((c1 && c2) && Nat.is_eq(s, 0n)) && Nat.is_eq(v, 0n) == False{} : Bool}:
  match c1 c2:
    case True{} True{}:
      vi(r, o, s, xs, S, root, d, {((True{} && True{}) && Nat.is_eq(s, 0n)) && Nat.is_eq(v, 0n) == False{} : Bool}, el, Ox.and_true(((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n), MP.on_parent_chains(xs, S, root, d, o), L.or_true_l((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n), Nat.is_eq(F.relation_code(r), 17n), L.or_true_r2(Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n), Nat.is_eq(F.relation_code(r), 16n), e1)), ot(xs, S, root, d, o, a, N.eq_of_is_eq(o, a, e2), oa)))
    case True{} False{}:
      {==}
    case False{} _:
      {==}

# No chain node carries this flag.
def nx_r(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, +a: Nat, e: {MP.neutral_chains(scan, xs, S, root, d) == True{} : Bool}, +oa: {MP.on_parent_chains(xs, S, root, d, a) == True{} : Bool}) -> {F.has(scan, T.Fact{T.Restricted{}, a, 0n, 0n}) == False{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      Ox.or_false(((Nat.is_eq(F.relation_code(r), 16n) && Nat.is_eq(o, a)) && Nat.is_eq(s, 0n)) && Nat.is_eq(v, 0n), F.has(t, T.Fact{T.Restricted{}, a, 0n, 0n}), nx_rc(Nat.is_eq(F.relation_code(r), 16n), Nat.is_eq(o, a), r, o, s, v, xs, S, root, d, a, {==}, {==}, L.and_l(Bool.not(((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o)) || (Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s))), MP.neutral_chains(t, xs, S, root, d), e2), oa), nx_r(t, xs, S, root, d, a, L.and_r(Bool.not(((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o)) || (Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s))), MP.neutral_chains(t, xs, S, root, d), e2), oa))

def nx_pc(c1: Bool, c2: Bool, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, +xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, +a: Nat, e1: {Nat.is_eq(F.relation_code(r), 17n) == c1 : Bool}, e2: {Nat.is_eq(o, a) == c2 : Bool}, el: {Bool.not(((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o)) || (Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s))) == True{} : Bool}, oa: {MP.on_parent_chains(xs, S, root, d, a) == True{} : Bool}) -> {((c1 && c2) && Nat.is_eq(s, 0n)) && Nat.is_eq(v, 0n) == False{} : Bool}:
  match c1 c2:
    case True{} True{}:
      vi(r, o, s, xs, S, root, d, {((True{} && True{}) && Nat.is_eq(s, 0n)) && Nat.is_eq(v, 0n) == False{} : Bool}, el, Ox.and_true(((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n), MP.on_parent_chains(xs, S, root, d, o), L.or_true_r2((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n), Nat.is_eq(F.relation_code(r), 17n), e1), ot(xs, S, root, d, o, a, N.eq_of_is_eq(o, a, e2), oa)))
    case True{} False{}:
      {==}
    case False{} _:
      {==}

# No chain node carries this flag.
def nx_p(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, +a: Nat, e: {MP.neutral_chains(scan, xs, S, root, d) == True{} : Bool}, +oa: {MP.on_parent_chains(xs, S, root, d, a) == True{} : Bool}) -> {F.has(scan, T.Fact{T.Published{}, a, 0n, 0n}) == False{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      Ox.or_false(((Nat.is_eq(F.relation_code(r), 17n) && Nat.is_eq(o, a)) && Nat.is_eq(s, 0n)) && Nat.is_eq(v, 0n), F.has(t, T.Fact{T.Published{}, a, 0n, 0n}), nx_pc(Nat.is_eq(F.relation_code(r), 17n), Nat.is_eq(o, a), r, o, s, v, xs, S, root, d, a, {==}, {==}, L.and_l(Bool.not(((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o)) || (Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s))), MP.neutral_chains(t, xs, S, root, d), e2), oa), nx_p(t, xs, S, root, d, a, L.and_r(Bool.not(((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o)) || (Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s))), MP.neutral_chains(t, xs, S, root, d), e2), oa))
