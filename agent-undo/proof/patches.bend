import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./ui.bend as Ui
import ./equality.bend as E
import ./setters.bend as Set
import ./support.bend as S

def set_same(ui: List<&2, K.Slot>, +f: Nat, +v: K.Value, +h: {K.value_eq(K.lookup(ui, f), v) == True{} : Bool}) -> {K.set_slot(ui, f, v) == ui : List<&2, K.Slot>}:
  match ui:
    case Nil{}: {==}
    case Con{K.Slot{+g, +w}, +rest}:
      L.bool_cases({K.set_slot(K.Slot{g, w} <> rest, f, v) == K.Slot{g, w} <> rest : List<&2, K.Slot>}, Nat.is_eq(f, g),
        +yes =>
          +eq = Equal.trans(Bool, K.value_eq(w, v), K.value_eq(K.lookup(K.Slot{g, w} <> rest, f), v), True{}, Equal.sym(Bool, K.value_eq(K.lookup(K.Slot{g, w} <> rest, f), v), K.value_eq(w, v), Equal.cong(K.Value, Bool, x => K.value_eq(x, v), K.lookup(K.Slot{g, w} <> rest, f), w, L.pick_t(K.Value, w, K.lookup(rest, f), Nat.is_eq(f, g), yes))), h)
          Equal.trans(List<&2, K.Slot>, K.set_slot(K.Slot{g, w} <> rest, f, v), K.Slot{g, v} <> rest, K.Slot{g, w} <> rest, Set.here(g, w, rest, f, v, yes), Equal.cong(K.Value, List<&2, K.Slot>, x => K.Slot{g, x} <> rest, v, w, Equal.sym(K.Value, w, v, E.value_reflect(w, v, eq)))),
        +no =>
          +eq = Equal.trans(Bool, K.value_eq(K.lookup(rest, f), v), K.value_eq(K.lookup(K.Slot{g, w} <> rest, f), v), True{}, Equal.sym(Bool, K.value_eq(K.lookup(K.Slot{g, w} <> rest, f), v), K.value_eq(K.lookup(rest, f), v), Equal.cong(K.Value, Bool, x => K.value_eq(x, v), K.lookup(K.Slot{g, w} <> rest, f), K.lookup(rest, f), L.pick_f(K.Value, w, K.lookup(rest, f), Nat.is_eq(f, g), no))), h)
          Equal.trans(List<&2, K.Slot>, K.set_slot(K.Slot{g, w} <> rest, f, v), K.Slot{g, w} <> K.set_slot(rest, f, v), K.Slot{g, w} <> rest, Set.there(g, w, rest, f, v, no), Equal.cong(List<&2, K.Slot>, List<&2, K.Slot>, x => K.Slot{g, w} <> x, K.set_slot(rest, f, v), rest, set_same(rest, f, v, eq))))

def slots_equal(patch: List<&2, K.Slot>, +ui: List<&2, K.Slot>) -> Bool:
  match patch:
    case Nil{}: True{}
    case Con{K.Slot{+f, v}, rest}: K.value_eq(K.lookup(ui, f), v) && slots_equal(rest, ui)

def apply_equal(patch: List<&2, K.Slot>, +ui: List<&2, K.Slot>, +h: {slots_equal(patch, ui) == True{} : Bool}) -> {K.apply(patch, ui) == ui : List<&2, K.Slot>}:
  match patch:
    case Nil{}: {==}
    case Con{K.Slot{+f, +v}, +rest}:
      Equal.trans(List<&2, K.Slot>, K.apply(rest, K.set_slot(ui, f, v)), K.apply(rest, ui), ui, Equal.cong(List<&2, K.Slot>, List<&2, K.Slot>, x => K.apply(rest, x), K.set_slot(ui, f, v), ui, set_same(ui, f, v, L.and_l(K.value_eq(K.lookup(ui, f), v), slots_equal(rest, ui), h))), apply_equal(rest, ui, L.and_r(K.value_eq(K.lookup(ui, f), v), slots_equal(rest, ui), h)))

def patch_avoids(cs: List<&2, K.Change>, +back: Bool, +f: Nat, +absent: {K.mem(Laws.change_names(cs), f) == False{} : Bool}) -> {Ui.avoids(K.patch_of(cs, back), f) == True{} : Bool}:
  match cs:
    case Nil{}: {==}
    case Con{K.Change{+g, b, a}, +rest}: L.and_i(Bool.not(Nat.is_eq(g, f)), Ui.avoids(K.patch_of(rest, back), f), L.not_false(Nat.is_eq(g, f), L.or_f_l(Nat.is_eq(g, f), K.mem(Laws.change_names(rest), f), absent)), patch_avoids(rest, back, f, L.or_f_r(Nat.is_eq(g, f), K.mem(Laws.change_names(rest), f), absent)))

