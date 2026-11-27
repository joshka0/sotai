import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N

def mem_append_false(xs: List<&2, Nat>, +ys: List<&2, Nat>, +f: Nat, +hx: {K.mem(xs, f) == False{} : Bool}, +hy: {K.mem(ys, f) == False{} : Bool}) -> {K.mem(List.append(&2, Nat, xs, ys), f) == False{} : Bool}:
  match xs:
    case Nil{}: hy
    case Con{+g, +rest}:
      +head = L.or_f_l(Nat.is_eq(g, f), K.mem(rest, f), hx)
      +tail = mem_append_false(rest, ys, f, L.or_f_r(Nat.is_eq(g, f), K.mem(rest, f), hx), hy)
      %Equal.sym(Bool, Nat.is_eq(g, f), False{}, head) : {_ || K.mem(List.append(&2, Nat, rest, ys), f) == False{} : Bool}
      tail

def distinct_append_one(xs: List<&2, Nat>, +x: Nat, +distinct: {Laws.distinct(xs) == True{} : Bool}, +absent: {K.mem(xs, x) == False{} : Bool}) -> {Laws.distinct(List.append(&2, Nat, xs, [x])) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+g, +rest}:
      +tail_absent = L.not_true(K.mem(rest, g), L.and_l(Bool.not(K.mem(rest, g)), Laws.distinct(rest), distinct))
      +xg = Equal.trans(Bool, Nat.is_eq(x, g), Nat.is_eq(g, x), False{}, N.is_eq_sym(x, g), L.or_f_l(Nat.is_eq(g, x), K.mem(rest, x), absent))
      +one = Equal.cong(Bool, Bool, a => a || False{}, Nat.is_eq(x, g), False{}, xg)
      L.and_i(Bool.not(K.mem(List.append(&2, Nat, rest, [x]), g)), Laws.distinct(List.append(&2, Nat, rest, [x])), L.not_false(K.mem(List.append(&2, Nat, rest, [x]), g), mem_append_false(rest, [x], g, tail_absent, one)), distinct_append_one(rest, x, L.and_r(Bool.not(K.mem(rest, g)), Laws.distinct(rest), distinct), L.or_f_r(Nat.is_eq(g, x), K.mem(rest, x), absent)))

def snoc_distinct(+acc: List<&2, Nat>, +x: Nat, +h: {Laws.distinct(acc) == True{} : Bool}) -> {Laws.distinct(K.snoc_new(acc, x)) == True{} : Bool}:
  L.bool_cases({Laws.distinct(K.snoc_new(acc, x)) == True{} : Bool}, K.mem(acc, x),
    +yes => L.subst(List<&2, Nat>, acc, K.snoc_new(acc, x), v => {Laws.distinct(v) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.snoc_new(acc, x), acc, L.bpick_t(List<&2, Nat>, acc, List.append(&2, Nat, acc, [x]), K.mem(acc, x), yes)), h),
    +no => L.subst(List<&2, Nat>, List.append(&2, Nat, acc, [x]), K.snoc_new(acc, x), v => {Laws.distinct(v) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.snoc_new(acc, x), List.append(&2, Nat, acc, [x]), L.bpick_f(List<&2, Nat>, acc, List.append(&2, Nat, acc, [x]), K.mem(acc, x), no)), distinct_append_one(acc, x, h, no)))

def slots_distinct(slots: List<&2, K.Slot>, +acc: List<&2, Nat>, +h: {Laws.distinct(acc) == True{} : Bool}) -> {Laws.distinct(K.slot_fields(slots, acc)) == True{} : Bool}:
  match slots:
    case Nil{}: h
    case Con{K.Slot{+g, v}, +rest}: slots_distinct(rest, K.snoc_new(acc, g), snoc_distinct(acc, g, h))

def count_pick_other(c: Bool, +g: Nat, +bv: K.Value, +av: K.Value, +tail: List<&2, K.Change>, +f: Nat, +ne: {Nat.is_eq(g, f) == False{} : Bool}) -> {Laws.count_field(Bool.pick(List<&2, K.Change>, c, tail, K.Change{g, bv, av} <> tail), f) == Laws.count_field(tail, f) : Nat}:
  match c:
    case True{}: {==}
    case False{}: L.bpick_f(Nat, 1n+Laws.count_field(tail, f), Laws.count_field(tail, f), Nat.is_eq(f, g), Equal.trans(Bool, Nat.is_eq(f, g), Nat.is_eq(g, f), False{}, N.is_eq_sym(f, g), ne))

def count_absent(fields: List<&2, Nat>, +b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +f: Nat, +absent: {K.mem(fields, f) == False{} : Bool}) -> {Laws.count_field(K.diff_go(fields, b, a), f) == 0n : Nat}:
  match fields:
    case Nil{}: {==}
    case Con{+g, +rest}:
      Equal.trans(Nat, Laws.count_field(K.diff_go(g <> rest, b, a), f), Laws.count_field(K.diff_go(rest, b, a), f), 0n, count_pick_other(K.value_eq(K.lookup(b, g), K.lookup(a, g)), g, K.lookup(b, g), K.lookup(a, g), K.diff_go(rest, b, a), f, L.or_f_l(Nat.is_eq(g, f), K.mem(rest, f), absent)), count_absent(rest, b, a, f, L.or_f_r(Nat.is_eq(g, f), K.mem(rest, f), absent)))

