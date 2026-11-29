import Base
import ../kernel/types.bend as T
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./tm-lib.bend as TL
import ./tm-inv.bend as TI
import ./tm-snd.bend as TS

def orf(P: Bool, q: Bool, eq: {q == False{} : Bool}, e: {P || q == True{} : Bool}) -> {P == True{} : Bool}:
  match P q:
    case True{} _:
      {==}
    case False{} True{}:
      L.absurd({False{} == True{} : Bool}, eq)
    case False{} False{}:
      e

def orc(a: Bool, b: Bool, e: {a || b == True{} : Bool}) -> {b || a == True{} : Bool}:
  match a b:
    case True{} True{}:
      {==}
    case True{} False{}:
      {==}
    case False{} _:
      L.or_true_l(b, False{}, e)

def inapp(+a: List<&2, Nat>, +b: List<&2, Nat>, +x: Nat, e: {Sub.nat_member(a, x) == True{} : Bool}) -> {Sub.nat_member(List.append(&2, Nat, a, b), x) == True{} : Bool}:
  %Equal.sym(Bool, Sub.nat_member(List.append(&2, Nat, a, b), x), Sub.nat_member(a, x) || Sub.nat_member(b, x), TL.app_m(a, b, x)) : {_ == True{} : Bool}
  L.or_true_l(Sub.nat_member(a, x), Sub.nat_member(b, x), e)

def inapr(+a: List<&2, Nat>, +b: List<&2, Nat>, +x: Nat, e: {Sub.nat_member(b, x) == True{} : Bool}) -> {Sub.nat_member(List.append(&2, Nat, a, b), x) == True{} : Bool}:
  %Equal.sym(Bool, Sub.nat_member(List.append(&2, Nat, a, b), x), Sub.nat_member(a, x) || Sub.nat_member(b, x), TL.app_m(a, b, x)) : {_ == True{} : Bool}
  L.or_true_r2(Sub.nat_member(a, x), Sub.nat_member(b, x), e)

def mtb(b1: Bool, b2: Bool, +xs: List<&2, T.Fact>, +g: Nat, +rest: List<&2, Nat>, +seen: List<&2, Nat>, +x: Nat, eb1: {Sub.nat_member(seen, x) == b1 : Bool}, eb2: {Nat.is_eq(g, x) == b2 : Bool}, e: {b1 || (b2 || Sub.nat_member(rest, x)) == True{} : Bool}) -> {(b2 || b1) || Sub.nat_member(Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), x) == True{} : Bool}:
  match b1 b2:
    case True{} True{}:
      {==}
    case True{} False{}:
      {==}
    case False{} True{}:
      {==}
    case False{} False{}:
      orf(Sub.nat_member(Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), x), Sub.nat_member(seen, x), eb1, TL.rw(Sub.nat_member(Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), x), Sub.nat_member(seen, x), Nat.is_eq(g, x), eb2, TL.fi_cov(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen, x, inapp(rest, Sub.group_children(Sub.member_edges(xs, g)), x, e))))

# A seen or waiting group stays seen or waiting after one step.
def mt(+xs: List<&2, T.Fact>, +g: Nat, +rest: List<&2, Nat>, +seen: List<&2, Nat>, +x: Nat, e: {Sub.nat_member(seen, x) || Sub.nat_member(g <> rest, x) == True{} : Bool}) -> {Sub.nat_member(g <> seen, x) || Sub.nat_member(Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), x) == True{} : Bool}:
  mtb(Sub.nat_member(seen, x), Nat.is_eq(g, x), xs, g, rest, seen, x, {==}, {==}, e)

def st_sub(cs: List<&2, Nat>, +xs: List<&2, T.Fact>, +g: Nat, +rest: List<&2, Nat>, +seen: List<&2, Nat>, e: {TI.sub(cs, seen, g <> rest) == True{} : Bool}) -> {TI.sub(cs, g <> seen, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen)) == True{} : Bool}:
  match cs:
    case Nil{}:
      {==}
    case +c <> +t:
      +e2 = e
      Ox.and_true(Sub.nat_member(g <> seen, c) || Sub.nat_member(Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), c), TI.sub(t, g <> seen, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen)), mt(xs, g, rest, seen, c, L.and_l(Sub.nat_member(seen, c) || Sub.nat_member(g <> rest, c), TI.sub(t, seen, g <> rest), e2)), st_sub(t, xs, g, rest, seen, L.and_r(Sub.nat_member(seen, c) || Sub.nat_member(g <> rest, c), TI.sub(t, seen, g <> rest), e2)))

