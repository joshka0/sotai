import Base
import ../kernel/types.bend as T
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./tm-inv.bend as TI
import ./tm-snd.bend as TS
import ./tm-mc.bend as MC
import ./tm-es.bend as ES
import ./tm-step.bend as ST

# With no frontier left, no path can start among the seen groups.
def emp(ps: List<&2, Nat>, +xs: List<&2, T.Fact>, +u: Nat, +seen: List<&2, Nat>, +z: Nat, -G: Type, v: {TS.vp(xs, u, ps, z) == True{} : Bool}, m: {Sub.nat_member(seen, z) == True{} : Bool}, +cl: {TI.closed(seen, xs, seen, Nil{}) == True{} : Bool}, +nh: {TI.allnh(seen, xs, u) == True{} : Bool}) -> G:
  match ps:
    case Nil{}:
      L.clash(G, Sub.group_hit(xs, z, u, True{}), v, L.not_true(Sub.group_hit(xs, z, u, True{}), TI.g_nh(seen, z, xs, u, nh, m)))
    case +z2 <> +rest:
      +v2 = v
      emp(rest, xs, u, seen, z2, G, L.and_r(Sub.nat_member(Sub.group_children(Sub.member_edges(xs, z)), z2), TS.vp(xs, u, rest, z2), v2), ST.orf(Sub.nat_member(seen, z2), False{}, {==}, TI.g_sb(Sub.group_children(Sub.member_edges(xs, z)), z2, seen, Nil{}, TI.g_cl(seen, z, xs, seen, Nil{}, cl, m), L.and_l(Sub.nat_member(Sub.group_children(Sub.member_edges(xs, z)), z2), TS.vp(xs, u, rest, z2), v2))), cl, nh)

def cstep(b: Bool, +p: Nat, +xs: List<&2, T.Fact>, +g: Nat, +rest: List<&2, Nat>, +seen: List<&2, Nat>, +u: Nat, eb: {Sub.group_hit(xs, g, u, True{}) == b : Bool}, rec: {Sub.group_hit(xs, g, u, True{}) == False{} : Bool} -> {Sub.group_walk(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, u, True{}) == True{} : Bool}) -> {b || Sub.group_walk(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, u, True{}) == True{} : Bool}:
  match b:
    case True{}:
      {==}
    case False{}:
      rec(eb)

# The walk reaches every group on a path from its frontier or seen set.
def cmp(f: Nat, fr: List<&2, Nat>, +xs: List<&2, T.Fact>, +seen: List<&2, Nat>, +u: Nat, +ps: List<&2, Nat>, +z: Nat, v: {TS.vp(xs, u, ps, z) == True{} : Bool}, inz: {Sub.nat_member(seen, z) || Sub.nat_member(fr, z) == True{} : Bool}, +cl: {TI.closed(seen, xs, seen, fr) == True{} : Bool}, +nh: {TI.allnh(seen, xs, u) == True{} : Bool}, +ae: {TI.alles(fr, xs) == True{} : Bool}, +an: {TI.allns(fr, seen) == True{} : Bool}, fu: {Nat.is_ge(f, MC.mc(xs, seen)) == True{} : Bool}) -> {Sub.group_walk(f, xs, fr, seen, u, True{}) == True{} : Bool}:
  match f fr:
    case 0n Nil{}:
      emp(ps, xs, u, seen, z, {Sub.group_walk(0n, xs, Nil{}, seen, u, True{}) == True{} : Bool}, v, ST.orf(Sub.nat_member(seen, z), False{}, {==}, inz), cl, nh)
    case 0n +g <> +rest:
      L.absurd_ft({Sub.group_walk(0n, xs, g <> rest, seen, u, True{}) == True{} : Bool}, N.ge_trans(0n, MC.mc(xs, seen), 1n+MC.mc(xs, g <> seen), fu, MC.md(xs, seen, g, L.not_true(Sub.nat_member(seen, g), L.and_l(Bool.not(Sub.nat_member(seen, g)), TI.allns(rest, seen), an)), L.and_l(TI.es(xs, g), TI.alles(rest, xs), ae))))
    case 1n+p Nil{}:
      emp(ps, xs, u, seen, z, {Sub.group_walk(1n+p, xs, Nil{}, seen, u, True{}) == True{} : Bool}, v, ST.orf(Sub.nat_member(seen, z), False{}, {==}, inz), cl, nh)
    case 1n+(+p) +g <> +rest:
      cstep(Sub.group_hit(xs, g, u, True{}), p, xs, g, rest, seen, u, {==}, nh0 => cmp(p, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), xs, g <> seen, u, ps, z, v, ST.mt(xs, g, rest, seen, z, inz), Ox.and_true(TI.sub(Sub.group_children(Sub.member_edges(xs, g)), g <> seen, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen)), TI.closed(seen, xs, g <> seen, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen)), ST.st_head(xs, g, rest, seen), ST.st_cl(seen, xs, g, rest, seen, cl)), Ox.and_true(Bool.not(Sub.group_hit(xs, g, u, True{})), TI.allnh(seen, xs, u), L.not_false(Sub.group_hit(xs, g, u, True{}), nh0), nh), ES.afi(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen, xs, ES.aap(rest, Sub.group_children(Sub.member_edges(xs, g)), xs, L.and_r(TI.es(xs, g), TI.alles(rest, xs), ae), ES.ce(xs, g))), ES.fi_ns(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), N.ge_trans(1n+p, MC.mc(xs, seen), 1n+MC.mc(xs, g <> seen), fu, MC.md(xs, seen, g, L.not_true(Sub.nat_member(seen, g), L.and_l(Bool.not(Sub.nat_member(seen, g)), TI.allns(rest, seen), an)), L.and_l(TI.es(xs, g), TI.alles(rest, xs), ae)))))