def nil_head(c: Bool, +f: Nat, +tail: List<&2, Nat>, +h: {Bool.pick(List<&2, Nat>, c, tail, f <> tail) == Nil{} : List<&2, Nat>}) -> {c == True{} : Bool}:
  match c:
    case True{}: {==}
    case False{}: L.absurd_ft({False{} == True{} : Bool}, Equal.cong(List<&2, Nat>, Bool, x => List.is_empty(&2, Nat, x), f <> tail, Nil{}, h))

def mismatch_hold(cs: List<&2, K.Change>, +ui: List<&2, K.Slot>, +back: Bool, +h: {K.mismatches(cs, ui, back) == Nil{} : List<&2, Nat>}) -> {Laws.all_hold(cs, ui, back) == True{} : Bool}:
  match cs:
    case Nil{}: {==}
    case Con{K.Change{+f, +b, +a}, +rest}:
      +c = K.value_eq(K.lookup(ui, f), Bool.pick(K.Value, back, a, b))
      +hc = nil_head(c, f, K.mismatches(rest, ui, back), h)
      +ht = Equal.trans(List<&2, Nat>, K.mismatches(rest, ui, back), K.mismatches(K.Change{f, b, a} <> rest, ui, back), Nil{}, Equal.sym(List<&2, Nat>, K.mismatches(K.Change{f, b, a} <> rest, ui, back), K.mismatches(rest, ui, back), L.bpick_t(List<&2, Nat>, K.mismatches(rest, ui, back), f <> K.mismatches(rest, ui, back), c, hc)), h)
      L.and_i(c, Laws.all_hold(rest, ui, back), hc, mismatch_hold(rest, ui, back, ht))

def expected_patch(cs: List<&2, K.Change>, +ui: List<&2, K.Slot>, +back: Bool, +h: {Laws.all_hold(cs, ui, back) == True{} : Bool}) -> {slots_equal(K.patch_of(cs, Bool.not(back)), ui) == True{} : Bool}:
  match cs back:
    case Nil{} b2: {==}
    case Con{K.Change{+f, b, +a}, +rest} True{}: L.and_i(K.value_eq(K.lookup(ui, f), a), slots_equal(K.patch_of(rest, False{}), ui), L.and_l(K.value_eq(K.lookup(ui, f), a), Laws.all_hold(rest, ui, True{}), h), expected_patch(rest, ui, True{}, L.and_r(K.value_eq(K.lookup(ui, f), a), Laws.all_hold(rest, ui, True{}), h)))
    case Con{K.Change{+f, +b, a}, +rest} False{}: L.and_i(K.value_eq(K.lookup(ui, f), b), slots_equal(K.patch_of(rest, True{}), ui), L.and_l(K.value_eq(K.lookup(ui, f), b), Laws.all_hold(rest, ui, False{}), h), expected_patch(rest, ui, False{}, L.and_r(K.value_eq(K.lookup(ui, f), b), Laws.all_hold(rest, ui, False{}), h)))

def side_swap(back: Bool, +b: K.Value, +a: K.Value) -> {Bool.pick(K.Value, Bool.not(back), a, b) == Bool.pick(K.Value, back, b, a) : K.Value}:
  match back:
    case True{}: {==}
    case False{}: {==}

def restored(cs: List<&2, K.Change>, +ui: List<&2, K.Slot>, +base: List<&2, Nat>, +back: Bool, +hdomain: {S.domain(ui) == base : List<&2, Nat>}, +hs: {S.changes(cs, base) == True{} : Bool}, +hu: {Laws.distinct(Laws.change_names(cs)) == True{} : Bool}) -> {K.mismatches(cs, K.apply(K.patch_of(cs, back), ui), Bool.not(back)) == Nil{} : List<&2, Nat>}:
  match cs:
    case Nil{}: {==}
    case Con{K.Change{+g, +b, +a}, +rest}:
      +v = Bool.pick(K.Value, back, b, a)
      +next = K.set_slot(ui, g, v)
      +after = K.apply(K.patch_of(rest, back), next)
      +rest_absent = L.not_true(K.mem(Laws.change_names(rest), g), L.and_l(Bool.not(K.mem(Laws.change_names(rest), g)), Laws.distinct(Laws.change_names(rest)), hu))
      +ing = L.subst(List<&2, Nat>, base, S.domain(ui), x => {K.mem(x, g) == True{} : Bool}, Equal.sym(List<&2, Nat>, S.domain(ui), base, hdomain), L.and_l(K.mem(base, g), S.changes(rest, base), hs))
      +lookup = Equal.trans(K.Value, K.lookup(after, g), K.lookup(next, g), v, Ui.apply_avoids(K.patch_of(rest, back), next, g, patch_avoids(rest, back, g, rest_absent)), Ui.set_present(ui, Nil{}, g, v, {==}, ing))
      +expected = Bool.pick(K.Value, Bool.not(back), a, b)
      +cmp = Equal.trans(Bool, K.value_eq(K.lookup(after, g), expected), K.value_eq(v, expected), True{}, Equal.cong(K.Value, Bool, x => K.value_eq(x, expected), K.lookup(after, g), v, lookup), Equal.trans(Bool, K.value_eq(v, expected), K.value_eq(v, v), True{}, Equal.cong(K.Value, Bool, x => K.value_eq(v, x), expected, v, side_swap(back, b, a)), E.value_refl(v)))
      +tail = restored(rest, next, base, back, Equal.trans(List<&2, Nat>, S.domain(next), S.domain(ui), base, S.slot_fields_set(ui, g, v, Nil{}), hdomain), L.and_r(K.mem(base, g), S.changes(rest, base), hs), L.and_r(Bool.not(K.mem(Laws.change_names(rest), g)), Laws.distinct(Laws.change_names(rest)), hu))
      Equal.trans(List<&2, Nat>, K.mismatches(K.Change{g, b, a} <> rest, after, Bool.not(back)), K.mismatches(rest, after, Bool.not(back)), Nil{}, L.bpick_t(List<&2, Nat>, K.mismatches(rest, after, Bool.not(back)), g <> K.mismatches(rest, after, Bool.not(back)), K.value_eq(K.lookup(after, g), expected), cmp), tail)

