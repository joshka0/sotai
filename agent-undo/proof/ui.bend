import Base
import ../Kernel.bend as K
import ./logic.bend as L
import ./nat.bend as N
import ./unique.bend as U

def avoids(patch: List<&2, K.Slot>, +f: Nat) -> Bool:
  match patch:
    case Nil{}: True{}
    case Con{K.Slot{g, v}, rest}: Bool.not(Nat.is_eq(g, f)) && avoids(rest, f)

def avoids_append(xs: List<&2, K.Slot>, +ys: List<&2, K.Slot>, +f: Nat, +hx: {avoids(xs, f) == True{} : Bool}, +hy: {avoids(ys, f) == True{} : Bool}) -> {avoids(List.append(&2, K.Slot, xs, ys), f) == True{} : Bool}:
  match xs:
    case Nil{}: hy
    case Con{K.Slot{+g, +v}, +rest}:
      L.and_i(Bool.not(Nat.is_eq(g, f)), avoids(List.append(&2, K.Slot, rest, ys), f), L.and_l(Bool.not(Nat.is_eq(g, f)), avoids(rest, f), hx), avoids_append(rest, ys, f, L.and_r(Bool.not(Nat.is_eq(g, f)), avoids(rest, f), hx), hy))

def avoids_put(+patch: List<&2, K.Slot>, +g: Nat, +v: K.Value, +f: Nat, +ne: {Nat.is_eq(g, f) == False{} : Bool}, +h: {avoids(patch, f) == True{} : Bool}) -> {avoids(K.put_slot(patch, g, v), f) == True{} : Bool}:
  avoids_append(patch, [K.Slot{g, v}], f, h, L.and_i(Bool.not(Nat.is_eq(g, f)), True{}, L.not_false(Nat.is_eq(g, f), ne), {==}))

def lookup_set_other(ui: List<&2, K.Slot>, +g: Nat, +v: K.Value, +f: Nat, +ne: {Nat.is_eq(g, f) == False{} : Bool}) -> {K.lookup(K.set_slot(ui, g, v), f) == K.lookup(ui, f) : K.Value}:
  match ui:
    case Nil{}: {==}
    case Con{K.Slot{+h, +w}, +rest}:
      L.bool_cases({K.lookup(K.set_slot(K.Slot{h, w} <> rest, g, v), f) == K.lookup(K.Slot{h, w} <> rest, f) : K.Value}, Nat.is_eq(g, h),
        +yes =>
          +fh = L.subst(Nat, g, h, x => {Nat.is_eq(f, x) == False{} : Bool}, N.eq_of_is_eq(g, h, yes), Equal.trans(Bool, Nat.is_eq(f, g), Nat.is_eq(g, f), False{}, N.is_eq_sym(f, g), ne))
          %Equal.sym(List<&2, K.Slot>, K.set_slot(K.Slot{h, w} <> rest, g, v), K.Slot{h, v} <> rest, L.pick_t(List<&2, K.Slot>, K.Slot{h, v} <> rest, K.Slot{h, w} <> K.set_slot(rest, g, v), Nat.is_eq(g, h), yes)) : {K.lookup(_, f) == K.lookup(K.Slot{h, w} <> rest, f) : K.Value}
          Equal.trans(K.Value, K.lookup(K.Slot{h, v} <> rest, f), K.lookup(rest, f), K.lookup(K.Slot{h, w} <> rest, f), L.pick_f(K.Value, v, K.lookup(rest, f), Nat.is_eq(f, h), fh), Equal.sym(K.Value, K.lookup(K.Slot{h, w} <> rest, f), K.lookup(rest, f), L.pick_f(K.Value, w, K.lookup(rest, f), Nat.is_eq(f, h), fh))),
        +no =>
          %Equal.sym(List<&2, K.Slot>, K.set_slot(K.Slot{h, w} <> rest, g, v), K.Slot{h, w} <> K.set_slot(rest, g, v), L.pick_f(List<&2, K.Slot>, K.Slot{h, v} <> rest, K.Slot{h, w} <> K.set_slot(rest, g, v), Nat.is_eq(g, h), no)) : {K.lookup(_, f) == K.lookup(K.Slot{h, w} <> rest, f) : K.Value}
          Equal.cong(K.Value, K.Value, x => Bool.pick(Unit -> K.Value, Nat.is_eq(f, h), u => w, u => x)(Unit{}), K.lookup(K.set_slot(rest, g, v), f), K.lookup(rest, f), lookup_set_other(rest, g, v, f, ne)))

