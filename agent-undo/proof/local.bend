import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N

def patch_sides(cs: List<&2, K.Change>, +back: Bool) -> {K.patch_of(cs, back) == Laws.side_patch(cs, back) : List<&2, K.Slot>}:
  match cs:
    case Nil{}: {==}
    case Con{K.Change{+f, +b, +a}, +rest}:
      Equal.cong(List<&2, K.Slot>, List<&2, K.Slot>, x => K.Slot{f, Bool.pick(K.Value, back, b, a)} <> x, K.patch_of(rest, back), Laws.side_patch(rest, back), patch_sides(rest, back))

def mismatch_nil(cs: List<&2, K.Change>, +cur: List<&2, K.Slot>, +back: Bool, +h: {Laws.all_hold(cs, cur, back) == True{} : Bool}) -> {K.mismatches(cs, cur, back) == Nil{} : List<&2, Nat>}:
  match cs:
    case Nil{}: {==}
    case Con{K.Change{+f, +b, +a}, +rest}:
      +c = K.value_eq(K.lookup(cur, f), Bool.pick(K.Value, back, a, b))
      Equal.trans(List<&2, Nat>, K.mismatches(K.Change{f, b, a} <> rest, cur, back), K.mismatches(rest, cur, back), Nil{},
        L.bpick_t(List<&2, Nat>, K.mismatches(rest, cur, back), f <> K.mismatches(rest, cur, back), c, L.and_l(c, Laws.all_hold(rest, cur, back), h)),
        mismatch_nil(rest, cur, back, L.and_r(c, Laws.all_hold(rest, cur, back), h)))

def has_origin(done: List<&2, K.Entry>, +o: K.Origin) -> {K.has_origin(done, o) == Laws.any_origin(done, o) : Bool}:
  match done:
    case Nil{}: {==}
    case Con{K.Entry{i, +eo, t, k, cs}, +rest}:
      Equal.cong(Bool, Bool, x => K.origin_eq(eo, o) || x, K.has_origin(rest, o), Laws.any_origin(rest, o), has_origin(rest, o))

def without_origin(done: List<&2, K.Entry>, +o: K.Origin) -> {K.without_origin(done, o) == Laws.without(done, o) : List<&2, K.Entry>}:
  match done:
    case Nil{}: {==}
    case Con{K.Entry{+i, +eo, +t, +k, +cs}, +rest}:
      L.bool_cases({K.without_origin(K.Entry{i, eo, t, k, cs} <> rest, o) == Laws.without(K.Entry{i, eo, t, k, cs} <> rest, o) : List<&2, K.Entry>}, K.origin_eq(eo, o),
        +yes => Equal.trans(List<&2, K.Entry>, K.without_origin(K.Entry{i, eo, t, k, cs} <> rest, o), K.without_origin(rest, o), Laws.without(K.Entry{i, eo, t, k, cs} <> rest, o),
          L.bpick_t(List<&2, K.Entry>, K.without_origin(rest, o), K.Entry{i, eo, t, k, cs} <> K.without_origin(rest, o), K.origin_eq(eo, o), yes),
          Equal.trans(List<&2, K.Entry>, K.without_origin(rest, o), Laws.without(rest, o), Laws.without(K.Entry{i, eo, t, k, cs} <> rest, o), without_origin(rest, o), Equal.sym(List<&2, K.Entry>, Laws.without(K.Entry{i, eo, t, k, cs} <> rest, o), Laws.without(rest, o), L.pick_t(List<&2, K.Entry>, Laws.without(rest, o), K.Entry{i, eo, t, k, cs} <> Laws.without(rest, o), K.origin_eq(eo, o), yes)))),
        +no => Equal.trans(List<&2, K.Entry>, K.without_origin(K.Entry{i, eo, t, k, cs} <> rest, o), K.Entry{i, eo, t, k, cs} <> K.without_origin(rest, o), Laws.without(K.Entry{i, eo, t, k, cs} <> rest, o),
          L.bpick_f(List<&2, K.Entry>, K.without_origin(rest, o), K.Entry{i, eo, t, k, cs} <> K.without_origin(rest, o), K.origin_eq(eo, o), no),
          Equal.trans(List<&2, K.Entry>, K.Entry{i, eo, t, k, cs} <> K.without_origin(rest, o), K.Entry{i, eo, t, k, cs} <> Laws.without(rest, o), Laws.without(K.Entry{i, eo, t, k, cs} <> rest, o), Equal.cong(List<&2, K.Entry>, List<&2, K.Entry>, x => K.Entry{i, eo, t, k, cs} <> x, K.without_origin(rest, o), Laws.without(rest, o), without_origin(rest, o)), Equal.sym(List<&2, K.Entry>, Laws.without(K.Entry{i, eo, t, k, cs} <> rest, o), K.Entry{i, eo, t, k, cs} <> Laws.without(rest, o), L.pick_f(List<&2, K.Entry>, Laws.without(rest, o), K.Entry{i, eo, t, k, cs} <> Laws.without(rest, o), K.origin_eq(eo, o), no)))))


