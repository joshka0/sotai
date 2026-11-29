import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./fields.bend as F
import ./nat.bend as N

def equal_fields(fields: List<&2, Nat>, +b: List<&2, K.Slot>, +a: List<&2, K.Slot>) -> Bool:
  match fields:
    case Nil{}: True{}
    case Con{+f, rest}: K.value_eq(K.lookup(b, f), K.lookup(a, f)) && equal_fields(rest, b, a)

def equal_append(xs: List<&2, Nat>, +ys: List<&2, Nat>, +b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +hx: {equal_fields(xs, b, a) == True{} : Bool}, +hy: {equal_fields(ys, b, a) == True{} : Bool}) -> {equal_fields(List.append(&2, Nat, xs, ys), b, a) == True{} : Bool}:
  match xs:
    case Nil{}: hy
    case Con{+f, +rest}:
      L.and_i(K.value_eq(K.lookup(b, f), K.lookup(a, f)), equal_fields(List.append(&2, Nat, rest, ys), b, a), L.and_l(K.value_eq(K.lookup(b, f), K.lookup(a, f)), equal_fields(rest, b, a), hx), equal_append(rest, ys, b, a, L.and_r(K.value_eq(K.lookup(b, f), K.lookup(a, f)), equal_fields(rest, b, a), hx), hy))

def equal_snoc(+acc: List<&2, Nat>, +f: Nat, +b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +hacc: {equal_fields(acc, b, a) == True{} : Bool}, +hf: {K.value_eq(K.lookup(b, f), K.lookup(a, f)) == True{} : Bool}) -> {equal_fields(K.snoc_new(acc, f), b, a) == True{} : Bool}:
  L.bool_cases({equal_fields(K.snoc_new(acc, f), b, a) == True{} : Bool}, K.mem(acc, f),
    +yes => L.subst(List<&2, Nat>, acc, K.snoc_new(acc, f), x => {equal_fields(x, b, a) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.snoc_new(acc, f), acc, L.bpick_t(List<&2, Nat>, acc, List.append(&2, Nat, acc, [f]), K.mem(acc, f), yes)), hacc),
    +no => L.subst(List<&2, Nat>, List.append(&2, Nat, acc, [f]), K.snoc_new(acc, f), x => {equal_fields(x, b, a) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.snoc_new(acc, f), List.append(&2, Nat, acc, [f]), L.bpick_f(List<&2, Nat>, acc, List.append(&2, Nat, acc, [f]), K.mem(acc, f), no)), equal_append(acc, [f], b, a, hacc, L.and_i(K.value_eq(K.lookup(b, f), K.lookup(a, f)), True{}, hf, {==}))))

def equal_slots(slots: List<&2, K.Slot>, +acc: List<&2, Nat>, +b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +holds: {Laws.holds_in(slots, b, a) == True{} : Bool}, +hacc: {equal_fields(acc, b, a) == True{} : Bool}) -> {equal_fields(K.slot_fields(slots, acc), b, a) == True{} : Bool}:
  match slots:
    case Nil{}: hacc
    case Con{K.Slot{+f, v}, +rest}:
      equal_slots(rest, K.snoc_new(acc, f), b, a, L.and_r(K.value_eq(K.lookup(b, f), K.lookup(a, f)), Laws.holds_in(rest, b, a), holds), equal_snoc(acc, f, b, a, hacc, L.and_l(K.value_eq(K.lookup(b, f), K.lookup(a, f)), Laws.holds_in(rest, b, a), holds)))

