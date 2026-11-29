import Base
import ../Kernel.bend as K
import ./logic.bend as L
import ./nat.bend as N

def mem_append_left(xs: List<&2, Nat>, +ys: List<&2, Nat>, +f: Nat, +h: {K.mem(xs, f) == True{} : Bool}) -> {K.mem(List.append(&2, Nat, xs, ys), f) == True{} : Bool}:
  match xs:
    case Nil{}: L.absurd_ft({K.mem(ys, f) == True{} : Bool}, h)
    case Con{+x, +rest}:
      L.or_cases({K.mem(List.append(&2, Nat, x <> rest, ys), f) == True{} : Bool}, Nat.is_eq(x, f), K.mem(rest, f), h,
        +head => L.or_true_l(Nat.is_eq(x, f), K.mem(List.append(&2, Nat, rest, ys), f), head),
        +tail => L.or_true_r(Nat.is_eq(x, f), K.mem(List.append(&2, Nat, rest, ys), f), mem_append_left(rest, ys, f, tail)))

def mem_append_right(xs: List<&2, Nat>, +ys: List<&2, Nat>, +f: Nat, +h: {K.mem(ys, f) == True{} : Bool}) -> {K.mem(List.append(&2, Nat, xs, ys), f) == True{} : Bool}:
  match xs:
    case Nil{}: h
    case Con{+x, +rest}: L.or_true_r(Nat.is_eq(x, f), K.mem(List.append(&2, Nat, rest, ys), f), mem_append_right(rest, ys, f, h))

def snoc_keeps(+acc: List<&2, Nat>, +x: Nat, +f: Nat, +h: {K.mem(acc, f) == True{} : Bool}) -> {K.mem(K.snoc_new(acc, x), f) == True{} : Bool}:
  L.bool_cases({K.mem(K.snoc_new(acc, x), f) == True{} : Bool}, K.mem(acc, x),
    +yes => L.subst(List<&2, Nat>, acc, K.snoc_new(acc, x), v => {K.mem(v, f) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.snoc_new(acc, x), acc, L.bpick_t(List<&2, Nat>, acc, List.append(&2, Nat, acc, [x]), K.mem(acc, x), yes)), h),
    +no => L.subst(List<&2, Nat>, List.append(&2, Nat, acc, [x]), K.snoc_new(acc, x), v => {K.mem(v, f) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.snoc_new(acc, x), List.append(&2, Nat, acc, [x]), L.bpick_f(List<&2, Nat>, acc, List.append(&2, Nat, acc, [x]), K.mem(acc, x), no)), mem_append_left(acc, [x], f, h)))

def snoc_has(+acc: List<&2, Nat>, +x: Nat) -> {K.mem(K.snoc_new(acc, x), x) == True{} : Bool}:
  L.bool_cases({K.mem(K.snoc_new(acc, x), x) == True{} : Bool}, K.mem(acc, x),
    +yes => L.subst(List<&2, Nat>, acc, K.snoc_new(acc, x), v => {K.mem(v, x) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.snoc_new(acc, x), acc, L.bpick_t(List<&2, Nat>, acc, List.append(&2, Nat, acc, [x]), K.mem(acc, x), yes)), yes),
    +no => L.subst(List<&2, Nat>, List.append(&2, Nat, acc, [x]), K.snoc_new(acc, x), v => {K.mem(v, x) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.snoc_new(acc, x), List.append(&2, Nat, acc, [x]), L.bpick_f(List<&2, Nat>, acc, List.append(&2, Nat, acc, [x]), K.mem(acc, x), no)), mem_append_right(acc, [x], x, L.or_true_l(Nat.is_eq(x, x), False{}, N.is_eq_refl(x)))))

def slots_keep(slots: List<&2, K.Slot>, +acc: List<&2, Nat>, +f: Nat, +h: {K.mem(acc, f) == True{} : Bool}) -> {K.mem(K.slot_fields(slots, acc), f) == True{} : Bool}:
  match slots:
    case Nil{}: h
    case Con{K.Slot{+g, v}, +rest}: slots_keep(rest, K.snoc_new(acc, g), f, snoc_keeps(acc, g, f, h))

def acc_absent(+slots: List<&2, K.Slot>, +acc: List<&2, Nat>, +f: Nat, +absent: {K.mem(K.slot_fields(slots, acc), f) == False{} : Bool}) -> {K.mem(acc, f) == False{} : Bool}:
  L.bool_cases({K.mem(acc, f) == False{} : Bool}, K.mem(acc, f),
    +yes => L.clash({K.mem(acc, f) == False{} : Bool}, K.mem(K.slot_fields(slots, acc), f), slots_keep(slots, acc, f, yes), absent),
    +no => no)

def lookup_missing(slots: List<&2, K.Slot>, +acc: List<&2, Nat>, +f: Nat, +absent: {K.mem(K.slot_fields(slots, acc), f) == False{} : Bool}) -> {K.lookup(slots, f) == K.Arr{Nil{}} : K.Value}:
  match slots:
    case Nil{}: {==}
    case Con{K.Slot{+g, +v}, +rest}:
      L.bool_cases({K.lookup(K.Slot{g, v} <> rest, f) == K.Arr{Nil{}} : K.Value}, Nat.is_eq(f, g),
        +yes =>
          +found = L.subst(Nat, g, f, x => {K.mem(K.slot_fields(rest, K.snoc_new(acc, g)), x) == True{} : Bool}, Equal.sym(Nat, f, g, N.eq_of_is_eq(f, g, yes)), slots_keep(rest, K.snoc_new(acc, g), g, snoc_has(acc, g)))
          L.clash({K.lookup(K.Slot{g, v} <> rest, f) == K.Arr{Nil{}} : K.Value}, K.mem(K.slot_fields(rest, K.snoc_new(acc, g)), f), found, absent),
        +no => Equal.trans(K.Value, K.lookup(K.Slot{g, v} <> rest, f), K.lookup(rest, f), K.Arr{Nil{}}, L.pick_f(K.Value, v, K.lookup(rest, f), Nat.is_eq(f, g), no), lookup_missing(rest, K.snoc_new(acc, g), f, absent)))

def changed_present(+b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +f: Nat, +changed: {K.value_eq(K.lookup(b, f), K.lookup(a, f)) == False{} : Bool}) -> {K.mem(K.step_fields(b, a), f) == True{} : Bool}:
  L.bool_cases({K.mem(K.step_fields(b, a), f) == True{} : Bool}, K.mem(K.step_fields(b, a), f),
    +yes => yes,
    +no =>
      +bm = lookup_missing(b, Nil{}, f, acc_absent(a, K.slot_fields(b, Nil{}), f, no))
      +am = lookup_missing(a, K.slot_fields(b, Nil{}), f, no)
      +eq1 = Equal.cong(K.Value, Bool, x => K.value_eq(x, K.lookup(a, f)), K.lookup(b, f), K.Arr{Nil{}}, bm)
      +eq2 = Equal.cong(K.Value, Bool, x => K.value_eq(K.Arr{Nil{}}, x), K.lookup(a, f), K.Arr{Nil{}}, am)
      L.clash({K.mem(K.step_fields(b, a), f) == True{} : Bool}, K.value_eq(K.lookup(b, f), K.lookup(a, f)), Equal.trans(Bool, K.value_eq(K.lookup(b, f), K.lookup(a, f)), K.value_eq(K.Arr{Nil{}}, K.lookup(a, f)), True{}, eq1, eq2), changed))