def set_apply(patch: List<&2, K.Slot>, +ui: List<&2, K.Slot>, +f: Nat, +v: K.Value, +h: {Ui.avoids(patch, f) == True{} : Bool}) -> {K.set_slot(K.apply(patch, ui), f, v) == K.apply(patch, K.set_slot(ui, f, v)) : List<&2, K.Slot>}:
  match patch:
    case Nil{}: {==}
    case Con{K.Slot{+g, +w}, +rest}:
      Equal.trans(List<&2, K.Slot>, K.set_slot(K.apply(rest, K.set_slot(ui, g, w)), f, v), K.apply(rest, K.set_slot(K.set_slot(ui, g, w), f, v)), K.apply(rest, K.set_slot(K.set_slot(ui, f, v), g, w)), set_apply(rest, K.set_slot(ui, g, w), f, v, L.and_r(Bool.not(Nat.is_eq(g, f)), Ui.avoids(rest, f), h)), Equal.cong(List<&2, K.Slot>, List<&2, K.Slot>, x => K.apply(rest, x), K.set_slot(K.set_slot(ui, g, w), f, v), K.set_slot(K.set_slot(ui, f, v), g, w), Set.commute(ui, g, w, f, v, L.not_true(Nat.is_eq(g, f), L.and_l(Bool.not(Nat.is_eq(g, f)), Ui.avoids(rest, f), h)))))

def dominates(cs: List<&2, K.Change>, +ui: List<&2, K.Slot>, +b1: Bool, +b2: Bool, +hu: {Laws.distinct(Laws.change_names(cs)) == True{} : Bool}) -> {K.apply(K.patch_of(cs, b2), K.apply(K.patch_of(cs, b1), ui)) == K.apply(K.patch_of(cs, b2), ui) : List<&2, K.Slot>}:
  match cs:
    case Nil{}: {==}
    case Con{K.Change{+g, +b, +a}, +rest}:
      +v1 = Bool.pick(K.Value, b1, b, a)
      +v2 = Bool.pick(K.Value, b2, b, a)
      +pre = K.patch_of(rest, b1)
      +post = K.patch_of(rest, b2)
      +start = K.set_slot(ui, g, v1)
      +target = K.set_slot(ui, g, v2)
      +left = K.apply(post, K.set_slot(K.apply(pre, start), g, v2))
      +mid1 = K.apply(post, K.apply(pre, K.set_slot(start, g, v2)))
      +mid2 = K.apply(post, K.apply(pre, target))
      +right = K.apply(post, target)
      +avoids = patch_avoids(rest, b1, g, L.not_true(K.mem(Laws.change_names(rest), g), L.and_l(Bool.not(K.mem(Laws.change_names(rest), g)), Laws.distinct(Laws.change_names(rest)), hu)))
      +e1 = Equal.cong(List<&2, K.Slot>, List<&2, K.Slot>, x => K.apply(post, x), K.set_slot(K.apply(pre, start), g, v2), K.apply(pre, K.set_slot(start, g, v2)), set_apply(pre, start, g, v2, avoids))
      +e2 = Equal.cong(List<&2, K.Slot>, List<&2, K.Slot>, x => K.apply(post, K.apply(pre, x)), K.set_slot(start, g, v2), target, Set.twice(ui, g, v1, v2))
      Equal.trans(List<&2, K.Slot>, left, mid1, right, e1, Equal.trans(List<&2, K.Slot>, mid1, mid2, right, e2, dominates(rest, target, b1, b2, L.and_r(Bool.not(K.mem(Laws.change_names(rest), g)), Laws.distinct(Laws.change_names(rest)), hu))))