def diff_empty(fields: List<&2, Nat>, +b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +h: {equal_fields(fields, b, a) == True{} : Bool}) -> {K.diff_go(fields, b, a) == Nil{} : List<&2, K.Change>}:
  match fields:
    case Nil{}: {==}
    case Con{+f, +rest}:
      Equal.trans(List<&2, K.Change>, K.diff_go(f <> rest, b, a), K.diff_go(rest, b, a), Nil{}, L.bpick_t(List<&2, K.Change>, K.diff_go(rest, b, a), K.Change{f, K.lookup(b, f), K.lookup(a, f)} <> K.diff_go(rest, b, a), K.value_eq(K.lookup(b, f), K.lookup(a, f)), L.and_l(K.value_eq(K.lookup(b, f), K.lookup(a, f)), equal_fields(rest, b, a), h)), diff_empty(rest, b, a, L.and_r(K.value_eq(K.lookup(b, f), K.lookup(a, f)), equal_fields(rest, b, a), h)))

def quiet_diff(+b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +h: {Laws.same_values(b, a) == True{} : Bool}) -> {K.diff(b, a) == Nil{} : List<&2, K.Change>}:
  diff_empty(K.step_fields(b, a), b, a, equal_slots(a, K.slot_fields(b, Nil{}), b, a, L.and_r(Laws.holds_in(b, b, a), Laws.holds_in(a, b, a), h), equal_slots(b, Nil{}, b, a, L.and_l(Laws.holds_in(b, b, a), Laws.holds_in(a, b, a), h), {==})))

def nochange(o: K.Origin, +cap: Nat, +s: K.Stack, +i: Nat, +t: Nat) -> {K.observe_by(o, cap, s, i, t, Nil{}, Nil{}) == s : K.Stack}:
  match o:
    case K.Person{}: {==}
    case K.Agent{}: {==}
    case K.System{}: {==}

def change_pick(c: Bool, +g: Nat, +bv: K.Value, +av: K.Value, +tail: List<&2, K.Change>, +f: Nat, +ne: {Nat.is_eq(f, g) == False{} : Bool}) -> {Laws.change_at(Bool.pick(List<&2, K.Change>, c, tail, K.Change{g, bv, av} <> tail), f) == Laws.change_at(tail, f) : Maybe<&2, K.Change>}:
  match c:
    case True{}: {==}
    case False{}: L.pick_f(Maybe<&2, K.Change>, Some{K.Change{g, bv, av}}, Laws.change_at(tail, f), Nat.is_eq(f, g), ne)

def quiet_field(fields: List<&2, Nat>, +b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +f: Nat, +quiet: {K.value_eq(K.lookup(b, f), K.lookup(a, f)) == True{} : Bool}) -> {Laws.change_at(K.diff_go(fields, b, a), f) == None{} : Maybe<&2, K.Change>}:
  match fields:
    case Nil{}: {==}
    case Con{+g, +rest}:
      L.bool_cases({Laws.change_at(K.diff_go(g <> rest, b, a), f) == None{} : Maybe<&2, K.Change>}, Nat.is_eq(f, g),
        +yes =>
          +qg = L.subst(Nat, f, g, x => {K.value_eq(K.lookup(b, x), K.lookup(a, x)) == True{} : Bool}, N.eq_of_is_eq(f, g, yes), quiet)
          Equal.trans(Maybe<&2, K.Change>, Laws.change_at(K.diff_go(g <> rest, b, a), f), Laws.change_at(K.diff_go(rest, b, a), f), None{}, Equal.cong(List<&2, K.Change>, Maybe<&2, K.Change>, x => Laws.change_at(x, f), K.diff_go(g <> rest, b, a), K.diff_go(rest, b, a), L.bpick_t(List<&2, K.Change>, K.diff_go(rest, b, a), K.Change{g, K.lookup(b, g), K.lookup(a, g)} <> K.diff_go(rest, b, a), K.value_eq(K.lookup(b, g), K.lookup(a, g)), qg)), quiet_field(rest, b, a, f, quiet)),
        +no => Equal.trans(Maybe<&2, K.Change>, Laws.change_at(K.diff_go(g <> rest, b, a), f), Laws.change_at(K.diff_go(rest, b, a), f), None{}, change_pick(K.value_eq(K.lookup(b, g), K.lookup(a, g)), g, K.lookup(b, g), K.lookup(a, g), K.diff_go(rest, b, a), f, no), quiet_field(rest, b, a, f, quiet)))

