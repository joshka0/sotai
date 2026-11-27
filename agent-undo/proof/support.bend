import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./fields.bend as F

def domain(+ui: List<&2, K.Slot>) -> List<&2, Nat>:
  K.slot_fields(ui, Nil{})

def fields(xs: List<&2, Nat>, +base: List<&2, Nat>) -> Bool:
  match xs:
    case Nil{}: True{}
    case Con{+f, rest}: K.mem(base, f) && fields(rest, base)

def slots(xs: List<&2, K.Slot>, +base: List<&2, Nat>) -> Bool:
  match xs:
    case Nil{}: True{}
    case Con{K.Slot{f, v}, rest}: K.mem(base, f) && slots(rest, base)

def changes(xs: List<&2, K.Change>, +base: List<&2, Nat>) -> Bool:
  fields(Laws.change_names(xs), base)

def weaken(xs: List<&2, Nat>, +base: List<&2, Nat>, +g: Nat, +h: {fields(xs, base) == True{} : Bool}) -> {fields(xs, g <> base) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+f, +rest}: L.and_i(K.mem(g <> base, f), fields(rest, g <> base), L.or_true_r(Nat.is_eq(g, f), K.mem(base, f), L.and_l(K.mem(base, f), fields(rest, base), h)), weaken(rest, base, g, L.and_r(K.mem(base, f), fields(rest, base), h)))

def fields_self(xs: List<&2, Nat>) -> {fields(xs, xs) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+f, +rest}: L.and_i(K.mem(f <> rest, f), fields(rest, f <> rest), L.or_true_l(Nat.is_eq(f, f), K.mem(rest, f), N.is_eq_refl(f)), weaken(rest, rest, f, fields_self(rest)))

def fields_append(xs: List<&2, Nat>, +ys: List<&2, Nat>, +base: List<&2, Nat>, +hx: {fields(xs, base) == True{} : Bool}, +hy: {fields(ys, base) == True{} : Bool}) -> {fields(List.append(&2, Nat, xs, ys), base) == True{} : Bool}:
  match xs:
    case Nil{}: hy
    case Con{+f, +rest}: L.and_i(K.mem(base, f), fields(List.append(&2, Nat, rest, ys), base), L.and_l(K.mem(base, f), fields(rest, base), hx), fields_append(rest, ys, base, L.and_r(K.mem(base, f), fields(rest, base), hx), hy))

def fields_snoc(+acc: List<&2, Nat>, +f: Nat, +base: List<&2, Nat>, +h: {fields(acc, base) == True{} : Bool}, +hf: {K.mem(base, f) == True{} : Bool}) -> {fields(K.snoc_new(acc, f), base) == True{} : Bool}:
  L.bool_cases({fields(K.snoc_new(acc, f), base) == True{} : Bool}, K.mem(acc, f),
    +yes => L.subst(List<&2, Nat>, acc, K.snoc_new(acc, f), x => {fields(x, base) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.snoc_new(acc, f), acc, L.bpick_t(List<&2, Nat>, acc, List.append(&2, Nat, acc, [f]), K.mem(acc, f), yes)), h),
    +no => L.subst(List<&2, Nat>, List.append(&2, Nat, acc, [f]), K.snoc_new(acc, f), x => {fields(x, base) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.snoc_new(acc, f), List.append(&2, Nat, acc, [f]), L.bpick_f(List<&2, Nat>, acc, List.append(&2, Nat, acc, [f]), K.mem(acc, f), no)), fields_append(acc, [f], base, h, L.and_i(K.mem(base, f), True{}, hf, {==}))))

def field_slots(xs: List<&2, K.Slot>, +acc: List<&2, Nat>, +base: List<&2, Nat>, +hx: {slots(xs, base) == True{} : Bool}, +ha: {fields(acc, base) == True{} : Bool}) -> {fields(K.slot_fields(xs, acc), base) == True{} : Bool}:
  match xs:
    case Nil{}: ha
    case Con{K.Slot{+f, v}, +rest}: field_slots(rest, K.snoc_new(acc, f), base, L.and_r(K.mem(base, f), slots(rest, base), hx), fields_snoc(acc, f, base, ha, L.and_l(K.mem(base, f), slots(rest, base), hx)))

