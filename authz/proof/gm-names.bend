import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/views.bend as V
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ../kernel/group-views.bend as GV

def ln(ids: List<&2, Nat>, +x: Nat) -> {V.listed(ids, x) == Sub.nat_member(ids, x) : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +h <> +t:
      %Equal.sym(Bool, V.listed(t, x), Sub.nat_member(t, x), ln(t, x)) : {Nat.is_eq(h, x) || _ == Nat.is_eq(h, x) || Sub.nat_member(t, x) : Bool}
      {==}

def b4(a: Bool, k: Bool, b: Bool, c: Bool, ek: {a == True{} : Bool} -> {k == Bool.not(c) : Bool}) -> {Bool.pick(Bool, k, a || (b && Bool.not(a || c)), b && Bool.not(a || c)) == (a || b) && Bool.not(c) : Bool}:
  match a k b c:
    case True{} True{} True{} True{}:
      L.absurd({Bool.pick(Bool, True{}, True{} || (True{} && Bool.not(True{} || True{})), True{} && Bool.not(True{} || True{})) == (True{} || True{}) && Bool.not(True{}) : Bool}, ek({==}))
    case True{} True{} True{} False{}:
      {==}
    case True{} True{} False{} True{}:
      L.absurd({Bool.pick(Bool, True{}, True{} || (False{} && Bool.not(True{} || True{})), False{} && Bool.not(True{} || True{})) == (True{} || False{}) && Bool.not(True{}) : Bool}, ek({==}))
    case True{} True{} False{} False{}:
      {==}
    case True{} False{} True{} True{}:
      {==}
    case True{} False{} True{} False{}:
      L.absurd_ft({Bool.pick(Bool, False{}, True{} || (True{} && Bool.not(True{} || False{})), True{} && Bool.not(True{} || False{})) == (True{} || True{}) && Bool.not(False{}) : Bool}, ek({==}))
    case True{} False{} False{} True{}:
      {==}
    case True{} False{} False{} False{}:
      L.absurd_ft({Bool.pick(Bool, False{}, True{} || (False{} && Bool.not(True{} || False{})), False{} && Bool.not(True{} || False{})) == (True{} || False{}) && Bool.not(False{}) : Bool}, ek({==}))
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

def lp(K: Bool, -h: Nat, -D: List<&2, Nat>, +x: Nat) -> {V.listed(List.filter.put(Nat, h, D, K), x) == Bool.pick(Bool, K, Nat.is_eq(h, x) || V.listed(D, x), V.listed(D, x)) : Bool}:
  match K:
    case True{}:
      {==}
    case False{}:
      {==}

def ka(+seen: List<&2, Nat>, +h: Nat, +x: Nat, e: {Nat.is_eq(h, x) == True{} : Bool}) -> {Bool.not(Sub.nat_member(seen, h)) == Bool.not(Sub.nat_member(seen, x)) : Bool}:
  %Equal.sym(Nat, h, x, N.eq_of_is_eq(h, x, e)) : {Bool.not(Sub.nat_member(seen, _)) == Bool.not(Sub.nat_member(seen, x)) : Bool}
  {==}

# fresh_ids keeps exactly the unseen ids.
def fresh_mem(ids: List<&2, Nat>, +seen: List<&2, Nat>, +x: Nat) -> {V.listed(Sub.fresh_ids(ids, seen), x) == V.listed(ids, x) && Bool.not(Sub.nat_member(seen, x)) : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +h <> +t:
      %Equal.sym(Bool, V.listed(List.filter.put(Nat, h, Sub.fresh_ids(t, h <> seen), Bool.not(Sub.nat_member(seen, h))), x), Bool.pick(Bool, Bool.not(Sub.nat_member(seen, h)), Nat.is_eq(h, x) || V.listed(Sub.fresh_ids(t, h <> seen), x), V.listed(Sub.fresh_ids(t, h <> seen), x)), lp(Bool.not(Sub.nat_member(seen, h)), h, Sub.fresh_ids(t, h <> seen), x)) : {_ == (Nat.is_eq(h, x) || V.listed(t, x)) && Bool.not(Sub.nat_member(seen, x)) : Bool}
      %Equal.sym(Bool, V.listed(Sub.fresh_ids(t, h <> seen), x), V.listed(t, x) && Bool.not(Nat.is_eq(h, x) || Sub.nat_member(seen, x)), fresh_mem(t, h <> seen, x)) : {Bool.pick(Bool, Bool.not(Sub.nat_member(seen, h)), Nat.is_eq(h, x) || _, _) == (Nat.is_eq(h, x) || V.listed(t, x)) && Bool.not(Sub.nat_member(seen, x)) : Bool}
      b4(Nat.is_eq(h, x), Bool.not(Sub.nat_member(seen, h)), V.listed(t, x), Sub.nat_member(seen, x), e => ka(seen, h, x, e))

def lf_self(+t: List<&2, Nat>, +seen: List<&2, Nat>, +h: Nat) -> {V.listed(Sub.fresh_ids(t, h <> seen), h) == False{} : Bool}:
  %Equal.sym(Bool, V.listed(Sub.fresh_ids(t, h <> seen), h), V.listed(t, h) && Bool.not(Nat.is_eq(h, h) || Sub.nat_member(seen, h)), fresh_mem(t, h <> seen, h)) : {_ == False{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(h, h), True{}, N.is_eq_refl(h)) : {V.listed(t, h) && Bool.not(_ || Sub.nat_member(seen, h)) == False{} : Bool}
  L.and_false_r(V.listed(t, h), False{}, {==})

def uf_pick(k: Bool, +h: Nat, +t: List<&2, Nat>, +seen: List<&2, Nat>, ih: {S.unique_ids(Sub.fresh_ids(t, h <> seen)) == True{} : Bool}) -> {S.unique_ids(List.filter.put(Nat, h, Sub.fresh_ids(t, h <> seen), k)) == True{} : Bool}:
  match k:
    case True{}:
      Ox.and_true(Bool.not(V.listed(Sub.fresh_ids(t, h <> seen), h)), S.unique_ids(Sub.fresh_ids(t, h <> seen)), L.not_false(V.listed(Sub.fresh_ids(t, h <> seen), h), lf_self(t, seen, h)), ih)
    case False{}:
      ih

# fresh_ids never repeats an id.
def uniq_fresh(ids: List<&2, Nat>, +seen: List<&2, Nat>) -> {S.unique_ids(Sub.fresh_ids(ids, seen)) == True{} : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +h <> +t:
      uf_pick(Bool.not(Sub.nat_member(seen, h)), h, t, seen, uniq_fresh(t, h <> seen))

def b5(a: Bool, k: Bool, b: Bool, c: Bool, ek: {a == True{} : Bool} -> {k == c : Bool}) -> {Bool.pick(Bool, k, a || (b && c), b && c) == (a || b) && c : Bool}:
  match a k b c:
    case True{} True{} True{} True{}:
      {==}
    case True{} True{} True{} False{}:
      L.absurd({Bool.pick(Bool, True{}, True{} || (True{} && False{}), True{} && False{}) == (True{} || True{}) && False{} : Bool}, ek({==}))
    case True{} True{} False{} True{}:
      {==}
    case True{} True{} False{} False{}:
      L.absurd({Bool.pick(Bool, True{}, True{} || (False{} && False{}), False{} && False{}) == (True{} || False{}) && False{} : Bool}, ek({==}))
    case True{} False{} True{} True{}:
      L.absurd_ft({Bool.pick(Bool, False{}, True{} || (True{} && True{}), True{} && True{}) == (True{} || True{}) && True{} : Bool}, ek({==}))
    case True{} False{} True{} False{}:
      {==}
    case True{} False{} False{} True{}:
      L.absurd_ft({Bool.pick(Bool, False{}, True{} || (False{} && True{}), False{} && True{}) == (True{} || False{}) && True{} : Bool}, ek({==}))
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

def kv(+xs: List<&2, T.Fact>, +u: Nat, +g: Nat, +x: Nat, e: {Nat.is_eq(g, x) == True{} : Bool}) -> {Sub.active(xs, u) && (Sub.member(xs, g, u) || GV.manages_group(xs, u, g)) == Sub.active(xs, u) && (Sub.member(xs, x, u) || GV.manages_group(xs, u, x)) : Bool}:
  %Equal.sym(Nat, g, x, N.eq_of_is_eq(g, x, e)) : {Sub.active(xs, u) && (Sub.member(xs, _, u) || GV.manages_group(xs, u, _)) == Sub.active(xs, u) && (Sub.member(xs, x, u) || GV.manages_group(xs, u, x)) : Bool}
  {==}

# Visible names are exactly the listed ids the user may see.
def vis_mem(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +u: Nat, +x: Nat) -> {V.listed(GV.visible_names(ids, xs, u), x) == V.listed(ids, x) && (Sub.active(xs, u) && (Sub.member(xs, x, u) || GV.manages_group(xs, u, x))) : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +g <> +t:
      %Equal.sym(Bool, V.listed(List.filter.put(Nat, g, GV.visible_names(t, xs, u), Sub.active(xs, u) && (Sub.member(xs, g, u) || GV.manages_group(xs, u, g))), x), Bool.pick(Bool, Sub.active(xs, u) && (Sub.member(xs, g, u) || GV.manages_group(xs, u, g)), Nat.is_eq(g, x) || V.listed(GV.visible_names(t, xs, u), x), V.listed(GV.visible_names(t, xs, u), x)), lp(Sub.active(xs, u) && (Sub.member(xs, g, u) || GV.manages_group(xs, u, g)), g, GV.visible_names(t, xs, u), x)) : {_ == (Nat.is_eq(g, x) || V.listed(t, x)) && (Sub.active(xs, u) && (Sub.member(xs, x, u) || GV.manages_group(xs, u, x))) : Bool}
      %Equal.sym(Bool, V.listed(GV.visible_names(t, xs, u), x), V.listed(t, x) && (Sub.active(xs, u) && (Sub.member(xs, x, u) || GV.manages_group(xs, u, x))), vis_mem(t, xs, u, x)) : {Bool.pick(Bool, Sub.active(xs, u) && (Sub.member(xs, g, u) || GV.manages_group(xs, u, g)), Nat.is_eq(g, x) || _, _) == (Nat.is_eq(g, x) || V.listed(t, x)) && (Sub.active(xs, u) && (Sub.member(xs, x, u) || GV.manages_group(xs, u, x))) : Bool}
      b5(Nat.is_eq(g, x), Sub.active(xs, u) && (Sub.member(xs, g, u) || GV.manages_group(xs, u, g)), V.listed(t, x), Sub.active(xs, u) && (Sub.member(xs, x, u) || GV.manages_group(xs, u, x)), e => kv(xs, u, g, x, e))

def uv_pick(k: Bool, +g: Nat, +t: List<&2, Nat>, +xs: List<&2, T.Fact>, +u: Nat, nl: {V.listed(t, g) == False{} : Bool}, ih: {S.unique_ids(GV.visible_names(t, xs, u)) == True{} : Bool}) -> {S.unique_ids(List.filter.put(Nat, g, GV.visible_names(t, xs, u), k)) == True{} : Bool}:
  match k:
    case True{}:
      %Equal.sym(Bool, V.listed(GV.visible_names(t, xs, u), g), V.listed(t, g) && (Sub.active(xs, u) && (Sub.member(xs, g, u) || GV.manages_group(xs, u, g))), vis_mem(t, xs, u, g)) : {Bool.not(_) && S.unique_ids(GV.visible_names(t, xs, u)) == True{} : Bool}
      %Equal.sym(Bool, V.listed(t, g), False{}, nl) : {Bool.not(_ && (Sub.active(xs, u) && (Sub.member(xs, g, u) || GV.manages_group(xs, u, g)))) && S.unique_ids(GV.visible_names(t, xs, u)) == True{} : Bool}
      ih
    case False{}:
      ih

# Filtering by visibility keeps ids distinct.
def uniq_vis(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +u: Nat, e: {S.unique_ids(ids) == True{} : Bool}) -> {S.unique_ids(GV.visible_names(ids, xs, u)) == True{} : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +g <> +t:
      +e2 = e
      uv_pick(Sub.active(xs, u) && (Sub.member(xs, g, u) || GV.manages_group(xs, u, g)), g, t, xs, u, L.not_true(V.listed(t, g), L.and_l(Bool.not(V.listed(t, g)), S.unique_ids(t), e2)), uniq_vis(t, xs, u, L.and_r(Bool.not(V.listed(t, g)), S.unique_ids(t), e2)))