def st_cl(scan: List<&2, Nat>, +xs: List<&2, T.Fact>, +g: Nat, +rest: List<&2, Nat>, +seen: List<&2, Nat>, e: {TI.closed(scan, xs, seen, g <> rest) == True{} : Bool}) -> {TI.closed(scan, xs, g <> seen, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen)) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case +z <> +t:
      +e2 = e
      Ox.and_true(TI.sub(Sub.group_children(Sub.member_edges(xs, z)), g <> seen, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen)), TI.closed(t, xs, g <> seen, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen)), st_sub(Sub.group_children(Sub.member_edges(xs, z)), xs, g, rest, seen, L.and_l(TI.sub(Sub.group_children(Sub.member_edges(xs, z)), seen, g <> rest), TI.closed(t, xs, seen, g <> rest), e2)), st_cl(t, xs, g, rest, seen, L.and_r(TI.sub(Sub.group_children(Sub.member_edges(xs, z)), seen, g <> rest), TI.closed(t, xs, seen, g <> rest), e2)))

def allin(cs: List<&2, Nat>, +Lx: List<&2, Nat>) -> Bool:
  match cs:
    case Nil{}:
      True{}
    case +c <> t:
      Sub.nat_member(Lx, c) && allin(t, Lx)

def aiw(zs: List<&2, Nat>, +h: Nat, +Lx: List<&2, Nat>, e: {allin(zs, Lx) == True{} : Bool}) -> {allin(zs, h <> Lx) == True{} : Bool}:
  match zs:
    case Nil{}:
      {==}
    case +z <> +t:
      +e2 = e
      Ox.and_true(Sub.nat_member(h <> Lx, z), allin(t, h <> Lx), L.or_true_r2(Nat.is_eq(h, z), Sub.nat_member(Lx, z), L.and_l(Sub.nat_member(Lx, z), allin(t, Lx), e2)), aiw(t, h, Lx, L.and_r(Sub.nat_member(Lx, z), allin(t, Lx), e2)))

def ai_refl(cs: List<&2, Nat>) -> {allin(cs, cs) == True{} : Bool}:
  match cs:
    case Nil{}:
      {==}
    case +h <> +t:
      Ox.and_true(Sub.nat_member(h <> t, h), allin(t, h <> t), TS.mg(h, t), aiw(t, h, t, ai_refl(t)))

def ai_app(zs: List<&2, Nat>, +a: List<&2, Nat>, +b: List<&2, Nat>, e: {allin(zs, b) == True{} : Bool}) -> {allin(zs, List.append(&2, Nat, a, b)) == True{} : Bool}:
  match zs:
    case Nil{}:
      {==}
    case +z <> +t:
      +e2 = e
      Ox.and_true(Sub.nat_member(List.append(&2, Nat, a, b), z), allin(t, List.append(&2, Nat, a, b)), inapr(a, b, z, L.and_l(Sub.nat_member(b, z), allin(t, b), e2)), ai_app(t, a, b, L.and_r(Sub.nat_member(b, z), allin(t, b), e2)))

def shl(cs: List<&2, Nat>, +Lx: List<&2, Nat>, +S: List<&2, Nat>, e: {allin(cs, Lx) == True{} : Bool}) -> {TI.sub(cs, S, Sub.fresh_ids(Lx, S)) == True{} : Bool}:
  match cs:
    case Nil{}:
      {==}
    case +c <> +t:
      +e2 = e
      Ox.and_true(Sub.nat_member(S, c) || Sub.nat_member(Sub.fresh_ids(Lx, S), c), TI.sub(t, S, Sub.fresh_ids(Lx, S)), orc(Sub.nat_member(Sub.fresh_ids(Lx, S), c), Sub.nat_member(S, c), TL.fi_cov(Lx, S, c, L.and_l(Sub.nat_member(Lx, c), allin(t, Lx), e2))), shl(t, Lx, S, L.and_r(Sub.nat_member(Lx, c), allin(t, Lx), e2)))

# The children of the visited group are seen or waiting.
def st_head(+xs: List<&2, T.Fact>, +g: Nat, +rest: List<&2, Nat>, +seen: List<&2, Nat>) -> {TI.sub(Sub.group_children(Sub.member_edges(xs, g)), g <> seen, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen)) == True{} : Bool}:
  shl(Sub.group_children(Sub.member_edges(xs, g)), List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen, ai_app(Sub.group_children(Sub.member_edges(xs, g)), rest, Sub.group_children(Sub.member_edges(xs, g)), ai_refl(Sub.group_children(Sub.member_edges(xs, g)))))
