import Base
import ../kernel/types.bend as T
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./tm-lib.bend as TL

# A path of child groups from z that ends in a group holding u.
def vp(+xs: List<&2, T.Fact>, +u: Nat, ps: List<&2, Nat>, +z: Nat) -> Bool:
  match ps:
    case Nil{}:
      Sub.group_hit(xs, z, u, True{})
    case +z2 <> rest:
      Sub.nat_member(Sub.group_children(Sub.member_edges(xs, z)), z2) && vp(xs, u, rest, z2)

def mg(+g: Nat, +rest: List<&2, Nat>) -> {Sub.nat_member(g <> rest, g) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(g, g), True{}, N.is_eq_refl(g)) : {_ || Sub.nat_member(rest, g) == True{} : Bool}
  {==}

def ta(+a: List<&2, Nat>, +b: List<&2, Nat>, +x: Nat, e: {Sub.nat_member(List.append(&2, Nat, a, b), x) == True{} : Bool}) -> {Sub.nat_member(a, x) || Sub.nat_member(b, x) == True{} : Bool}:
  %TL.app_m(a, b, x) : {_ == True{} : Bool}
  e

def sk2(c: Bool, +xs: List<&2, T.Fact>, +u: Nat, +g: Nat, +rest: List<&2, Nat>, +z: Nat, +ps: List<&2, Nat>, -G: Type, ec: {Sub.nat_member(rest, z) == c : Bool}, k: @z: Nat -> @ps: List<&2, Nat> -> {vp(xs, u, ps, z) == True{} : Bool} -> {Sub.nat_member(g <> rest, z) == True{} : Bool} -> G, v: {vp(xs, u, ps, z) == True{} : Bool}, m: {c || Sub.nat_member(Sub.group_children(Sub.member_edges(xs, g)), z) == True{} : Bool}) -> G:
  match c:
    case True{}:
      k(z, ps, v, L.or_true_r2(Nat.is_eq(g, z), Sub.nat_member(rest, z), ec))
    case False{}:
      k(g, z <> ps, Ox.and_true(Sub.nat_member(Sub.group_children(Sub.member_edges(xs, g)), z), vp(xs, u, ps, z), m, v), mg(g, rest))

def sb(b: Bool, +p: Nat, +xs: List<&2, T.Fact>, +g: Nat, +rest: List<&2, Nat>, +seen: List<&2, Nat>, +u: Nat, -G: Type, eb: {Sub.group_hit(xs, g, u, True{}) == b : Bool}, k: @z: Nat -> @ps: List<&2, Nat> -> {vp(xs, u, ps, z) == True{} : Bool} -> {Sub.nat_member(g <> rest, z) == True{} : Bool} -> G, e: {b || Sub.group_walk(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, u, True{}) == True{} : Bool}, rec: (@z: Nat -> @ps: List<&2, Nat> -> {vp(xs, u, ps, z) == True{} : Bool} -> {Sub.nat_member(Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), z) == True{} : Bool} -> G) -> {Sub.group_walk(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, u, True{}) == True{} : Bool} -> G) -> G:
  match b:
    case True{}:
      k(g, Nil{}, eb, mg(g, rest))
    case False{}:
      rec(+z => +ps => v => m => sk2(Sub.nat_member(rest, z), xs, u, g, rest, z, ps, G, {==}, k, v, ta(rest, Sub.group_children(Sub.member_edges(xs, g)), z, TL.fi_sub(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen, z, m))), e)

# A walk that finds u starts a path to a group holding u.
def snd(f: Nat, +xs: List<&2, T.Fact>, fr: List<&2, Nat>, +seen: List<&2, Nat>, +u: Nat, -G: Type, k: @z: Nat -> @ps: List<&2, Nat> -> {vp(xs, u, ps, z) == True{} : Bool} -> {Sub.nat_member(fr, z) == True{} : Bool} -> G, e: {Sub.group_walk(f, xs, fr, seen, u, True{}) == True{} : Bool}) -> G:
  match f fr:
    case 0n _:
      L.absurd_ft(G, e)
    case 1n+p Nil{}:
      L.absurd_ft(G, e)
    case 1n+(+p) +g <> +rest:
      sb(Sub.group_hit(xs, g, u, True{}), p, xs, g, rest, seen, u, G, {==}, k, e, k2 => e2 => snd(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, u, G, k2, e2))
