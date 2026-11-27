import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./has.bend as H
import ./facts-lib.bend as FL
import ./ts-lib.bend as TS

def GW() -> List<&2, Nat>:
  [0n, 1n, 7n, 8n, 32n, 33n]

def hx(+cs: List<&2, Nat>, +L0: List<&2, T.Fact>, +x: T.Fact, inx: {P.in_fact(cs, x) == True{} : Bool}) -> {F.has(L0, x) == F.has(P.proj(cs, L0), x) : Bool}:
  %Equal.sym(Bool, F.has(P.proj(cs, L0), x), F.has(L0, x) && P.in_fact(cs, x), P.has_proj(cs, L0, x)) : {F.has(L0, x) == _ : Bool}
  %Equal.sym(Bool, P.in_fact(cs, x), True{}, inx) : {F.has(L0, x) == F.has(L0, x) && _ : Bool}
  Equal.sym(Bool, F.has(L0, x) && True{}, F.has(L0, x), H.andt(F.has(L0, x)))

# Facts of listed relations read the same in lists with the same projection.
def has_eq(+cs: List<&2, Nat>, +L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, +x: T.Fact, +inx: {P.in_fact(cs, x) == True{} : Bool}, fr: {P.proj(cs, L1) == P.proj(cs, L2) : List<&2, T.Fact>}) -> {F.has(L1, x) == F.has(L2, x) : Bool}:
  %Equal.sym(Bool, F.has(L1, x), F.has(P.proj(cs, L1), x), hx(cs, L1, x, inx)) : {_ == F.has(L2, x) : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(cs, L1), P.proj(cs, L2), fr) : {F.has(_, x) == F.has(L2, x) : Bool}
  Equal.sym(Bool, F.has(L2, x), F.has(P.proj(cs, L2), x), hx(cs, L2, x, inx))

def act_eq(+L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, +u: Nat, +fr: {P.proj(GW(), L1) == P.proj(GW(), L2) : List<&2, T.Fact>}) -> {Sub.active(L1, u) == Sub.active(L2, u) : Bool}:
  %Equal.sym(Bool, F.has(L1, T.Fact{T.KnownUser{}, u, 0n, 0n}), F.has(L2, T.Fact{T.KnownUser{}, u, 0n, 0n}), has_eq(GW(), L1, L2, T.Fact{T.KnownUser{}, u, 0n, 0n}, {==}, fr)) : {_ && F.flag(L1, T.Active{}, u) && Bool.not(F.flag(L1, T.SyncDisabled{}, u) || F.flag(L1, T.LocalDisabled{}, u)) == Sub.active(L2, u) : Bool}
  %Equal.sym(Bool, F.has(L1, T.Fact{T.Active{}, u, 0n, 0n}), F.has(L2, T.Fact{T.Active{}, u, 0n, 0n}), has_eq(GW(), L1, L2, T.Fact{T.Active{}, u, 0n, 0n}, {==}, fr)) : {F.flag(L2, T.KnownUser{}, u) && _ && Bool.not(F.flag(L1, T.SyncDisabled{}, u) || F.flag(L1, T.LocalDisabled{}, u)) == Sub.active(L2, u) : Bool}
  %Equal.sym(Bool, F.has(L1, T.Fact{T.SyncDisabled{}, u, 0n, 0n}), F.has(L2, T.Fact{T.SyncDisabled{}, u, 0n, 0n}), has_eq(GW(), L1, L2, T.Fact{T.SyncDisabled{}, u, 0n, 0n}, {==}, fr)) : {F.flag(L2, T.KnownUser{}, u) && F.flag(L2, T.Active{}, u) && Bool.not(_ || F.flag(L1, T.LocalDisabled{}, u)) == Sub.active(L2, u) : Bool}
  %Equal.sym(Bool, F.has(L1, T.Fact{T.LocalDisabled{}, u, 0n, 0n}), F.has(L2, T.Fact{T.LocalDisabled{}, u, 0n, 0n}), has_eq(GW(), L1, L2, T.Fact{T.LocalDisabled{}, u, 0n, 0n}, {==}, fr)) : {F.flag(L2, T.KnownUser{}, u) && F.flag(L2, T.Active{}, u) && Bool.not(F.flag(L2, T.SyncDisabled{}, u) || _) == Sub.active(L2, u) : Bool}
  {==}