def diff_here(+g: Nat, +rest: List<&2, Nat>, +b: List<&2, K.Slot>, +a: List<&2, K.Slot>) -> {Laws.change_at(K.diff_go(g <> rest, b, a), g) == Laws.expected_change(g, b, a) : Maybe<&2, K.Change>}:
  L.bool_cases({Laws.change_at(K.diff_go(g <> rest, b, a), g) == Laws.expected_change(g, b, a) : Maybe<&2, K.Change>}, K.value_eq(K.lookup(b, g), K.lookup(a, g)),
    +yes => Equal.trans(Maybe<&2, K.Change>, Laws.change_at(K.diff_go(g <> rest, b, a), g), None{}, Laws.expected_change(g, b, a), quiet_field(g <> rest, b, a, g, yes), Equal.sym(Maybe<&2, K.Change>, Laws.expected_change(g, b, a), None{}, L.bpick_t(Maybe<&2, K.Change>, None{}, Some{K.Change{g, K.lookup(b, g), K.lookup(a, g)}}, K.value_eq(K.lookup(b, g), K.lookup(a, g)), yes))),
    +no =>
      +d = L.bpick_f(List<&2, K.Change>, K.diff_go(rest, b, a), K.Change{g, K.lookup(b, g), K.lookup(a, g)} <> K.diff_go(rest, b, a), K.value_eq(K.lookup(b, g), K.lookup(a, g)), no)
      +look = L.pick_t(Maybe<&2, K.Change>, Some{K.Change{g, K.lookup(b, g), K.lookup(a, g)}}, Laws.change_at(K.diff_go(rest, b, a), g), Nat.is_eq(g, g), N.is_eq_refl(g))
      Equal.trans(Maybe<&2, K.Change>, Laws.change_at(K.diff_go(g <> rest, b, a), g), Some{K.Change{g, K.lookup(b, g), K.lookup(a, g)}}, Laws.expected_change(g, b, a), Equal.trans(Maybe<&2, K.Change>, Laws.change_at(K.diff_go(g <> rest, b, a), g), Laws.change_at(K.Change{g, K.lookup(b, g), K.lookup(a, g)} <> K.diff_go(rest, b, a), g), Some{K.Change{g, K.lookup(b, g), K.lookup(a, g)}}, Equal.cong(List<&2, K.Change>, Maybe<&2, K.Change>, x => Laws.change_at(x, g), K.diff_go(g <> rest, b, a), K.Change{g, K.lookup(b, g), K.lookup(a, g)} <> K.diff_go(rest, b, a), d), look), Equal.sym(Maybe<&2, K.Change>, Laws.expected_change(g, b, a), Some{K.Change{g, K.lookup(b, g), K.lookup(a, g)}}, L.bpick_f(Maybe<&2, K.Change>, None{}, Some{K.Change{g, K.lookup(b, g), K.lookup(a, g)}}, K.value_eq(K.lookup(b, g), K.lookup(a, g)), no))))

def diff_present(fields: List<&2, Nat>, +b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +f: Nat, +present: {K.mem(fields, f) == True{} : Bool}) -> {Laws.change_at(K.diff_go(fields, b, a), f) == Laws.expected_change(f, b, a) : Maybe<&2, K.Change>}:
  match fields:
    case Nil{}: L.absurd_ft({None{} == Laws.expected_change(f, b, a) : Maybe<&2, K.Change>}, present)
    case Con{+g, +rest}:
      L.bool_cases({Laws.change_at(K.diff_go(g <> rest, b, a), f) == Laws.expected_change(f, b, a) : Maybe<&2, K.Change>}, Nat.is_eq(f, g),
        +yes => L.subst(Nat, g, f, x => {Laws.change_at(K.diff_go(g <> rest, b, a), x) == Laws.expected_change(x, b, a) : Maybe<&2, K.Change>}, Equal.sym(Nat, f, g, N.eq_of_is_eq(f, g, yes)), diff_here(g, rest, b, a)),
        +no =>
          +p = L.or_tail(Nat.is_eq(g, f), K.mem(rest, f), Equal.trans(Bool, Nat.is_eq(g, f), Nat.is_eq(f, g), False{}, N.is_eq_sym(g, f), no), present)
          Equal.trans(Maybe<&2, K.Change>, Laws.change_at(K.diff_go(g <> rest, b, a), f), Laws.change_at(K.diff_go(rest, b, a), f), Laws.expected_change(f, b, a), change_pick(K.value_eq(K.lookup(b, g), K.lookup(a, g)), g, K.lookup(b, g), K.lookup(a, g), K.diff_go(rest, b, a), f, no), diff_present(rest, b, a, f, p)))

