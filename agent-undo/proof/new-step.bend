import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./diff.bend as Diff
import ./world-clock.bend as Clock

def expected_quiet(c: Bool, +f: Nat, +b: K.Value, +a: K.Value, +h: {Bool.pick(Maybe<&2, K.Change>, c, None{}, Some{K.Change{f, b, a}}) == None{} : Maybe<&2, K.Change>}) -> {c == True{} : Bool}:
  match c:
    case True{}: {==}
    case False{}: L.none_not_some(K.Change, {False{} == True{} : Bool}, K.Change{f, b, a}, Equal.sym(Maybe<&2, K.Change>, Some{K.Change{f, b, a}}, None{}, h))

def quiet_field(+b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +f: Nat, +h: {K.diff(b, a) == Nil{} : List<&2, K.Change>}) -> {K.value_eq(K.lookup(b, f), K.lookup(a, f)) == True{} : Bool}:
  +he = Diff.records_each(b, a, f)
  +hn = L.subst(List<&2, K.Change>, K.diff(b, a), Nil{}, xs => {Laws.change_at(xs, f) == Laws.expected_change(f, b, a) : Maybe<&2, K.Change>}, h, he)
  expected_quiet(K.value_eq(K.lookup(b, f), K.lookup(a, f)), f, K.lookup(b, f), K.lookup(a, f), Equal.sym(Maybe<&2, K.Change>, None{}, Laws.expected_change(f, b, a), hn))

def holds(slots: List<&2, K.Slot>, +b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +h: {K.diff(b, a) == Nil{} : List<&2, K.Change>}) -> {Laws.holds_in(slots, b, a) == True{} : Bool}:
  match slots:
    case Nil{}: {==}
    case Con{K.Slot{+f, v}, +rest}: L.and_i(K.value_eq(K.lookup(b, f), K.lookup(a, f)), Laws.holds_in(rest, b, a), quiet_field(b, a, f, h), holds(rest, b, a, h))

def nil_same(+b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +h: {K.diff(b, a) == Nil{} : List<&2, K.Change>}) -> {Laws.same_values(b, a) == True{} : Bool}:
  L.and_i(Laws.holds_in(b, b, a), Laws.holds_in(a, b, a), holds(b, b, a, h), holds(a, b, a, h))

def head_fresh(done: List<&2, K.Entry>, +c: Nat, +h: {Clock.entries(done, c) == True{} : Bool}) -> {K.maybe_nat_eq(Some{c}, K.index_of(done)) == False{} : Bool}:
  match done:
    case Nil{}: {==}
    case Con{K.Entry{+i, o, t, k, cs}, +rest}: Equal.trans(Bool, Nat.is_eq(c, i), Nat.is_eq(i, c), False{}, N.is_eq_sym(c, i), Clock.lt_ne(i, c, L.and_l(Nat.is_lt(i, c), Clock.entries(rest, c), h)))

def push_redo(order: K.Order, +cap: Nat, +key: Nat, +c: Nat) -> {K.next_screen(K.record_push(Some{c}, cap, order, key), True{}) == None{} : Maybe<&2, Nat>}:
  match order:
    case K.Order{d, u}: {==}

def pushed(+room: Nat, +order: K.Order, +key: Nat, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +c: Nat, +o: K.Origin, +t: Nat, +k: K.EntryKind, +cs: List<&2, K.Change>, +h: {Clock.entries(done, c) == True{} : Bool}) -> {K.next_screen(K.record_step(1n+room, order, key, K.summarize(K.Stack{done, undone}), K.summarize(K.Stack{K.Entry{c, o, t, k, cs} <> List.take(&2, K.Entry, done, room), Nil{}})), True{}) == None{} : Maybe<&2, Nat>}:
  %Equal.sym(Bool, K.maybe_nat_eq(Some{c}, K.index_of(done)), False{}, head_fresh(done, c, h)) : {K.next_screen(Bool.pick(Unit -> K.Order, False{} && (Nat.is_gt(List.length(&2, K.Entry, done), 0n) || Nat.is_gt(List.length(&2, K.Entry, undone), 0n)), u => K.reset_order(order, key), u => Bool.pick(Unit -> K.Order, True{} && Bool.not(_) && True{}, v => K.record_push(Some{c}, 1n+room, order, key), v => order)(Unit{}))(Unit{}), True{}) == None{} : Maybe<&2, Nat>}
  push_redo(order, 1n+room, key, c)