def mp(IN: Bool, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, +PT: List<&2, T.Fact>, -t: List<&2, T.Fact>, +g: Nat, ein: {Sub.nat_member(GW(), F.relation_code(r)) == IN : Bool}, ih: {Sub.member_edges(PT, g) == Sub.member_edges(t, g) : List<&2, T.Fact>}) -> {Sub.member_edges(List.filter.put(T.Fact, T.Fact{r, o, s, v}, PT, IN), g) == Sub.member_edges(T.Fact{r, o, s, v} <> t, g) : List<&2, T.Fact>}:
  match IN:
    case True{}:
      %ih : {List.filter.put(T.Fact, T.Fact{r, o, s, v}, Sub.member_edges(PT, g), Nat.is_eq(F.relation_code(r), 8n) && Nat.is_eq(o, g)) == List.filter.put(T.Fact, T.Fact{r, o, s, v}, _, Nat.is_eq(F.relation_code(r), 8n) && Nat.is_eq(o, g)) : List<&2, T.Fact>}
      {==}
    case False{}:
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 8n) && Nat.is_eq(o, g), False{}, TS.cf(GW(), r, T.MemberGroup{}, o, g, Nat.is_eq(F.relation_code(r), 8n), {==}, ein, {==})) : {Sub.member_edges(PT, g) == List.filter.put(T.Fact, T.Fact{r, o, s, v}, Sub.member_edges(t, g), _) : List<&2, T.Fact>}
      ih

def me_pj(L0: List<&2, T.Fact>, +g: Nat) -> {Sub.member_edges(P.proj(GW(), L0), g) == Sub.member_edges(L0, g) : List<&2, T.Fact>}:
  match L0:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      mp(Sub.nat_member(GW(), F.relation_code(r)), r, o, s, v, P.proj(GW(), t), t, g, {==}, me_pj(t, g))

def me_eq(+L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, +g: Nat, fr: {P.proj(GW(), L1) == P.proj(GW(), L2) : List<&2, T.Fact>}) -> {Sub.member_edges(L1, g) == Sub.member_edges(L2, g) : List<&2, T.Fact>}:
  %me_pj(L1, g) : {_ == Sub.member_edges(L2, g) : List<&2, T.Fact>}
  %Equal.sym(List<&2, T.Fact>, P.proj(GW(), L1), P.proj(GW(), L2), fr) : {Sub.member_edges(_, g) == Sub.member_edges(L2, g) : List<&2, T.Fact>}
  me_pj(L2, g)

def hit_eq(users: Bool, +L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, +g: Nat, +target: Nat, +fr: {P.proj(GW(), L1) == P.proj(GW(), L2) : List<&2, T.Fact>}) -> {Sub.group_hit(L1, g, target, users) == Sub.group_hit(L2, g, target, users) : Bool}:
  match users:
    case True{}:
      %Equal.sym(Bool, Sub.active(L1, target), Sub.active(L2, target), act_eq(L1, L2, target, fr)) : {_ && (Nat.is_eq(g, 0n) || F.has(L1, T.Fact{T.MemberUser{}, g, target, 0n})) == Sub.group_hit(L2, g, target, True{}) : Bool}
      %Equal.sym(Bool, F.has(L1, T.Fact{T.MemberUser{}, g, target, 0n}), F.has(L2, T.Fact{T.MemberUser{}, g, target, 0n}), has_eq(GW(), L1, L2, T.Fact{T.MemberUser{}, g, target, 0n}, {==}, fr)) : {Sub.active(L2, target) && (Nat.is_eq(g, 0n) || _) == Sub.group_hit(L2, g, target, True{}) : Bool}
      {==}
    case False{}:
      {==}

