import Base
import ../Kernel.bend as K
import ./logic.bend as L
import ./nat.bend as N

def here(+h: Nat, +w: K.Value, +rest: List<&2, K.Slot>, +f: Nat, +v: K.Value, +yes: {Nat.is_eq(f, h) == True{} : Bool}) -> {K.set_slot(K.Slot{h, w} <> rest, f, v) == K.Slot{h, v} <> rest : List<&2, K.Slot>}:
  L.pick_t(List<&2, K.Slot>, K.Slot{h, v} <> rest, K.Slot{h, w} <> K.set_slot(rest, f, v), Nat.is_eq(f, h), yes)

def there(+h: Nat, +w: K.Value, +rest: List<&2, K.Slot>, +f: Nat, +v: K.Value, +no: {Nat.is_eq(f, h) == False{} : Bool}) -> {K.set_slot(K.Slot{h, w} <> rest, f, v) == K.Slot{h, w} <> K.set_slot(rest, f, v) : List<&2, K.Slot>}:
  L.pick_f(List<&2, K.Slot>, K.Slot{h, v} <> rest, K.Slot{h, w} <> K.set_slot(rest, f, v), Nat.is_eq(f, h), no)

def first(+h: Nat, +w: K.Value, +rest: List<&2, K.Slot>, +f: Nat, +a: K.Value, +g: Nat, +b: K.Value, +fh: {Nat.is_eq(f, h) == True{} : Bool}, +gh: {Nat.is_eq(g, h) == False{} : Bool}) -> {K.set_slot(K.set_slot(K.Slot{h, w} <> rest, f, a), g, b) == K.Slot{h, a} <> K.set_slot(rest, g, b) : List<&2, K.Slot>}:
  Equal.trans(List<&2, K.Slot>, K.set_slot(K.set_slot(K.Slot{h, w} <> rest, f, a), g, b), K.set_slot(K.Slot{h, a} <> rest, g, b), K.Slot{h, a} <> K.set_slot(rest, g, b), Equal.cong(List<&2, K.Slot>, List<&2, K.Slot>, x => K.set_slot(x, g, b), K.set_slot(K.Slot{h, w} <> rest, f, a), K.Slot{h, a} <> rest, here(h, w, rest, f, a, fh)), there(h, a, rest, g, b, gh))

def second(+h: Nat, +w: K.Value, +rest: List<&2, K.Slot>, +f: Nat, +a: K.Value, +g: Nat, +b: K.Value, +fh: {Nat.is_eq(f, h) == False{} : Bool}, +gh: {Nat.is_eq(g, h) == True{} : Bool}) -> {K.set_slot(K.set_slot(K.Slot{h, w} <> rest, f, a), g, b) == K.Slot{h, b} <> K.set_slot(rest, f, a) : List<&2, K.Slot>}:
  Equal.trans(List<&2, K.Slot>, K.set_slot(K.set_slot(K.Slot{h, w} <> rest, f, a), g, b), K.set_slot(K.Slot{h, w} <> K.set_slot(rest, f, a), g, b), K.Slot{h, b} <> K.set_slot(rest, f, a), Equal.cong(List<&2, K.Slot>, List<&2, K.Slot>, x => K.set_slot(x, g, b), K.set_slot(K.Slot{h, w} <> rest, f, a), K.Slot{h, w} <> K.set_slot(rest, f, a), there(h, w, rest, f, a, fh)), here(h, w, K.set_slot(rest, f, a), g, b, gh))

def neither(+h: Nat, +w: K.Value, +rest: List<&2, K.Slot>, +f: Nat, +a: K.Value, +g: Nat, +b: K.Value, +fh: {Nat.is_eq(f, h) == False{} : Bool}, +gh: {Nat.is_eq(g, h) == False{} : Bool}) -> {K.set_slot(K.set_slot(K.Slot{h, w} <> rest, f, a), g, b) == K.Slot{h, w} <> K.set_slot(K.set_slot(rest, f, a), g, b) : List<&2, K.Slot>}:
  Equal.trans(List<&2, K.Slot>, K.set_slot(K.set_slot(K.Slot{h, w} <> rest, f, a), g, b), K.set_slot(K.Slot{h, w} <> K.set_slot(rest, f, a), g, b), K.Slot{h, w} <> K.set_slot(K.set_slot(rest, f, a), g, b), Equal.cong(List<&2, K.Slot>, List<&2, K.Slot>, x => K.set_slot(x, g, b), K.set_slot(K.Slot{h, w} <> rest, f, a), K.Slot{h, w} <> K.set_slot(rest, f, a), there(h, w, rest, f, a, fh)), there(h, w, K.set_slot(rest, f, a), g, b, gh))