def slots_own(xs: List<&2, K.Slot>, +acc: List<&2, Nat>) -> {slots(xs, K.slot_fields(xs, acc)) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{K.Slot{+f, v}, +rest}: L.and_i(K.mem(K.slot_fields(rest, K.snoc_new(acc, f)), f), slots(rest, K.slot_fields(rest, K.snoc_new(acc, f))), F.slots_keep(rest, K.snoc_new(acc, f), f, F.snoc_has(acc, f)), slots_own(rest, K.snoc_new(acc, f)))

def slot_fields_set(ui: List<&2, K.Slot>, +g: Nat, +v: K.Value, +acc: List<&2, Nat>) -> {K.slot_fields(K.set_slot(ui, g, v), acc) == K.slot_fields(ui, acc) : List<&2, Nat>}:
  match ui:
    case Nil{}: {==}
    case Con{K.Slot{+h, +w}, +rest}:
      L.bool_cases({K.slot_fields(K.set_slot(K.Slot{h, w} <> rest, g, v), acc) == K.slot_fields(K.Slot{h, w} <> rest, acc) : List<&2, Nat>}, Nat.is_eq(g, h),
        +yes =>
          %Equal.sym(List<&2, K.Slot>, K.set_slot(K.Slot{h, w} <> rest, g, v), K.Slot{h, v} <> rest, L.pick_t(List<&2, K.Slot>, K.Slot{h, v} <> rest, K.Slot{h, w} <> K.set_slot(rest, g, v), Nat.is_eq(g, h), yes)) : {K.slot_fields(_, acc) == K.slot_fields(K.Slot{h, w} <> rest, acc) : List<&2, Nat>}
          {==},
        +no =>
          %Equal.sym(List<&2, K.Slot>, K.set_slot(K.Slot{h, w} <> rest, g, v), K.Slot{h, w} <> K.set_slot(rest, g, v), L.pick_f(List<&2, K.Slot>, K.Slot{h, v} <> rest, K.Slot{h, w} <> K.set_slot(rest, g, v), Nat.is_eq(g, h), no)) : {K.slot_fields(_, acc) == K.slot_fields(K.Slot{h, w} <> rest, acc) : List<&2, Nat>}
          slot_fields_set(rest, g, v, K.snoc_new(acc, h)))

def slot_fields_apply(patch: List<&2, K.Slot>, +ui: List<&2, K.Slot>, +acc: List<&2, Nat>) -> {K.slot_fields(K.apply(patch, ui), acc) == K.slot_fields(ui, acc) : List<&2, Nat>}:
  match patch:
    case Nil{}: {==}
    case Con{K.Slot{+g, +v}, +rest}: Equal.trans(List<&2, Nat>, K.slot_fields(K.apply(rest, K.set_slot(ui, g, v)), acc), K.slot_fields(K.set_slot(ui, g, v), acc), K.slot_fields(ui, acc), slot_fields_apply(rest, K.set_slot(ui, g, v), acc), slot_fields_set(ui, g, v, acc))

def diff_pick(c: Bool, +g: Nat, +bv: K.Value, +av: K.Value, +tail: List<&2, K.Change>, +base: List<&2, Nat>, +hf: {K.mem(base, g) == True{} : Bool}, +ht: {changes(tail, base) == True{} : Bool}) -> {changes(Bool.pick(List<&2, K.Change>, c, tail, K.Change{g, bv, av} <> tail), base) == True{} : Bool}:
  match c:
    case True{}: ht
    case False{}: L.and_i(K.mem(base, g), changes(tail, base), hf, ht)

def diff_go(fields_: List<&2, Nat>, +b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +base: List<&2, Nat>, +h: {fields(fields_, base) == True{} : Bool}) -> {changes(K.diff_go(fields_, b, a), base) == True{} : Bool}:
  match fields_:
    case Nil{}: {==}
    case Con{+f, +rest}: diff_pick(K.value_eq(K.lookup(b, f), K.lookup(a, f)), f, K.lookup(b, f), K.lookup(a, f), K.diff_go(rest, b, a), base, L.and_l(K.mem(base, f), fields(rest, base), h), diff_go(rest, b, a, base, L.and_r(K.mem(base, f), fields(rest, base), h)))

def diff_supported(+ui: List<&2, K.Slot>, +edits: List<&2, K.Slot>) -> {changes(K.diff(ui, K.apply(edits, ui)), domain(ui)) == True{} : Bool}:
  +after = K.apply(edits, ui)
  +after_slots = L.subst(List<&2, Nat>, domain(after), domain(ui), x => {slots(after, x) == True{} : Bool}, slot_fields_apply(edits, ui, Nil{}), slots_own(after, Nil{}))
  diff_go(K.step_fields(ui, after), ui, after, domain(ui), field_slots(after, domain(ui), domain(ui), after_slots, fields_self(domain(ui))))