def mem_pick_other(c: Bool, +g: Nat, +rest: List<&2, Nat>, +f: Nat, +ne: {Nat.is_eq(g, f) == False{} : Bool}) -> {K.mem(Bool.pick(List<&2, Nat>, c, rest, g <> rest), f) == K.mem(rest, f) : Bool}:
  match c:
    case True{}: {==}
    case False{}:
      %Equal.sym(Bool, Nat.is_eq(g, f), False{}, ne) : {_ || K.mem(rest, f) == K.mem(rest, f) : Bool}
      {==}

def mismatch_named(cs: List<&2, K.Change>, +cur: List<&2, K.Slot>, +back: Bool, +f: Nat, +h: {Laws.touched(cs, f, cur, back) == True{} : Bool}) -> {K.mem(K.mismatches(cs, cur, back), f) == True{} : Bool}:
  match cs:
    case Nil{}:
      L.absurd_ft({K.mem(Nil{}, f) == True{} : Bool}, h)
    case Con{K.Change{+g, +b, +a}, +rest}:
      L.bool_cases({K.mem(K.mismatches(K.Change{g, b, a} <> rest, cur, back), f) == True{} : Bool}, Nat.is_eq(f, g),
        +yes =>
          +pick = L.pick_t(Maybe<&2, K.Change>, Some{K.Change{g, b, a}}, Laws.change_at(rest, f), Nat.is_eq(f, g), yes)
          +moved = Equal.trans(Bool, Laws.touched_at(Some{K.Change{g, b, a}}, cur, back), Laws.touched(K.Change{g, b, a} <> rest, f, cur, back), True{}, Equal.sym(Bool, Laws.touched(K.Change{g, b, a} <> rest, f, cur, back), Laws.touched_at(Some{K.Change{g, b, a}}, cur, back), Equal.cong(Maybe<&2, K.Change>, Bool, x => Laws.touched_at(x, cur, back), Laws.change_at(K.Change{g, b, a} <> rest, f), Some{K.Change{g, b, a}}, pick)), h)
          +bad = L.not_true(K.value_eq(K.lookup(cur, g), Bool.pick(K.Value, back, a, b)), moved)
          +mm = L.bpick_f(List<&2, Nat>, K.mismatches(rest, cur, back), g <> K.mismatches(rest, cur, back), K.value_eq(K.lookup(cur, g), Bool.pick(K.Value, back, a, b)), bad)
          Equal.trans(Bool, K.mem(K.mismatches(K.Change{g, b, a} <> rest, cur, back), f), K.mem(g <> K.mismatches(rest, cur, back), f), True{}, Equal.cong(List<&2, Nat>, Bool, x => K.mem(x, f), K.mismatches(K.Change{g, b, a} <> rest, cur, back), g <> K.mismatches(rest, cur, back), mm), L.or_true_l(Nat.is_eq(g, f), K.mem(K.mismatches(rest, cur, back), f), Equal.trans(Bool, Nat.is_eq(g, f), Nat.is_eq(f, g), True{}, N.is_eq_sym(g, f), yes))),
        +no =>
          +pick = L.pick_f(Maybe<&2, K.Change>, Some{K.Change{g, b, a}}, Laws.change_at(rest, f), Nat.is_eq(f, g), no)
          +moved = Equal.trans(Bool, Laws.touched(rest, f, cur, back), Laws.touched(K.Change{g, b, a} <> rest, f, cur, back), True{}, Equal.sym(Bool, Laws.touched(K.Change{g, b, a} <> rest, f, cur, back), Laws.touched(rest, f, cur, back), Equal.cong(Maybe<&2, K.Change>, Bool, x => Laws.touched_at(x, cur, back), Laws.change_at(K.Change{g, b, a} <> rest, f), Laws.change_at(rest, f), pick)), h)
          Equal.trans(Bool, K.mem(K.mismatches(K.Change{g, b, a} <> rest, cur, back), f), K.mem(K.mismatches(rest, cur, back), f), True{}, mem_pick_other(K.value_eq(K.lookup(cur, g), Bool.pick(K.Value, back, a, b)), g, K.mismatches(rest, cur, back), f, Equal.trans(Bool, Nat.is_eq(g, f), Nat.is_eq(f, g), False{}, N.is_eq_sym(g, f), no)), mismatch_named(rest, cur, back, f, moved)))

