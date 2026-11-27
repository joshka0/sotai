import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/roles.bend as Roles
import ../laws/move-progress.bend as MP
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./sv-nx.bend as NX


def ndc(c1: Bool, c2: Bool, c3: Bool, +r: T.Relation, +o: Nat, +s: Nat, +u: Nat, +Lx: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, +a: Nat, e1: {Nat.is_eq(o, a) == c1 : Bool}, e2: {Nat.is_eq(F.relation_code(r), 14n) == c2 : Bool}, e3: {Nat.is_eq(F.relation_code(r), 15n) == c3 : Bool}, el: {Bool.not(((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o)) || (Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s))) == True{} : Bool}, oa: {MP.on_parent_chains(xs, S, root, d, a) == True{} : Bool}) -> {c1 && ((c2 && Nat.is_eq(s, u)) || (c3 && Sub.member(Lx, s, u))) == False{} : Bool}:
  match c1 c2 c3:
    case False{} _ _:
      {==}
    case True{} True{} _:
      NX.vi(r, o, s, xs, S, root, d, {True{} && ((True{} && Nat.is_eq(s, u)) || (c3 && Sub.member(Lx, s, u))) == False{} : Bool}, el, Ox.and_true(((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n), MP.on_parent_chains(xs, S, root, d, o), L.or_true_l((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n), Nat.is_eq(F.relation_code(r), 17n), L.or_true_l(Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n), Nat.is_eq(F.relation_code(r), 16n), L.or_true_l(Nat.is_eq(F.relation_code(r), 14n), Nat.is_eq(F.relation_code(r), 15n), e2))), NX.ot(xs, S, root, d, o, a, N.eq_of_is_eq(o, a, e1), oa)))
    case True{} False{} True{}:
      NX.vi(r, o, s, xs, S, root, d, {True{} && ((False{} && Nat.is_eq(s, u)) || (True{} && Sub.member(Lx, s, u))) == False{} : Bool}, el, Ox.and_true(((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n), MP.on_parent_chains(xs, S, root, d, o), L.or_true_l((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n), Nat.is_eq(F.relation_code(r), 17n), L.or_true_l(Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n), Nat.is_eq(F.relation_code(r), 16n), L.or_true_r2(Nat.is_eq(F.relation_code(r), 14n), Nat.is_eq(F.relation_code(r), 15n), e3))), NX.ot(xs, S, root, d, o, a, N.eq_of_is_eq(o, a, e1), oa)))
    case True{} False{} False{}:
      {==}

# No chain node carries a direct grant.
def nx_d(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, +Lx: List<&2, T.Fact>, +u: Nat, +a: Nat, e: {MP.neutral_chains(scan, xs, S, root, d) == True{} : Bool}, +oa: {MP.on_parent_chains(xs, S, root, d, a) == True{} : Bool}) -> {Roles.direct(scan, Lx, u, a) == 0n : Nat}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      %Equal.sym(Bool, Nat.is_eq(o, a) && ((Nat.is_eq(F.relation_code(r), 14n) && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), 15n) && Sub.member(Lx, s, u))), False{}, ndc(Nat.is_eq(o, a), Nat.is_eq(F.relation_code(r), 14n), Nat.is_eq(F.relation_code(r), 15n), r, o, s, u, Lx, xs, S, root, d, a, {==}, {==}, {==}, L.and_l(Bool.not(((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o)) || (Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s))), MP.neutral_chains(t, xs, S, root, d), e2), oa)) : {Nat.max(Bool.pick(Nat, _, v, 0n), Roles.direct(t, Lx, u, a)) == 0n : Nat}
      nx_d(t, xs, S, root, d, Lx, u, a, L.and_r(Bool.not(((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o)) || (Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s))), MP.neutral_chains(t, xs, S, root, d), e2), oa)

def af(a: Bool, -b: Bool, ea: {a == True{} : Bool}, e: {a && b == False{} : Bool}) -> {b == False{} : Bool}:
  match a:
    case True{}:
      e
    case False{}:
      L.absurd_ft({b == False{} : Bool}, ea)

def ntc(c: Bool, +r: T.Relation, +o: Nat, +s: Nat, +t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, +l: Nat, ec: {Nat.is_eq(F.relation_code(r), 23n) && Nat.is_eq(o, l) == c : Bool}, ex: {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, T.LinkTarget{}, l))(Unit{})) == True{} : Bool}, el: {Bool.not(((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o)) || (Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s))) == True{} : Bool}, ih: {F.exists(F.field(t, T.LinkTarget{}, l)) == True{} : Bool} -> {MP.on_parent_chains(xs, S, root, d, F.number(F.field(t, T.LinkTarget{}, l))) == False{} : Bool}) -> {MP.on_parent_chains(xs, S, root, d, F.number(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, T.LinkTarget{}, l))(Unit{}))) == False{} : Bool}:
  match c:
    case True{}:
      af(Nat.is_eq(F.relation_code(r), 23n), MP.on_parent_chains(xs, S, root, d, s), L.and_l(Nat.is_eq(F.relation_code(r), 23n), Nat.is_eq(o, l), ec), L.or_false_r((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o), Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s), L.not_true(((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o)) || (Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s)), el)))
    case False{}:
      ih(ex)

# No link targets a chain node.
def nx_t(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, +l: Nat, e: {MP.neutral_chains(scan, xs, S, root, d) == True{} : Bool}, ex: {F.exists(F.field(scan, T.LinkTarget{}, l)) == True{} : Bool}) -> {MP.on_parent_chains(xs, S, root, d, F.number(F.field(scan, T.LinkTarget{}, l))) == False{} : Bool}:
  match scan:
    case Nil{}:
      L.absurd_ft({MP.on_parent_chains(xs, S, root, d, F.number(F.field(Nil{}, T.LinkTarget{}, l))) == False{} : Bool}, ex)
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      ntc(Nat.is_eq(F.relation_code(r), 23n) && Nat.is_eq(o, l), r, o, s, t, xs, S, root, d, l, {==}, ex, L.and_l(Bool.not(((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o)) || (Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s))), MP.neutral_chains(t, xs, S, root, d), e2), y => nx_t(t, xs, S, root, d, l, L.and_r(Bool.not(((((Nat.is_eq(F.relation_code(r), 14n) || Nat.is_eq(F.relation_code(r), 15n)) || Nat.is_eq(F.relation_code(r), 16n)) || Nat.is_eq(F.relation_code(r), 17n)) && MP.on_parent_chains(xs, S, root, d, o)) || (Nat.is_eq(F.relation_code(r), 23n) && MP.on_parent_chains(xs, S, root, d, s))), MP.neutral_chains(t, xs, S, root, d), e2), y))
