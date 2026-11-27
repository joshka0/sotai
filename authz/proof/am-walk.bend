import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/admin-membership-audit.bend as AMA
import ./logic.bend as L
import ./nat.bend as N

# A group walk that hits a group with a direct membership of u listed in S0.
def mw(+fuel: Nat, +xs: List<&2, T.Fact>, +fr: List<&2, Nat>, +seen: List<&2, Nat>, +S0: List<&2, T.Fact>, +u: Nat) -> Bool:
  match fuel fr:
    case 0n _:
      False{}
    case 1n+p Nil{}:
      False{}
    case 1n+(+p) +g <> +rest:
      F.has(S0, T.Fact{T.MemberUser{}, g, u, 0n}) || mw(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, S0, u)

# A group walk that hits the group a single membership fact f names.
def fw(+fuel: Nat, +xs: List<&2, T.Fact>, +fr: List<&2, Nat>, +seen: List<&2, Nat>, +f: T.Fact, +u: Nat) -> Bool:
  match fuel fr:
    case 0n _:
      False{}
    case 1n+p Nil{}:
      False{}
    case 1n+(+p) +g <> +rest:
      F.fact_eq(f, T.Fact{T.MemberUser{}, g, u, 0n}) || fw(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, f, u)

def bl1(e: Bool, a: Bool, m: Bool, w0: Bool, wh: Bool) -> {((e && a) || m) || ((a && w0) || wh) == (a && (e || w0)) || (m || wh) : Bool}:
  match e a m w0 wh:
    case True{} True{} True{} True{} True{}:
      {==}
    case True{} True{} True{} True{} False{}:
      {==}
    case True{} True{} True{} False{} True{}:
      {==}
    case True{} True{} True{} False{} False{}:
      {==}
    case True{} True{} False{} True{} True{}:
      {==}
    case True{} True{} False{} True{} False{}:
      {==}
    case True{} True{} False{} False{} True{}:
      {==}
    case True{} True{} False{} False{} False{}:
      {==}
    case True{} False{} True{} True{} True{}:
      {==}
    case True{} False{} True{} True{} False{}:
      {==}
    case True{} False{} True{} False{} True{}:
      {==}
    case True{} False{} True{} False{} False{}:
      {==}
    case True{} False{} False{} True{} True{}:
      {==}
    case True{} False{} False{} True{} False{}:
      {==}
    case True{} False{} False{} False{} True{}:
      {==}
    case True{} False{} False{} False{} False{}:
      {==}
    case False{} True{} True{} True{} True{}:
      {==}
    case False{} True{} True{} True{} False{}:
      {==}
    case False{} True{} True{} False{} True{}:
      {==}
    case False{} True{} True{} False{} False{}:
      {==}
    case False{} True{} False{} True{} True{}:
      {==}
    case False{} True{} False{} True{} False{}:
      {==}
    case False{} True{} False{} False{} True{}:
      {==}
    case False{} True{} False{} False{} False{}:
      {==}
    case False{} False{} True{} True{} True{}:
      {==}
    case False{} False{} True{} True{} False{}:
      {==}
    case False{} False{} True{} False{} True{}:
      {==}
    case False{} False{} True{} False{} False{}:
      {==}
    case False{} False{} False{} True{} True{}:
      {==}
    case False{} False{} False{} True{} False{}:
      {==}
    case False{} False{} False{} False{} True{}:
      {==}
    case False{} False{} False{} False{} False{}:
      {==}
def bl2(fe: Bool, ht: Bool, a: Bool, b: Bool) -> {(fe || ht) || (a || b) == (fe || a) || (ht || b) : Bool}:
  match fe ht a b:
    case True{} True{} True{} True{}:
      {==}
    case True{} True{} True{} False{}:
      {==}
    case True{} True{} False{} True{}:
      {==}
    case True{} True{} False{} False{}:
      {==}
    case True{} False{} True{} True{}:
      {==}
    case True{} False{} True{} False{}:
      {==}
    case True{} False{} False{} True{}:
      {==}
    case True{} False{} False{} False{}:
      {==}
    case False{} True{} True{} True{}:
      {==}
    case False{} True{} True{} False{}:
      {==}
    case False{} True{} False{} True{}:
      {==}
    case False{} True{} False{} False{}:
      {==}
    case False{} False{} True{} True{}:
      {==}
    case False{} False{} True{} False{}:
      {==}
    case False{} False{} False{} True{}:
      {==}
    case False{} False{} False{} False{}:
      {==}