def actor(fx: List<&2, Nat>, cs: List<&2, K.Change>, +room: Nat, +order: K.Order, +key: Nat, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +c: Nat, +o: K.Origin, +t: Nat, +ui: List<&2, K.Slot>, +after: List<&2, K.Slot>, +hd: {Clock.entries(done, c) == True{} : Bool}, +hc: {K.diff(ui, after) == cs : List<&2, K.Change>}, +record: {Bool.not(List.is_empty(&2, Nat, fx)) || Bool.not(Laws.same_values(ui, after)) == True{} : Bool}) -> {K.next_screen(K.record_step(1n+room, order, key, K.summarize(K.Stack{done, undone}), K.summarize(K.observe_actor(fx, cs, 1n+room, K.Stack{done, undone}, c, o, t))), True{}) == None{} : Maybe<&2, Nat>}:
  match fx cs:
    case Con{x, xs} cs2: pushed(room, order, key, done, undone, c, o, t, K.BarrierStep{}, Nil{}, hd)
    case Nil{} Nil{}: L.clash({K.next_screen(K.record_step(1n+room, order, key, K.summarize(K.Stack{done, undone}), K.summarize(K.Stack{done, undone})), True{}) == None{} : Maybe<&2, Nat>}, Laws.same_values(ui, after), nil_same(ui, after, hc), L.not_true(Laws.same_values(ui, after), record))
    case Nil{} Con{+x, +rest}: pushed(room, order, key, done, undone, c, o, t, K.LocalStep{}, x <> rest, hd)

def observed(o: K.Origin, +room: Nat, +order: K.Order, +key: Nat, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +c: Nat, +t: Nat, +ui: List<&2, K.Slot>, +edits: List<&2, K.Slot>, +fx: List<&2, Nat>, +hd: {Clock.entries(done, c) == True{} : Bool}, +step: {Laws.records(ui, o, edits, fx) == True{} : Bool}) -> {K.next_screen(K.record_step(1n+room, order, key, K.summarize(K.Stack{done, undone}), K.summarize(K.observe_step(1n+room, K.Stack{done, undone}, K.Step{c, o, t, ui, K.apply(edits, ui), fx}))), True{}) == None{} : Maybe<&2, Nat>}:
  match o:
    case K.System{}: L.absurd_ft({K.next_screen(K.record_step(1n+room, order, key, K.summarize(K.Stack{done, undone}), K.summarize(K.Stack{done, undone})), True{}) == None{} : Maybe<&2, Nat>}, step)
    case K.Person{}: actor(fx, K.diff(ui, K.apply(edits, ui)), room, order, key, done, undone, c, K.Person{}, t, ui, K.apply(edits, ui), hd, {==}, step)
    case K.Agent{}: actor(fx, K.diff(ui, K.apply(edits, ui)), room, order, key, done, undone, c, K.Agent{}, t, ui, K.apply(edits, ui), hd, {==}, step)

def world(w: K.World, +room: Nat, +key: Nat, +ui: List<&2, K.Slot>, st: K.Stack, +o: K.Origin, +t: Nat, +edits: List<&2, K.Slot>, +fx: List<&2, Nat>, +hs: {Clock.stack(st, Clock.clock(w)) == True{} : Bool}, +record: {Laws.records(ui, o, edits, fx) == True{} : Bool}) -> {K.next_screen(K.order_of(K.world_act(Some{K.Screen{key, ui, st}}, 1n+room, w, o, t, edits, fx)), True{}) == None{} : Maybe<&2, Nat>}:
  match w st:
    case K.World{ss, +order, +c} K.Stack{+d, +u}: observed(o, room, order, key, d, u, c, t, ui, edits, fx, L.and_l(Clock.entries(d, c), Clock.entries(u, c), hs), record)

def after(+w: K.World, +room: Nat, +k: Nat, +key: Nat, +ui: List<&2, K.Slot>, +st: K.Stack, +o: K.Origin, +t: Nat, +edits: List<&2, K.Slot>, +fx: List<&2, Nat>, +hw: {Clock.good(w) == True{} : Bool}, +found: {K.screen_get(K.screens_of(w), k) == Some{K.Screen{key, ui, st}} : Maybe<&2, K.Screen>}, +record: {Laws.records(ui, o, edits, fx) == True{} : Bool}) -> {K.next_screen(K.order_of(K.step_world(K.WAct{k, o, t, edits, fx}, 1n+room, w)), True{}) == None{} : Maybe<&2, Nat>}:
  +hs = L.subst(Maybe<&2, K.Screen>, K.screen_get(K.screens_of(w), k), Some{K.Screen{key, ui, st}}, s => {Clock.found(s, Clock.clock(w)) == True{} : Bool}, found, Clock.get_world(w, k, hw))
  %Equal.sym(Maybe<&2, K.Screen>, K.screen_get(K.screens_of(w), k), Some{K.Screen{key, ui, st}}, found) : {K.next_screen(K.order_of(K.world_act(_, 1n+room, w, o, t, edits, fx)), True{}) == None{} : Maybe<&2, Nat>}
  world(w, room, key, ui, st, o, t, edits, fx, hs, record)