def twice(ui: List<&2, K.Slot>, +f: Nat, +b: K.Value, +a: K.Value) -> {K.set_slot(K.set_slot(ui, f, b), f, a) == K.set_slot(ui, f, a) : List<&2, K.Slot>}:
  match ui:
    case Nil{}: {==}
    case Con{K.Slot{+g, +w}, +rest}:
      L.bool_cases({K.set_slot(K.set_slot(K.Slot{g, w} <> rest, f, b), f, a) == K.set_slot(K.Slot{g, w} <> rest, f, a) : List<&2, K.Slot>}, Nat.is_eq(f, g),
        +yes =>
          %Equal.sym(List<&2, K.Slot>, K.set_slot(K.Slot{g, w} <> rest, f, b), K.Slot{g, b} <> rest, here(g, w, rest, f, b, yes)) : {K.set_slot(_, f, a) == K.set_slot(K.Slot{g, w} <> rest, f, a) : List<&2, K.Slot>}
          Equal.trans(List<&2, K.Slot>, K.set_slot(K.Slot{g, b} <> rest, f, a), K.Slot{g, a} <> rest, K.set_slot(K.Slot{g, w} <> rest, f, a), here(g, b, rest, f, a, yes), Equal.sym(List<&2, K.Slot>, K.set_slot(K.Slot{g, w} <> rest, f, a), K.Slot{g, a} <> rest, here(g, w, rest, f, a, yes))),
        +no => Equal.trans(List<&2, K.Slot>, K.set_slot(K.set_slot(K.Slot{g, w} <> rest, f, b), f, a), K.Slot{g, w} <> K.set_slot(K.set_slot(rest, f, b), f, a), K.set_slot(K.Slot{g, w} <> rest, f, a), neither(g, w, rest, f, b, f, a, no, no), Equal.trans(List<&2, K.Slot>, K.Slot{g, w} <> K.set_slot(K.set_slot(rest, f, b), f, a), K.Slot{g, w} <> K.set_slot(rest, f, a), K.set_slot(K.Slot{g, w} <> rest, f, a), Equal.cong(List<&2, K.Slot>, List<&2, K.Slot>, x => K.Slot{g, w} <> x, K.set_slot(K.set_slot(rest, f, b), f, a), K.set_slot(rest, f, a), twice(rest, f, b, a)), Equal.sym(List<&2, K.Slot>, K.set_slot(K.Slot{g, w} <> rest, f, a), K.Slot{g, w} <> K.set_slot(rest, f, a), there(g, w, rest, f, a, no)))))

def commute(ui: List<&2, K.Slot>, +f: Nat, +a: K.Value, +g: Nat, +b: K.Value, +ne: {Nat.is_eq(f, g) == False{} : Bool}) -> {K.set_slot(K.set_slot(ui, f, a), g, b) == K.set_slot(K.set_slot(ui, g, b), f, a) : List<&2, K.Slot>}:
  match ui:
    case Nil{}: {==}
    case Con{K.Slot{+h, +w}, +rest}:
      L.bool_cases({K.set_slot(K.set_slot(K.Slot{h, w} <> rest, f, a), g, b) == K.set_slot(K.set_slot(K.Slot{h, w} <> rest, g, b), f, a) : List<&2, K.Slot>}, Nat.is_eq(f, h),
        +yes =>
          +gh = L.subst(Nat, f, h, x => {Nat.is_eq(g, x) == False{} : Bool}, N.eq_of_is_eq(f, h, yes), Equal.trans(Bool, Nat.is_eq(g, f), Nat.is_eq(f, g), False{}, N.is_eq_sym(g, f), ne))
          Equal.trans(List<&2, K.Slot>, K.set_slot(K.set_slot(K.Slot{h, w} <> rest, f, a), g, b), K.Slot{h, a} <> K.set_slot(rest, g, b), K.set_slot(K.set_slot(K.Slot{h, w} <> rest, g, b), f, a), first(h, w, rest, f, a, g, b, yes, gh), Equal.sym(List<&2, K.Slot>, K.set_slot(K.set_slot(K.Slot{h, w} <> rest, g, b), f, a), K.Slot{h, a} <> K.set_slot(rest, g, b), second(h, w, rest, g, b, f, a, gh, yes))),
        +no => L.bool_cases({K.set_slot(K.set_slot(K.Slot{h, w} <> rest, f, a), g, b) == K.set_slot(K.set_slot(K.Slot{h, w} <> rest, g, b), f, a) : List<&2, K.Slot>}, Nat.is_eq(g, h),
          +yesg => Equal.trans(List<&2, K.Slot>, K.set_slot(K.set_slot(K.Slot{h, w} <> rest, f, a), g, b), K.Slot{h, b} <> K.set_slot(rest, f, a), K.set_slot(K.set_slot(K.Slot{h, w} <> rest, g, b), f, a), second(h, w, rest, f, a, g, b, no, yesg), Equal.sym(List<&2, K.Slot>, K.set_slot(K.set_slot(K.Slot{h, w} <> rest, g, b), f, a), K.Slot{h, b} <> K.set_slot(rest, f, a), first(h, w, rest, g, b, f, a, yesg, no))),
          +nog => Equal.trans(List<&2, K.Slot>, K.set_slot(K.set_slot(K.Slot{h, w} <> rest, f, a), g, b), K.Slot{h, w} <> K.set_slot(K.set_slot(rest, f, a), g, b), K.set_slot(K.set_slot(K.Slot{h, w} <> rest, g, b), f, a), neither(h, w, rest, f, a, g, b, no, nog), Equal.trans(List<&2, K.Slot>, K.Slot{h, w} <> K.set_slot(K.set_slot(rest, f, a), g, b), K.Slot{h, w} <> K.set_slot(K.set_slot(rest, g, b), f, a), K.set_slot(K.set_slot(K.Slot{h, w} <> rest, g, b), f, a), Equal.cong(List<&2, K.Slot>, List<&2, K.Slot>, x => K.Slot{h, w} <> x, K.set_slot(K.set_slot(rest, f, a), g, b), K.set_slot(K.set_slot(rest, g, b), f, a), commute(rest, f, a, g, b, ne)), Equal.sym(List<&2, K.Slot>, K.set_slot(K.set_slot(K.Slot{h, w} <> rest, g, b), f, a), K.Slot{h, w} <> K.set_slot(K.set_slot(rest, g, b), f, a), neither(h, w, rest, g, b, f, a, nog, no))))))
