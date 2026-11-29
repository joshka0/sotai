import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./order.bend as O
import ./rc-anc.bend as RA
import ./rc-anc2.bend as RA2

def pk(c1: Bool, +c2: Bool, +v: Nat, f: {c1 == True{} : Bool} -> {c2 == True{} : Bool}) -> {Nat.is_le(Bool.pick(Nat, c1, v, 0n), Bool.pick(Nat, c2, v, 0n)) == True{} : Bool}:
  match c1:
    case True{}:
      %Equal.sym(Bool, c2, True{}, f({==})) : {Nat.is_le(v, Bool.pick(Nat, _, v, 0n)) == True{} : Bool}
      O.le_refl(v)
    case False{}:
      O.le_zero(Bool.pick(Nat, c2, v, 0n))

def on_path(+xs: List<&2, T.Fact>, +u: Nat, +id: Nat, +barrier: Nat, +r: Nat, +q: T.Relation, +o: Nat, +t: Nat, b1: {Tree.beneath(xs, barrier, id) == True{} : Bool}, b2: {Tree.beneath(xs, id, r) == True{} : Bool}, e: {Nat.is_eq(o, id) && ((Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantUser{})) && Nat.is_eq(t, u)) || (Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantGroup{})) && Sub.member(xs, t, u))) == True{} : Bool}) -> {Tree.beneath(xs, barrier, o) && Tree.beneath(xs, o, r) && ((Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantUser{})) && Nat.is_eq(t, u)) || (Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantGroup{})) && Sub.member(xs, t, u))) == True{} : Bool}:
  +e2 = e
  %Equal.sym(Nat, o, id, N.eq_of_is_eq(o, id, L.and_l(Nat.is_eq(o, id), (Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantUser{})) && Nat.is_eq(t, u)) || (Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantGroup{})) && Sub.member(xs, t, u)), e2))) : {Tree.beneath(xs, barrier, _) && Tree.beneath(xs, _, r) && ((Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantUser{})) && Nat.is_eq(t, u)) || (Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantGroup{})) && Sub.member(xs, t, u))) == True{} : Bool}
  Ox.and_true(Tree.beneath(xs, barrier, id) && Tree.beneath(xs, id, r), (Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantUser{})) && Nat.is_eq(t, u)) || (Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantGroup{})) && Sub.member(xs, t, u)), Ox.and_true(Tree.beneath(xs, barrier, id), Tree.beneath(xs, id, r), b1, b2), L.and_r(Nat.is_eq(o, id), (Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantUser{})) && Nat.is_eq(t, u)) || (Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantGroup{})) && Sub.member(xs, t, u)), e2))

# Grants on a node between barrier and target count below the barrier.
def dir_le(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat, +barrier: Nat, +r: Nat, +b1: {Tree.beneath(xs, barrier, id) == True{} : Bool}, +b2: {Tree.beneath(xs, id, r) == True{} : Bool}) -> {Nat.is_le(Roles.direct(scan, xs, u, id), S.below_grants(scan, xs, u, barrier, r)) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +t, +v} <> +rest:
      O.max_mono(Bool.pick(Nat, Nat.is_eq(o, id) && ((Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantUser{})) && Nat.is_eq(t, u)) || (Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantGroup{})) && Sub.member(xs, t, u))), v, 0n), Roles.direct(rest, xs, u, id), Bool.pick(Nat, Tree.beneath(xs, barrier, o) && Tree.beneath(xs, o, r) && ((Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantUser{})) && Nat.is_eq(t, u)) || (Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantGroup{})) && Sub.member(xs, t, u))), v, 0n), S.below_grants(rest, xs, u, barrier, r), pk(Nat.is_eq(o, id) && ((Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantUser{})) && Nat.is_eq(t, u)) || (Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantGroup{})) && Sub.member(xs, t, u))), Tree.beneath(xs, barrier, o) && Tree.beneath(xs, o, r) && ((Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantUser{})) && Nat.is_eq(t, u)) || (Nat.is_eq(F.relation_code(q), F.relation_code(T.GrantGroup{})) && Sub.member(xs, t, u))), v, e => on_path(xs, u, id, barrier, r, q, o, t, b1, b2, e)), dir_le(rest, xs, u, id, barrier, r, b1, b2))

def add_s(p: Nat, +j: Nat) -> {Nat.add(p, 1n+j) == 1n+Nat.add(p, j) : Nat}:
  match p:
    case 0n:
      {==}
    case 1n+k:
      %Equal.sym(Nat, Nat.add(k, 1n+j), 1n+Nat.add(k, j), add_s(k, j)) : {1n+_ == 1n+1n+Nat.add(k, j) : Nat}
      {==}

def add_z(p: Nat) -> {Nat.add(p, 0n) == p : Nat}:
  match p:
    case 0n:
      {==}
    case 1n+k:
      %Equal.sym(Nat, Nat.add(k, 0n), k, add_z(k)) : {1n+_ == 1n+k : Nat}
      {==}

def ge_add(a: Nat, +b: Nat) -> {Nat.is_ge(Nat.add(a, b), a) == True{} : Bool}:
  match a:
    case 0n:
      N.ge_zero(b)
    case 1n+k:
      ge_add(k, b)

def ge_s1(n: Nat) -> {Nat.is_ge(1n+n, n) == True{} : Bool}:
  match n:
    case 0n:
      {==}
    case 1n+p:
      ge_s1(p)

def ge_add2(a: Nat, +b: Nat) -> {Nat.is_ge(Nat.add(a, b), b) == True{} : Bool}:
  match a:
    case 0n:
      Nat.ge_refl(b)
    case 1n+(+k):
      N.ge_trans(1n+Nat.add(k, b), Nat.add(k, b), b, ge_s1(Nat.add(k, b)), ge_add2(k, b))

def ge_add_l(+a: Nat, +b: Nat, +k: Nat, e: {Nat.is_ge(k, Nat.add(a, b)) == True{} : Bool}) -> {Nat.is_ge(k, a) == True{} : Bool}:
  N.ge_trans(k, Nat.add(a, b), a, e, ge_add(a, b))

def ge_add_r(+a: Nat, +b: Nat, +k: Nat, e: {Nat.is_ge(k, Nat.add(a, b)) == True{} : Bool}) -> {Nat.is_ge(k, b) == True{} : Bool}:
  N.ge_trans(k, Nat.add(a, b), b, e, ge_add2(a, b))