def bl3(c7: Bool, e: Bool, cv: Bool, ck: Bool, w: Bool) -> {(((c7 && e) && cv) && ck) || (((c7 && cv) && ck) && w) == ((c7 && cv) && ck) && (e || w) : Bool}:
  match c7 e cv ck w:
    case True{} True{} True{} True{} True{}:
      {==}
    case True{} True{} True{} True{} False{}:
      {==}
    case True{} True{} True{} False{} True{}:
      {==}
    case True{} True{} True{} False{} False{}:
      {==}
    case True{} True{} False{} True{} True{}:
      {==}
    case True{} True{} False{} True{} False{}:
      {==}
    case True{} True{} False{} False{} True{}:
      {==}
    case True{} True{} False{} False{} False{}:
      {==}
    case True{} False{} True{} True{} True{}:
      {==}
    case True{} False{} True{} True{} False{}:
      {==}
    case True{} False{} True{} False{} True{}:
      {==}
    case True{} False{} True{} False{} False{}:
      {==}
    case True{} False{} False{} True{} True{}:
      {==}
    case True{} False{} False{} True{} False{}:
      {==}
    case True{} False{} False{} False{} True{}:
      {==}
    case True{} False{} False{} False{} False{}:
      {==}
    case False{} True{} True{} True{} True{}:
      {==}
    case False{} True{} True{} True{} False{}:
      {==}
    case False{} True{} True{} False{} True{}:
      {==}
    case False{} True{} True{} False{} False{}:
      {==}
    case False{} True{} False{} True{} True{}:
      {==}
    case False{} True{} False{} True{} False{}:
      {==}
    case False{} True{} False{} False{} True{}:
      {==}
    case False{} True{} False{} False{} False{}:
      {==}
    case False{} False{} True{} True{} True{}:
      {==}
    case False{} False{} True{} True{} False{}:
      {==}
    case False{} False{} True{} False{} True{}:
      {==}
    case False{} False{} True{} False{} False{}:
      {==}
    case False{} False{} False{} True{} True{}:
      {==}
    case False{} False{} False{} True{} False{}:
      {==}
    case False{} False{} False{} False{} True{}:
      {==}
    case False{} False{} False{} False{} False{}:
      {==}
def z1(a: Bool) -> {False{} == (a && False{}) || False{} : Bool}:
  match a:
    case True{}:
      {==}
    case False{}:
      {==}
def z3(c7: Bool, cv: Bool, ck: Bool) -> {False{} == ((c7 && cv) && ck) && False{} : Bool}:
  match c7 cv ck:
    case True{} True{} True{}:
      {==}
    case True{} True{} False{}:
      {==}
    case True{} False{} True{}:
      {==}
    case True{} False{} False{}:
      {==}
    case False{} True{} True{}:
      {==}
    case False{} True{} False{}:
      {==}
    case False{} False{} True{}:
      {==}
    case False{} False{} False{}:
      {==}

# The kernel walk splits into the everyone group and direct memberships.
def l1(f: Nat, +xs: List<&2, T.Fact>, fr: List<&2, Nat>, +seen: List<&2, Nat>, +u: Nat) -> {AMA.walk(f, xs, fr, seen, u) == (Sub.active(xs, u) && Sub.group_walk(f, xs, fr, seen, 0n, False{})) || mw(f, xs, fr, seen, xs, u) : Bool}:
  match f fr:
    case 0n _:
      z1(Sub.active(xs, u))
    case 1n+p Nil{}:
      z1(Sub.active(xs, u))
    case 1n+(+p) +g <> +rest:
      %Equal.sym(Bool, AMA.walk(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, u), (Sub.active(xs, u) && Sub.group_walk(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, 0n, False{})) || mw(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, xs, u), l1(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, u)) : {((Nat.is_eq(g, 0n) && Sub.active(xs, u)) || F.has(xs, T.Fact{T.MemberUser{}, g, u, 0n})) || _ == (Sub.active(xs, u) && (Nat.is_eq(g, 0n) || Sub.group_walk(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, 0n, False{}))) || (F.has(xs, T.Fact{T.MemberUser{}, g, u, 0n}) || mw(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, xs, u)) : Bool}
      bl1(Nat.is_eq(g, 0n), Sub.active(xs, u), F.has(xs, T.Fact{T.MemberUser{}, g, u, 0n}), Sub.group_walk(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, 0n, False{}), mw(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, xs, u))


