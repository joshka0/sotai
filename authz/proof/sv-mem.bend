import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/roles.bend as Roles
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./tm-snd.bend as TS
import ./tm-step.bend as ST
import ./tm-law.bend as TLW
import ./sv-fr.bend as FR

def mcv(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +z: Nat, +z2: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, e: {Sub.nat_member(Sub.group_children(Sub.member_edges(F.set_field(xs, rel, root, d, 0n), z)), z2) == True{} : Bool}) -> {Sub.nat_member(Sub.group_children(Sub.member_edges(xs, z)), z2) == True{} : Bool}:
  %FR.me_eq(xs, rel, root, d, z, kr) : {Sub.nat_member(Sub.group_children(_), z2) == True{} : Bool}
  e

def mcu(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +z: Nat, +z2: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, e: {Sub.nat_member(Sub.group_children(Sub.member_edges(xs, z)), z2) == True{} : Bool}) -> {Sub.nat_member(Sub.group_children(Sub.member_edges(F.set_field(xs, rel, root, d, 0n), z)), z2) == True{} : Bool}:
  %Equal.sym(List<&2, T.Fact>, Sub.member_edges(F.set_field(xs, rel, root, d, 0n), z), Sub.member_edges(xs, z), FR.me_eq(xs, rel, root, d, z, kr)) : {Sub.nat_member(Sub.group_children(_), z2) == True{} : Bool}
  e

def vpt(ps: List<&2, Nat>, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +u: Nat, +z: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, v: {TS.vp(F.set_field(xs, rel, root, d, 0n), u, ps, z) == True{} : Bool}) -> {TS.vp(xs, u, ps, z) == True{} : Bool}:
  match ps:
    case Nil{}:
      %FR.hit_eq(xs, rel, root, d, z, u, kr) : {_ == True{} : Bool}
      v
    case +z2 <> +rest:
      +v2 = v
      Ox.and_true(Sub.nat_member(Sub.group_children(Sub.member_edges(xs, z)), z2), TS.vp(xs, u, rest, z2), mcv(xs, rel, root, d, z, z2, kr, L.and_l(Sub.nat_member(Sub.group_children(Sub.member_edges(F.set_field(xs, rel, root, d, 0n), z)), z2), TS.vp(F.set_field(xs, rel, root, d, 0n), u, rest, z2), v2)), vpt(rest, xs, rel, root, d, u, z2, kr, L.and_r(Sub.nat_member(Sub.group_children(Sub.member_edges(F.set_field(xs, rel, root, d, 0n), z)), z2), TS.vp(F.set_field(xs, rel, root, d, 0n), u, rest, z2), v2)))

def vpu(ps: List<&2, Nat>, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +u: Nat, +z: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, v: {TS.vp(xs, u, ps, z) == True{} : Bool}) -> {TS.vp(F.set_field(xs, rel, root, d, 0n), u, ps, z) == True{} : Bool}:
  match ps:
    case Nil{}:
      %Equal.sym(Bool, Sub.group_hit(F.set_field(xs, rel, root, d, 0n), z, u, True{}), Sub.group_hit(xs, z, u, True{}), FR.hit_eq(xs, rel, root, d, z, u, kr)) : {_ == True{} : Bool}
      v
    case +z2 <> +rest:
      +v2 = v
      Ox.and_true(Sub.nat_member(Sub.group_children(Sub.member_edges(F.set_field(xs, rel, root, d, 0n), z)), z2), TS.vp(F.set_field(xs, rel, root, d, 0n), u, rest, z2), mcu(xs, rel, root, d, z, z2, kr, L.and_l(Sub.nat_member(Sub.group_children(Sub.member_edges(xs, z)), z2), TS.vp(xs, u, rest, z2), v2)), vpu(rest, xs, rel, root, d, u, z2, kr, L.and_r(Sub.nat_member(Sub.group_children(Sub.member_edges(xs, z)), z2), TS.vp(xs, u, rest, z2), v2)))

def vpc(+xs: List<&2, T.Fact>, +u: Nat, +ps: List<&2, Nat>, -g: Nat, -z: Nat, e: {g == z : Nat}, v: {TS.vp(xs, u, ps, z) == True{} : Bool}) -> {TS.vp(xs, u, ps, g) == True{} : Bool}:
  %Equal.sym(Nat, g, z, e) : {TS.vp(xs, u, ps, _) == True{} : Bool}
  v

def beq(a: Bool, b: Bool, f: {a == True{} : Bool} -> {b == True{} : Bool}, g: {b == True{} : Bool} -> {a == True{} : Bool}) -> {a == b : Bool}:
  match a b:
    case True{} True{}:
      {==}
    case True{} False{}:
      L.absurd_ft({True{} == False{} : Bool}, f({==}))
    case False{} True{}:
      L.absurd_ft({False{} == True{} : Bool}, g({==}))
    case False{} False{}:
      {==}