def undo_bad_stack(bad: List<&2, Nat>, +e: K.Entry, +rest: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +patch: List<&2, K.Slot>, +f: Nat, +h: {K.mem(bad, f) == True{} : Bool}) -> {Laws.stack_of(K.undo_local(bad, e, rest, undone, patch)) == K.Stack{rest, undone} : K.Stack}:
  match bad:
    case Nil{}: L.absurd_ft({Laws.stack_of(K.undo_local(Nil{}, e, rest, undone, patch)) == K.Stack{rest, undone} : K.Stack}, h)
    case Con{g, gs}: {==}

def undo_bad_named(bad: List<&2, Nat>, +e: K.Entry, +rest: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +patch: List<&2, K.Slot>, +f: Nat, +h: {K.mem(bad, f) == True{} : Bool}) -> {Laws.conflict_has(Laws.outcome_of(K.undo_local(bad, e, rest, undone, patch)), f) == True{} : Bool}:
  match bad:
    case Nil{}: L.absurd_ft({Laws.conflict_has(Laws.outcome_of(K.undo_local(Nil{}, e, rest, undone, patch)), f) == True{} : Bool}, h)
    case Con{g, gs}: h

def redo_bad_stack(bad: List<&2, Nat>, +cap: Nat, +e: K.Entry, +done: List<&2, K.Entry>, +rest: List<&2, K.Entry>, +patch: List<&2, K.Slot>, +f: Nat, +h: {K.mem(bad, f) == True{} : Bool}) -> {Laws.stack_of(K.redo_local(bad, cap, e, done, rest, patch)) == K.Stack{done, rest} : K.Stack}:
  match bad:
    case Nil{}: L.absurd_ft({Laws.stack_of(K.redo_local(Nil{}, cap, e, done, rest, patch)) == K.Stack{done, rest} : K.Stack}, h)
    case Con{g, gs}: {==}

def redo_bad_named(bad: List<&2, Nat>, +cap: Nat, +e: K.Entry, +done: List<&2, K.Entry>, +rest: List<&2, K.Entry>, +patch: List<&2, K.Slot>, +f: Nat, +h: {K.mem(bad, f) == True{} : Bool}) -> {Laws.conflict_has(Laws.outcome_of(K.redo_local(bad, cap, e, done, rest, patch)), f) == True{} : Bool}:
  match bad:
    case Nil{}: L.absurd_ft({Laws.conflict_has(Laws.outcome_of(K.redo_local(Nil{}, cap, e, done, rest, patch)), f) == True{} : Bool}, h)
    case Con{g, gs}: h

def mem_pick_absent(c: Bool, +g: Nat, +rest: List<&2, Nat>, +f: Nat, +head: {Nat.is_eq(g, f) == False{} : Bool}, +tail: {K.mem(rest, f) == False{} : Bool}) -> {K.mem(Bool.pick(List<&2, Nat>, c, rest, g <> rest), f) == False{} : Bool}:
  match c:
    case True{}: tail
    case False{}:
      Equal.trans(Bool, Nat.is_eq(g, f) || K.mem(rest, f), False{} || K.mem(rest, f), False{}, Equal.cong(Bool, Bool, x => x || K.mem(rest, f), Nat.is_eq(g, f), False{}, head), tail)

def mismatches_absent(cs: List<&2, K.Change>, +cur: List<&2, K.Slot>, +back: Bool, +f: Nat, +absent: {K.mem(Laws.change_names(cs), f) == False{} : Bool}) -> {K.mem(K.mismatches(cs, cur, back), f) == False{} : Bool}:
  match cs:
    case Nil{}: {==}
    case Con{K.Change{+g, +b, +a}, +rest}:
      mem_pick_absent(K.value_eq(K.lookup(cur, g), Bool.pick(K.Value, back, a, b)), g, K.mismatches(rest, cur, back), f,
        L.or_f_l(Nat.is_eq(g, f), K.mem(Laws.change_names(rest), f), absent),
        mismatches_absent(rest, cur, back, f, L.or_f_r(Nat.is_eq(g, f), K.mem(Laws.change_names(rest), f), absent)))

def head_moved(c: Bool, +g: Nat, +rest: List<&2, Nat>, +named: {K.mem(Bool.pick(List<&2, Nat>, c, rest, g <> rest), g) == True{} : Bool}, +absent: {K.mem(rest, g) == False{} : Bool}) -> {Bool.not(c) == True{} : Bool}:
  match c:
    case True{}: L.clash({False{} == True{} : Bool}, K.mem(rest, g), named, absent)
    case False{}: {==}

