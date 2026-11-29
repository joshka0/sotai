import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as R
import ../laws/subjects-groups.bend as Groups
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./tm-inv.bend as TI
import ./tm-snd.bend as TS
import ./tm-mc.bend as MC
import ./tm-es.bend as ES
import ./tm-step.bend as ST
import ./tm-cmp.bend as TC

# A group on a path to u has u as a member.
def top(+xs: List<&2, T.Fact>, +g: Nat, +u: Nat, +ps: List<&2, Nat>, v: {TS.vp(xs, u, ps, g) == True{} : Bool}) -> {Sub.member(xs, g, u) == True{} : Bool}:
  TC.cstep(Sub.group_hit(xs, g, u, True{}), List.length(&2, T.Fact, xs), xs, g, Nil{}, Nil{}, u, {==}, nh0 => TC.cmp(List.length(&2, T.Fact, xs), Sub.fresh_ids(List.append(&2, Nat, Nil{}, Sub.group_children(Sub.member_edges(xs, g))), g <> Nil{}), xs, g <> Nil{}, u, ps, g, v, ST.mt(xs, g, Nil{}, Nil{}, g, L.or_true_r2(Sub.nat_member(Nil{}, g), Sub.nat_member(g <> Nil{}, g), TS.mg(g, Nil{}))), Ox.and_true(TI.sub(Sub.group_children(Sub.member_edges(xs, g)), g <> Nil{}, Sub.fresh_ids(List.append(&2, Nat, Nil{}, Sub.group_children(Sub.member_edges(xs, g))), g <> Nil{})), TI.closed(Nil{}, xs, g <> Nil{}, Sub.fresh_ids(List.append(&2, Nat, Nil{}, Sub.group_children(Sub.member_edges(xs, g))), g <> Nil{})), ST.st_head(xs, g, Nil{}, Nil{}), {==}), Ox.and_true(Bool.not(Sub.group_hit(xs, g, u, True{})), TI.allnh(Nil{}, xs, u), L.not_false(Sub.group_hit(xs, g, u, True{}), nh0), {==}), ES.afi(List.append(&2, Nat, Nil{}, Sub.group_children(Sub.member_edges(xs, g))), g <> Nil{}, xs, ES.aap(Nil{}, Sub.group_children(Sub.member_edges(xs, g)), xs, {==}, ES.ce(xs, g))), ES.fi_ns(List.append(&2, Nat, Nil{}, Sub.group_children(Sub.member_edges(xs, g))), g <> Nil{}), MC.mc_le(xs, g <> Nil{})))

def edb(K: Bool, A: Bool, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +g: Nat, +h: Nat, eA: {Nat.is_eq(s, h) == A : Bool}, e: {((K && A) && Nat.is_eq(v, 0n)) || F.has(t, T.Fact{T.MemberGroup{}, g, h, 0n}) == True{} : Bool}, ih: {F.has(t, T.Fact{T.MemberGroup{}, g, h, 0n}) == True{} : Bool} -> {Sub.nat_member(Sub.group_children(Sub.member_edges(t, g)), h) == True{} : Bool}) -> {Sub.nat_member(Sub.group_children(List.filter.put(T.Fact, T.Fact{r, o, s, v}, Sub.member_edges(t, g), K)), h) == True{} : Bool}:
  match K A:
    case True{} True{}:
      %Equal.sym(Bool, Nat.is_eq(s, h), True{}, eA) : {_ || Sub.nat_member(Sub.group_children(Sub.member_edges(t, g)), h) == True{} : Bool}
      {==}
    case True{} False{}:
      L.or_true_r2(Nat.is_eq(s, h), Sub.nat_member(Sub.group_children(Sub.member_edges(t, g)), h), ih(e))
    case False{} _:
      ih(e)

# A member edge names its child group.
def ed(xs: List<&2, T.Fact>, +g: Nat, +h: Nat, e: {F.has(xs, T.Fact{T.MemberGroup{}, g, h, 0n}) == True{} : Bool}) -> {Sub.nat_member(Sub.group_children(Sub.member_edges(xs, g)), h) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({Sub.nat_member(Sub.group_children(Sub.member_edges(Nil{}, g)), h) == True{} : Bool}, e)
    case T.Fact{+r, +o, +s, +v} <> +t:
      edb(Nat.is_eq(F.relation_code(r), 8n) && Nat.is_eq(o, g), Nat.is_eq(s, h), r, o, s, v, t, g, h, {==}, e, x => ed(t, g, h, x))

def at_h(+xs: List<&2, T.Fact>, +g: Nat, -h: Nat, -z: Nat, eq: {h == z : Nat}, e: {Sub.nat_member(Sub.group_children(Sub.member_edges(xs, g)), h) == True{} : Bool}) -> {Sub.nat_member(Sub.group_children(Sub.member_edges(xs, g)), z) == True{} : Bool}:
  %eq : {Sub.nat_member(Sub.group_children(Sub.member_edges(xs, g)), _) == True{} : Bool}
  e

def tml(+xs: List<&2, T.Fact>, +g: Nat, +h: Nat, +u: Nat, edge: {F.has(xs, T.Fact{T.MemberGroup{}, g, h, 0n}) == True{} : Bool}, member: {Sub.member(xs, h, u) == True{} : Bool}) -> {Sub.member(xs, g, u) == True{} : Bool}:
  TS.snd(1n+List.length(&2, T.Fact, xs), xs, h <> Nil{}, Nil{}, u, {Sub.member(xs, g, u) == True{} : Bool}, +z => +ps => v => m => top(xs, g, u, z <> ps, Ox.and_true(Sub.nat_member(Sub.group_children(Sub.member_edges(xs, g)), z), TS.vp(xs, u, ps, z), at_h(xs, g, h, z, N.eq_of_is_eq(h, z, ST.orf(Nat.is_eq(h, z), False{}, {==}, m)), ed(xs, g, h, edge)), v)), member)

def Groups.transitive_membership(s, valid, g, h, u, edge, member):
  tml(R.snapshot(s), g, h, u, edge, member)