# A move keeps every group membership.
def mem_eq(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +g: Nat, +u: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}) -> {Sub.member(F.set_field(xs, rel, root, d, 0n), g, u) == Sub.member(xs, g, u) : Bool}:
  beq(Sub.member(F.set_field(xs, rel, root, d, 0n), g, u), Sub.member(xs, g, u), e => TS.snd(1n+List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)), F.set_field(xs, rel, root, d, 0n), g <> Nil{}, Nil{}, u, {Sub.member(xs, g, u) == True{} : Bool}, +z => +ps => v => m => TLW.top(xs, g, u, ps, vpc(xs, u, ps, g, z, N.eq_of_is_eq(g, z, ST.orf(Nat.is_eq(g, z), False{}, {==}, m)), vpt(ps, xs, rel, root, d, u, z, kr, v))), e), e => TS.snd(1n+List.length(&2, T.Fact, xs), xs, g <> Nil{}, Nil{}, u, {Sub.member(F.set_field(xs, rel, root, d, 0n), g, u) == True{} : Bool}, +z => +ps => v => m => TLW.top(F.set_field(xs, rel, root, d, 0n), g, u, ps, vpc(F.set_field(xs, rel, root, d, 0n), u, ps, g, z, N.eq_of_is_eq(g, z, ST.orf(Nat.is_eq(g, z), False{}, {==}, m)), vpu(ps, xs, rel, root, d, u, z, kr, v))), e))

def pk00(c: Bool) -> {Bool.pick(Nat, c, 0n, 0n) == 0n : Nat}:
  match c:
    case True{}:
      {==}
    case False{}:
      {==}

def tc(+c: Nat, -a: Nat, -b: Nat, eq: {a == b : Nat}, e: {Nat.is_eq(b, c) == False{} : Bool}) -> {Nat.is_eq(a, c) == False{} : Bool}:
  %Equal.sym(Nat, a, b, eq) : {Nat.is_eq(_, c) == False{} : Bool}
  e

def drk(K: Bool, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +D: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +Lx: List<&2, T.Fact>, +u: Nat, +y: Nat, eK: {Bool.not(F.same_relation(r, rel) && Nat.is_eq(o, root)) == K : Bool}, n14: {Nat.is_eq(F.relation_code(rel), 14n) == False{} : Bool}, n15: {Nat.is_eq(F.relation_code(rel), 15n) == False{} : Bool}, ih: {Roles.direct(D, Lx, u, y) == Roles.direct(t, Lx, u, y) : Nat}) -> {Roles.direct(List.filter.put(T.Fact, T.Fact{r, o, s, v}, D, K), Lx, u, y) == Nat.max(Bool.pick(Nat, Nat.is_eq(o, y) && ((Nat.is_eq(F.relation_code(r), 14n) && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), 15n) && Sub.member(Lx, s, u))), v, 0n), Roles.direct(t, Lx, u, y)) : Nat}:
  match K:
    case True{}:
      %Equal.sym(Nat, Roles.direct(D, Lx, u, y), Roles.direct(t, Lx, u, y), ih) : {Nat.max(Bool.pick(Nat, Nat.is_eq(o, y) && ((Nat.is_eq(F.relation_code(r), 14n) && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), 15n) && Sub.member(Lx, s, u))), v, 0n), _) == Nat.max(Bool.pick(Nat, Nat.is_eq(o, y) && ((Nat.is_eq(F.relation_code(r), 14n) && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), 15n) && Sub.member(Lx, s, u))), v, 0n), Roles.direct(t, Lx, u, y)) : Nat}
      {==}
    case False{}:
      +sr = L.not_true_t(F.same_relation(r, rel) && Nat.is_eq(o, root), eK)
      +ec = N.eq_of_is_eq(F.relation_code(r), F.relation_code(rel), L.and_l(F.same_relation(r, rel), Nat.is_eq(o, root), sr))
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 14n), False{}, tc(14n, F.relation_code(r), F.relation_code(rel), ec, n14)) : {Roles.direct(D, Lx, u, y) == Nat.max(Bool.pick(Nat, Nat.is_eq(o, y) && ((_ && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), 15n) && Sub.member(Lx, s, u))), v, 0n), Roles.direct(t, Lx, u, y)) : Nat}
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 15n), False{}, tc(15n, F.relation_code(r), F.relation_code(rel), ec, n15)) : {Roles.direct(D, Lx, u, y) == Nat.max(Bool.pick(Nat, Nat.is_eq(o, y) && (False{} || (_ && Sub.member(Lx, s, u))), v, 0n), Roles.direct(t, Lx, u, y)) : Nat}
      %Equal.sym(Bool, Nat.is_eq(o, y) && False{}, False{}, L.and_false_r(Nat.is_eq(o, y), False{}, {==})) : {Roles.direct(D, Lx, u, y) == Nat.max(Bool.pick(Nat, _, v, 0n), Roles.direct(t, Lx, u, y)) : Nat}
      ih