def count_pick_same(c: Bool, +g: Nat, +bv: K.Value, +av: K.Value, +tail: List<&2, K.Change>, +zero: {Laws.count_field(tail, g) == 0n : Nat}) -> {Nat.is_le(Laws.count_field(Bool.pick(List<&2, K.Change>, c, tail, K.Change{g, bv, av} <> tail), g), 1n) == True{} : Bool}:
  match c:
    case True{}:
      %Equal.sym(Nat, Laws.count_field(tail, g), 0n, zero) : {Nat.is_le(_, 1n) == True{} : Bool}
      {==}
    case False{}:
      %Equal.sym(Nat, Bool.pick(Nat, Nat.is_eq(g, g), 1n+Laws.count_field(tail, g), Laws.count_field(tail, g)), 1n+Laws.count_field(tail, g), L.bpick_t(Nat, 1n+Laws.count_field(tail, g), Laws.count_field(tail, g), Nat.is_eq(g, g), N.is_eq_refl(g))) : {Nat.is_le(_, 1n) == True{} : Bool}
      %Equal.sym(Nat, Laws.count_field(tail, g), 0n, zero) : {Nat.is_le(1n+_, 1n) == True{} : Bool}
      {==}

def count_unique(fields: List<&2, Nat>, +b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +f: Nat, +unique: {Laws.distinct(fields) == True{} : Bool}) -> {Nat.is_le(Laws.count_field(K.diff_go(fields, b, a), f), 1n) == True{} : Bool}:
  match fields:
    case Nil{}: {==}
    case Con{+g, +rest}:
      L.bool_cases({Nat.is_le(Laws.count_field(K.diff_go(g <> rest, b, a), f), 1n) == True{} : Bool}, Nat.is_eq(g, f),
        +yes => L.subst(Nat, g, f, x => {Nat.is_le(Laws.count_field(K.diff_go(g <> rest, b, a), x), 1n) == True{} : Bool}, N.eq_of_is_eq(g, f, yes), count_pick_same(K.value_eq(K.lookup(b, g), K.lookup(a, g)), g, K.lookup(b, g), K.lookup(a, g), K.diff_go(rest, b, a), count_absent(rest, b, a, g, L.not_true(K.mem(rest, g), L.and_l(Bool.not(K.mem(rest, g)), Laws.distinct(rest), unique))))),
        +no =>
          %Equal.sym(Nat, Laws.count_field(K.diff_go(g <> rest, b, a), f), Laws.count_field(K.diff_go(rest, b, a), f), count_pick_other(K.value_eq(K.lookup(b, g), K.lookup(a, g)), g, K.lookup(b, g), K.lookup(a, g), K.diff_go(rest, b, a), f, no)) : {Nat.is_le(_, 1n) == True{} : Bool}
          count_unique(rest, b, a, f, L.and_r(Bool.not(K.mem(rest, g)), Laws.distinct(rest), unique)))

def names_pick_absent(c: Bool, +g: Nat, +bv: K.Value, +av: K.Value, +tail: List<&2, K.Change>, +f: Nat, +ne: {Nat.is_eq(g, f) == False{} : Bool}, +absent: {K.mem(Laws.change_names(tail), f) == False{} : Bool}) -> {K.mem(Laws.change_names(Bool.pick(List<&2, K.Change>, c, tail, K.Change{g, bv, av} <> tail)), f) == False{} : Bool}:
  match c:
    case True{}: absent
    case False{}:
      %Equal.sym(Bool, Nat.is_eq(g, f), False{}, ne) : {_ || K.mem(Laws.change_names(tail), f) == False{} : Bool}
      absent

def names_absent(fields: List<&2, Nat>, +b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +f: Nat, +absent: {K.mem(fields, f) == False{} : Bool}) -> {K.mem(Laws.change_names(K.diff_go(fields, b, a)), f) == False{} : Bool}:
  match fields:
    case Nil{}: {==}
    case Con{+g, +rest}: names_pick_absent(K.value_eq(K.lookup(b, g), K.lookup(a, g)), g, K.lookup(b, g), K.lookup(a, g), K.diff_go(rest, b, a), f, L.or_f_l(Nat.is_eq(g, f), K.mem(rest, f), absent), names_absent(rest, b, a, f, L.or_f_r(Nat.is_eq(g, f), K.mem(rest, f), absent)))

def names_pick_unique(c: Bool, +g: Nat, +bv: K.Value, +av: K.Value, +tail: List<&2, K.Change>, +unique: {Laws.distinct(Laws.change_names(tail)) == True{} : Bool}, +absent: {K.mem(Laws.change_names(tail), g) == False{} : Bool}) -> {Laws.distinct(Laws.change_names(Bool.pick(List<&2, K.Change>, c, tail, K.Change{g, bv, av} <> tail))) == True{} : Bool}:
  match c:
    case True{}: unique
    case False{}: L.and_i(Bool.not(K.mem(Laws.change_names(tail), g)), Laws.distinct(Laws.change_names(tail)), L.not_false(K.mem(Laws.change_names(tail), g), absent), unique)

def names_unique(fields: List<&2, Nat>, +b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +unique: {Laws.distinct(fields) == True{} : Bool}) -> {Laws.distinct(Laws.change_names(K.diff_go(fields, b, a))) == True{} : Bool}:
  match fields:
    case Nil{}: {==}
    case Con{+g, +rest}: names_pick_unique(K.value_eq(K.lookup(b, g), K.lookup(a, g)), g, K.lookup(b, g), K.lookup(a, g), K.diff_go(rest, b, a), names_unique(rest, b, a, L.and_r(Bool.not(K.mem(rest, g)), Laws.distinct(rest), unique)), names_absent(rest, b, a, g, L.not_true(K.mem(rest, g), L.and_l(Bool.not(K.mem(rest, g)), Laws.distinct(rest), unique))))