def records_each(+b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +f: Nat) -> {Laws.change_at(K.diff(b, a), f) == Laws.expected_change(f, b, a) : Maybe<&2, K.Change>}:
  L.bool_cases({Laws.change_at(K.diff(b, a), f) == Laws.expected_change(f, b, a) : Maybe<&2, K.Change>}, K.value_eq(K.lookup(b, f), K.lookup(a, f)),
    +yes => Equal.trans(Maybe<&2, K.Change>, Laws.change_at(K.diff(b, a), f), None{}, Laws.expected_change(f, b, a), quiet_field(K.step_fields(b, a), b, a, f, yes), Equal.sym(Maybe<&2, K.Change>, Laws.expected_change(f, b, a), None{}, L.bpick_t(Maybe<&2, K.Change>, None{}, Some{K.Change{f, K.lookup(b, f), K.lookup(a, f)}}, K.value_eq(K.lookup(b, f), K.lookup(a, f)), yes))),
    +no => diff_present(K.step_fields(b, a), b, a, f, F.changed_present(b, a, f, no)))

def recorded_nonempty(cs: List<&2, K.Change>, +f: Nat, +bv: K.Value, +av: K.Value, +h: {Laws.change_at(cs, f) == Some{K.Change{f, bv, av}} : Maybe<&2, K.Change>}) -> {List.is_empty(&2, K.Change, cs) == False{} : Bool}:
  match cs:
    case Nil{}: L.none_not_some(K.Change, {True{} == False{} : Bool}, K.Change{f, bv, av}, h)
    case Con{c, rest}: {==}

def changing_nonempty(+b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +g: Nat, +changed: {K.value_eq(K.lookup(b, g), K.lookup(a, g)) == False{} : Bool}) -> {List.is_empty(&2, K.Change, K.diff(b, a)) == False{} : Bool}:
  recorded_nonempty(K.diff(b, a), g, K.lookup(b, g), K.lookup(a, g), Equal.trans(Maybe<&2, K.Change>, Laws.change_at(K.diff(b, a), g), Laws.expected_change(g, b, a), Some{K.Change{g, K.lookup(b, g), K.lookup(a, g)}}, records_each(b, a, g), L.bpick_f(Maybe<&2, K.Change>, None{}, Some{K.Change{g, K.lookup(b, g), K.lookup(a, g)}}, K.value_eq(K.lookup(b, g), K.lookup(a, g)), changed)))

def local_actor(cs: List<&2, K.Change>, +cap: Nat, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +i: Nat, +o: K.Origin, +t: Nat, +nonempty: {List.is_empty(&2, K.Change, cs) == False{} : Bool}) -> {K.observe_actor(Nil{}, cs, cap, K.Stack{done, undone}, i, o, t) == K.Stack{List.take(&2, K.Entry, K.Entry{i, o, t, K.LocalStep{}, cs} <> done, cap), Nil{}} : K.Stack}:
  match cs:
    case Nil{}: L.absurd({K.observe_actor(Nil{}, Nil{}, cap, K.Stack{done, undone}, i, o, t) == K.Stack{List.take(&2, K.Entry, K.Entry{i, o, t, K.LocalStep{}, Nil{}} <> done, cap), Nil{}} : K.Stack}, nonempty)
    case Con{c, rest}: {==}