def dr_df(xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +Lx: List<&2, T.Fact>, +u: Nat, +y: Nat, +n14: {Nat.is_eq(F.relation_code(rel), 14n) == False{} : Bool}, +n15: {Nat.is_eq(F.relation_code(rel), 15n) == False{} : Bool}) -> {Roles.direct(F.drop_field(xs, rel, root), Lx, u, y) == Roles.direct(xs, Lx, u, y) : Nat}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      drk(Bool.not(F.same_relation(r, rel) && Nat.is_eq(o, root)), r, o, s, v, t, F.drop_field(t, rel, root), rel, root, Lx, u, y, {==}, n14, n15, dr_df(t, rel, root, Lx, u, y, n14, n15))

def drm(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +u: Nat, +y: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}) -> {Roles.direct(scan, F.set_field(xs, rel, root, d, 0n), u, y) == Roles.direct(scan, xs, u, y) : Nat}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      %Equal.sym(Bool, Sub.member(F.set_field(xs, rel, root, d, 0n), s, u), Sub.member(xs, s, u), mem_eq(xs, rel, root, d, s, u, kr)) : {Nat.max(Bool.pick(Nat, Nat.is_eq(o, y) && ((Nat.is_eq(F.relation_code(r), 14n) && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), 15n) && _)), v, 0n), Roles.direct(t, F.set_field(xs, rel, root, d, 0n), u, y)) == Nat.max(Bool.pick(Nat, Nat.is_eq(o, y) && ((Nat.is_eq(F.relation_code(r), 14n) && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), 15n) && Sub.member(xs, s, u))), v, 0n), Roles.direct(t, xs, u, y)) : Nat}
      %Equal.sym(Nat, Roles.direct(t, F.set_field(xs, rel, root, d, 0n), u, y), Roles.direct(t, xs, u, y), drm(t, xs, rel, root, d, u, y, kr)) : {Nat.max(Bool.pick(Nat, Nat.is_eq(o, y) && ((Nat.is_eq(F.relation_code(r), 14n) && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), 15n) && Sub.member(xs, s, u))), v, 0n), _) == Nat.max(Bool.pick(Nat, Nat.is_eq(o, y) && ((Nat.is_eq(F.relation_code(r), 14n) && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), 15n) && Sub.member(xs, s, u))), v, 0n), Roles.direct(t, xs, u, y)) : Nat}
      {==}

# A move keeps every direct grant role.
def dr_eq(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +u: Nat, +y: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}) -> {Roles.direct(F.set_field(xs, rel, root, d, 0n), F.set_field(xs, rel, root, d, 0n), u, y) == Roles.direct(xs, xs, u, y) : Nat}:
  %Equal.sym(Nat, Bool.pick(Nat, Nat.is_eq(root, y) && ((Nat.is_eq(F.relation_code(rel), 14n) && Nat.is_eq(d, u)) || (Nat.is_eq(F.relation_code(rel), 15n) && Sub.member(F.set_field(xs, rel, root, d, 0n), d, u))), 0n, 0n), 0n, pk00(Nat.is_eq(root, y) && ((Nat.is_eq(F.relation_code(rel), 14n) && Nat.is_eq(d, u)) || (Nat.is_eq(F.relation_code(rel), 15n) && Sub.member(F.set_field(xs, rel, root, d, 0n), d, u))))) : {Nat.max(_, Roles.direct(F.drop_field(xs, rel, root), F.set_field(xs, rel, root, d, 0n), u, y)) == Roles.direct(xs, xs, u, y) : Nat}
  %Equal.sym(Nat, Roles.direct(F.drop_field(xs, rel, root), F.set_field(xs, rel, root, d, 0n), u, y), Roles.direct(xs, F.set_field(xs, rel, root, d, 0n), u, y), dr_df(xs, rel, root, F.set_field(xs, rel, root, d, 0n), u, y, FR.nc(rel, 14n, kr, {==}, {==}), FR.nc(rel, 15n, kr, {==}, {==}))) : {_ == Roles.direct(xs, xs, u, y) : Nat}
  drm(xs, xs, rel, root, d, u, y, kr)