# A membership list splits into its head fact and the rest.
def l2(f: Nat, +xs: List<&2, T.Fact>, fr: List<&2, Nat>, +seen: List<&2, Nat>, +h: T.Fact, +t: List<&2, T.Fact>, +u: Nat) -> {mw(f, xs, fr, seen, h <> t, u) == fw(f, xs, fr, seen, h, u) || mw(f, xs, fr, seen, t, u) : Bool}:
  match f fr:
    case 0n _:
      {==}
    case 1n+p Nil{}:
      {==}
    case 1n+(+p) +g <> +rest:
      %Equal.sym(Bool, mw(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, h <> t, u), fw(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, h, u) || mw(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, t, u), l2(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, h, t, u)) : {(F.fact_eq(h, T.Fact{T.MemberUser{}, g, u, 0n}) || F.has(t, T.Fact{T.MemberUser{}, g, u, 0n})) || _ == (F.fact_eq(h, T.Fact{T.MemberUser{}, g, u, 0n}) || fw(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, h, u)) || (F.has(t, T.Fact{T.MemberUser{}, g, u, 0n}) || mw(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, t, u)) : Bool}
      bl2(F.fact_eq(h, T.Fact{T.MemberUser{}, g, u, 0n}), F.has(t, T.Fact{T.MemberUser{}, g, u, 0n}), fw(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, h, u), mw(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, t, u))


# One membership fact hits exactly when the walk reaches its group.
def l3(f: Nat, +xs: List<&2, T.Fact>, fr: List<&2, Nat>, +seen: List<&2, Nat>, +r: T.Relation, +hh: Nat, +v: Nat, +k: Nat, +u: Nat) -> {fw(f, xs, fr, seen, T.Fact{r, hh, v, k}, u) == ((Nat.is_eq(F.relation_code(r), 7n) && Nat.is_eq(v, u)) && Nat.is_eq(k, 0n)) && Sub.group_walk(f, xs, fr, seen, hh, False{}) : Bool}:
  match f fr:
    case 0n _:
      z3(Nat.is_eq(F.relation_code(r), 7n), Nat.is_eq(v, u), Nat.is_eq(k, 0n))
    case 1n+p Nil{}:
      z3(Nat.is_eq(F.relation_code(r), 7n), Nat.is_eq(v, u), Nat.is_eq(k, 0n))
    case 1n+(+p) +g <> +rest:
      %Equal.sym(Bool, fw(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, T.Fact{r, hh, v, k}, u), ((Nat.is_eq(F.relation_code(r), 7n) && Nat.is_eq(v, u)) && Nat.is_eq(k, 0n)) && Sub.group_walk(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, hh, False{}), l3(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, r, hh, v, k, u)) : {(((Nat.is_eq(F.relation_code(r), 7n) && Nat.is_eq(hh, g)) && Nat.is_eq(v, u)) && Nat.is_eq(k, 0n)) || _ == ((Nat.is_eq(F.relation_code(r), 7n) && Nat.is_eq(v, u)) && Nat.is_eq(k, 0n)) && (Nat.is_eq(g, hh) || Sub.group_walk(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, hh, False{})) : Bool}
      %Equal.sym(Bool, Nat.is_eq(hh, g), Nat.is_eq(g, hh), N.is_eq_sym(hh, g)) : {(((Nat.is_eq(F.relation_code(r), 7n) && _) && Nat.is_eq(v, u)) && Nat.is_eq(k, 0n)) || (((Nat.is_eq(F.relation_code(r), 7n) && Nat.is_eq(v, u)) && Nat.is_eq(k, 0n)) && Sub.group_walk(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, hh, False{})) == ((Nat.is_eq(F.relation_code(r), 7n) && Nat.is_eq(v, u)) && Nat.is_eq(k, 0n)) && (Nat.is_eq(g, hh) || Sub.group_walk(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, hh, False{})) : Bool}
      bl3(Nat.is_eq(F.relation_code(r), 7n), Nat.is_eq(g, hh), Nat.is_eq(v, u), Nat.is_eq(k, 0n), Sub.group_walk(p, xs, Sub.fresh_ids(List.append(&2, Nat, rest, Sub.group_children(Sub.member_edges(xs, g))), g <> seen), g <> seen, hh, False{}))