def mismatch_only_touched(cs: List<&2, K.Change>, +cur: List<&2, K.Slot>, +back: Bool, +f: Nat, +once: {Laws.distinct(Laws.change_names(cs)) == True{} : Bool}, +named: {K.mem(K.mismatches(cs, cur, back), f) == True{} : Bool}) -> {Laws.touched(cs, f, cur, back) == True{} : Bool}:
  match cs:
    case Nil{}: L.absurd_ft({False{} == True{} : Bool}, named)
    case Con{K.Change{+g, +b, +a}, +rest}:
      L.bool_cases({Laws.touched(K.Change{g, b, a} <> rest, f, cur, back) == True{} : Bool}, Nat.is_eq(f, g),
        +yes =>
          +absent = L.not_true(K.mem(Laws.change_names(rest), g), L.and_l(Bool.not(K.mem(Laws.change_names(rest), g)), Laws.distinct(Laws.change_names(rest)), once))
          +named_g = L.subst(Nat, f, g, x => {K.mem(K.mismatches(K.Change{g, b, a} <> rest, cur, back), x) == True{} : Bool}, N.eq_of_is_eq(f, g, yes), named)
          +moved = head_moved(K.value_eq(K.lookup(cur, g), Bool.pick(K.Value, back, a, b)), g, K.mismatches(rest, cur, back), named_g, mismatches_absent(rest, cur, back, g, absent))
          Equal.trans(Bool, Laws.touched(K.Change{g, b, a} <> rest, f, cur, back), Laws.touched_at(Some{K.Change{g, b, a}}, cur, back), True{}, Equal.cong(Maybe<&2, K.Change>, Bool, x => Laws.touched_at(x, cur, back), Laws.change_at(K.Change{g, b, a} <> rest, f), Some{K.Change{g, b, a}}, L.pick_t(Maybe<&2, K.Change>, Some{K.Change{g, b, a}}, Laws.change_at(rest, f), Nat.is_eq(f, g), yes)), moved),
        +no =>
          +named_tail = Equal.trans(Bool, K.mem(K.mismatches(rest, cur, back), f), K.mem(K.mismatches(K.Change{g, b, a} <> rest, cur, back), f), True{}, Equal.sym(Bool, K.mem(K.mismatches(K.Change{g, b, a} <> rest, cur, back), f), K.mem(K.mismatches(rest, cur, back), f), mem_pick_other(K.value_eq(K.lookup(cur, g), Bool.pick(K.Value, back, a, b)), g, K.mismatches(rest, cur, back), f, Equal.trans(Bool, Nat.is_eq(g, f), Nat.is_eq(f, g), False{}, N.is_eq_sym(g, f), no))), named)
          Equal.trans(Bool, Laws.touched(K.Change{g, b, a} <> rest, f, cur, back), Laws.touched(rest, f, cur, back), True{}, Equal.cong(Maybe<&2, K.Change>, Bool, x => Laws.touched_at(x, cur, back), Laws.change_at(K.Change{g, b, a} <> rest, f), Laws.change_at(rest, f), L.pick_f(Maybe<&2, K.Change>, Some{K.Change{g, b, a}}, Laws.change_at(rest, f), Nat.is_eq(f, g), no)), mismatch_only_touched(rest, cur, back, f, L.and_r(Bool.not(K.mem(Laws.change_names(rest), g)), Laws.distinct(Laws.change_names(rest)), once), named_tail)))

def undo_named_bad(bad: List<&2, Nat>, +e: K.Entry, +rest: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +patch: List<&2, K.Slot>, +f: Nat, +h: {Laws.conflict_has(Laws.outcome_of(K.undo_local(bad, e, rest, undone, patch)), f) == True{} : Bool}) -> {K.mem(bad, f) == True{} : Bool}:
  match bad:
    case Nil{}: L.absurd_ft({K.mem(Nil{}, f) == True{} : Bool}, h)
    case Con{g, gs}: h

def redo_named_bad(bad: List<&2, Nat>, +cap: Nat, +e: K.Entry, +done: List<&2, K.Entry>, +rest: List<&2, K.Entry>, +patch: List<&2, K.Slot>, +f: Nat, +h: {Laws.conflict_has(Laws.outcome_of(K.redo_local(bad, cap, e, done, rest, patch)), f) == True{} : Bool}) -> {K.mem(bad, f) == True{} : Bool}:
  match bad:
    case Nil{}: L.absurd_ft({K.mem(Nil{}, f) == True{} : Bool}, h)
    case Con{g, gs}: h