def apply_avoids(patch: List<&2, K.Slot>, +ui: List<&2, K.Slot>, +f: Nat, +h: {avoids(patch, f) == True{} : Bool}) -> {K.lookup(K.apply(patch, ui), f) == K.lookup(ui, f) : K.Value}:
  match patch:
    case Nil{}: {==}
    case Con{K.Slot{+g, +v}, +rest}:
      Equal.trans(K.Value, K.lookup(K.apply(rest, K.set_slot(ui, g, v)), f), K.lookup(K.set_slot(ui, g, v), f), K.lookup(ui, f), apply_avoids(rest, K.set_slot(ui, g, v), f, L.and_r(Bool.not(Nat.is_eq(g, f)), avoids(rest, f), h)), lookup_set_other(ui, g, v, f, L.not_true(Nat.is_eq(g, f), L.and_l(Bool.not(Nat.is_eq(g, f)), avoids(rest, f), h))))

def snoc_absent(+acc: List<&2, Nat>, +g: Nat, +f: Nat, +ha: {K.mem(acc, f) == False{} : Bool}, +hg: {Nat.is_eq(g, f) == False{} : Bool}) -> {K.mem(K.snoc_new(acc, g), f) == False{} : Bool}:
  L.bool_cases({K.mem(K.snoc_new(acc, g), f) == False{} : Bool}, K.mem(acc, g),
    +yes => L.subst(List<&2, Nat>, acc, K.snoc_new(acc, g), x => {K.mem(x, f) == False{} : Bool}, Equal.sym(List<&2, Nat>, K.snoc_new(acc, g), acc, L.bpick_t(List<&2, Nat>, acc, List.append(&2, Nat, acc, [g]), K.mem(acc, g), yes)), ha),
    +no => L.subst(List<&2, Nat>, List.append(&2, Nat, acc, [g]), K.snoc_new(acc, g), x => {K.mem(x, f) == False{} : Bool}, Equal.sym(List<&2, Nat>, K.snoc_new(acc, g), List.append(&2, Nat, acc, [g]), L.bpick_f(List<&2, Nat>, acc, List.append(&2, Nat, acc, [g]), K.mem(acc, g), no)), U.mem_append_false(acc, [g], f, ha, Equal.cong(Bool, Bool, x => x || False{}, Nat.is_eq(g, f), False{}, hg))))

def set_present(ui: List<&2, K.Slot>, +acc: List<&2, Nat>, +f: Nat, +v: K.Value, +ha: {K.mem(acc, f) == False{} : Bool}, +hf: {K.mem(K.slot_fields(ui, acc), f) == True{} : Bool}) -> {K.lookup(K.set_slot(ui, f, v), f) == v : K.Value}:
  match ui:
    case Nil{}: L.clash({K.Arr{Nil{}} == v : K.Value}, K.mem(acc, f), hf, ha)
    case Con{K.Slot{+g, +w}, +rest}:
      L.bool_cases({K.lookup(K.set_slot(K.Slot{g, w} <> rest, f, v), f) == v : K.Value}, Nat.is_eq(f, g),
        +yes =>
          %Equal.sym(List<&2, K.Slot>, K.set_slot(K.Slot{g, w} <> rest, f, v), K.Slot{g, v} <> rest, L.pick_t(List<&2, K.Slot>, K.Slot{g, v} <> rest, K.Slot{g, w} <> K.set_slot(rest, f, v), Nat.is_eq(f, g), yes)) : {K.lookup(_, f) == v : K.Value}
          L.pick_t(K.Value, v, K.lookup(rest, f), Nat.is_eq(f, g), yes),
        +no =>
          %Equal.sym(List<&2, K.Slot>, K.set_slot(K.Slot{g, w} <> rest, f, v), K.Slot{g, w} <> K.set_slot(rest, f, v), L.pick_f(List<&2, K.Slot>, K.Slot{g, v} <> rest, K.Slot{g, w} <> K.set_slot(rest, f, v), Nat.is_eq(f, g), no)) : {K.lookup(_, f) == v : K.Value}
          Equal.trans(K.Value, K.lookup(K.Slot{g, w} <> K.set_slot(rest, f, v), f), K.lookup(K.set_slot(rest, f, v), f), v, L.pick_f(K.Value, w, K.lookup(K.set_slot(rest, f, v), f), Nat.is_eq(f, g), no), set_present(rest, K.snoc_new(acc, g), f, v, snoc_absent(acc, g, f, ha, Equal.trans(Bool, Nat.is_eq(g, f), Nat.is_eq(f, g), False{}, N.is_eq_sym(g, f), no)), hf)))