# A group walk reads only identity and membership facts.
def gw_eq(f: Nat, +L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, fr0: List<&2, Nat>, +seen: List<&2, Nat>, +target: Nat, +users: Bool, +fr: {P.proj(GW(), L1) == P.proj(GW(), L2) : List<&2, T.Fact>}) -> {Sub.group_walk(f, L1, fr0, seen, target, users) == Sub.group_walk(f, L2, fr0, seen, target, users) : Bool}:
  match f fr0:
    case 0n _:
      {==}
    case 1n+p Nil{}:
      {==}
    case 1n+p +g <> +rest:
      %Equal.sym(Bool, Sub.group_hit(L1, g, target, users), Sub.group_hit(L2, g, target, users), hit_eq(users, L1, L2, g, target, fr)) : {_ || Sub.group_walk(p, L1, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(L1, g))), g <> seen), g <> seen, target, users) == Sub.group_walk(1n+p, L2, g <> rest, seen, target, users) : Bool}
      %Equal.sym(Bool, Sub.group_walk(p, L1, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(L1, g))), g <> seen), g <> seen, target, users), Sub.group_walk(p, L2, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(L1, g))), g <> seen), g <> seen, target, users), gw_eq(p, L1, L2, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(L1, g))), g <> seen), g <> seen, target, users, fr)) : {Sub.group_hit(L2, g, target, users) || _ == Sub.group_walk(1n+p, L2, g <> rest, seen, target, users) : Bool}
      %Equal.sym(List<&2, T.Fact>, Sub.member_edges(L1, g), Sub.member_edges(L2, g), me_eq(L1, L2, g, fr)) : {Sub.group_hit(L2, g, target, users) || Sub.group_walk(p, L2, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(_)), g <> seen), g <> seen, target, users) == Sub.group_walk(1n+p, L2, g <> rest, seen, target, users) : Bool}
      {==}

# More fuel never loses a group walk hit.
def gw_mono(f: Nat, k: Nat, +L0: List<&2, T.Fact>, fr0: List<&2, Nat>, +seen: List<&2, Nat>, +target: Nat, +users: Bool, ge: {Nat.is_ge(k, f) == True{} : Bool}, e: {Sub.group_walk(f, L0, fr0, seen, target, users) == True{} : Bool}) -> {Sub.group_walk(k, L0, fr0, seen, target, users) == True{} : Bool}:
  match f k fr0:
    case 0n _ _:
      L.absurd_ft({Sub.group_walk(k, L0, fr0, seen, target, users) == True{} : Bool}, e)
    case 1n+p 0n _:
      L.absurd_ft({False{} == True{} : Bool}, ge)
    case 1n+p 1n+q Nil{}:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case 1n+p 1n+q +g <> +rest:
      FL.or_elim(Sub.group_hit(L0, g, target, users), Sub.group_walk(p, L0, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(L0, g))), g <> seen), g <> seen, target, users), {Sub.group_hit(L0, g, target, users) || Sub.group_walk(q, L0, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(L0, g))), g <> seen), g <> seen, target, users) == True{} : Bool}, e, x => L.or_true_l(Sub.group_hit(L0, g, target, users), Sub.group_walk(q, L0, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(L0, g))), g <> seen), g <> seen, target, users), x), y => L.or_true_r2(Sub.group_hit(L0, g, target, users), Sub.group_walk(q, L0, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(L0, g))), g <> seen), g <> seen, target, users), gw_mono(p, q, L0, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(L0, g))), g <> seen), g <> seen, target, users, ge, y)))

def mem_t(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +g: Nat, +u: Nat, +fr: {P.proj(GW(), ys) == P.proj(GW(), xs) : List<&2, T.Fact>}, e: {Sub.member(xs, g, u) == True{} : Bool}) -> {True{} == Sub.group_walk(1n+List.length(&2, T.Fact, xs), ys, [g], [], u, True{}) : Bool}:
  %Equal.sym(Bool, Sub.group_walk(1n+List.length(&2, T.Fact, xs), ys, [g], [], u, True{}), Sub.group_walk(1n+List.length(&2, T.Fact, xs), xs, [g], [], u, True{}), gw_eq(1n+List.length(&2, T.Fact, xs), ys, xs, [g], [], u, True{}, fr)) : {True{} == _ : Bool}
  Equal.sym(Bool, Sub.member(xs, g, u), True{}, e)

# Membership survives adding unrelated facts.
def mem_up(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +g: Nat, +u: Nat, +fr: {P.proj(GW(), ys) == P.proj(GW(), xs) : List<&2, T.Fact>}, +len: {Nat.is_ge(List.length(&2, T.Fact, ys), List.length(&2, T.Fact, xs)) == True{} : Bool}, e: {Sub.member(xs, g, u) == True{} : Bool}) -> {Sub.member(ys, g, u) == True{} : Bool}:
  gw_mono(1n+List.length(&2, T.Fact, xs), 1n+List.length(&2, T.Fact, ys), ys, [g], [], u, True{}, len, Equal.sym(Bool, True{}, Sub.group_walk(1n+List.length(&2, T.Fact, xs), ys, [g], [], u, True{}), mem_t(xs, ys, g, u, fr, e)))
