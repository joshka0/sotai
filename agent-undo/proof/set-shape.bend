import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./unique.bend as U
import ./member-avoid.bend as M
import ./equality.bend as E

# All branches are checked, including the branch selected by an unknown Bool.
def choose(-A: Data, -P: A -> Type, c: Bool, +a: A, +b: A, ha: P(a), hb: P(b)) -> P(Bool.pick(A, c, a, b)):
  match c:
    case True{}: ha
    case False{}: hb

def thunk(-A: Data, -P: A -> Type, c: Bool, +a: A, +b: A, ha: P(a), hb: P(b)) -> P(Bool.pick(Unit -> A, c, u => a, u => b)(Unit{})):
  match c:
    case True{}: ha
    case False{}: hb

def value(+sets: List<&2, Nat>, +f: Nat, +v: K.Value) -> Bool:
  Bool.pick(Bool, K.mem(sets, f), Laws.set_value_ok(v), True{})

def lookup(ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +f: Nat, +h: {Laws.slots_ok(ui, sets) == True{} : Bool}) -> {value(sets, f, K.lookup(ui, f)) == True{} : Bool}:
  match ui:
    case Nil{}:
      choose(Bool, x => {x == True{} : Bool}, K.mem(sets, f), True{}, True{}, {==}, {==})
    case Con{K.Slot{+g, +v}, +rest}:
      L.bool_cases({value(sets, f, K.lookup(K.Slot{g, v} <> rest, f)) == True{} : Bool}, Nat.is_eq(f, g),
        +yes =>
          %Equal.sym(K.Value, K.lookup(K.Slot{g, v} <> rest, f), v, L.pick_t(K.Value, v, K.lookup(rest, f), Nat.is_eq(f, g), yes)) : {value(sets, f, _) == True{} : Bool}
          L.subst(Nat, g, f, x => {value(sets, x, v) == True{} : Bool}, Equal.sym(Nat, f, g, N.eq_of_is_eq(f, g, yes)), L.and_l(value(sets, g, v), Laws.slots_ok(rest, sets), h)),
        +no =>
          %Equal.sym(K.Value, K.lookup(K.Slot{g, v} <> rest, f), K.lookup(rest, f), L.pick_f(K.Value, v, K.lookup(rest, f), Nat.is_eq(f, g), no)) : {value(sets, f, _) == True{} : Bool}
          lookup(rest, sets, f, L.and_r(value(sets, g, v), Laws.slots_ok(rest, sets), h)))

def members(v: K.Value, +sets: List<&2, Nat>, +f: Nat, +set: {K.mem(sets, f) == True{} : Bool}, +h: {value(sets, f, v) == True{} : Bool}) -> {Laws.distinct(K.members(v)) == True{} : Bool}:
  match v:
    case K.Tok{n}: {==}
    case K.Arr{+xs}:
      Equal.trans(Bool, Laws.distinct(xs), value(sets, f, K.Arr{xs}), True{}, Equal.sym(Bool, value(sets, f, K.Arr{xs}), Laws.distinct(xs), L.bpick_t(Bool, Laws.distinct(xs), True{}, K.mem(sets, f), set)), h)

def set_slot(ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +f: Nat, +v: K.Value, +h: {Laws.slots_ok(ui, sets) == True{} : Bool}, +hv: {value(sets, f, v) == True{} : Bool}) -> {Laws.slots_ok(K.set_slot(ui, f, v), sets) == True{} : Bool}:
  match ui:
    case Nil{}: {==}
    case Con{K.Slot{+g, +w}, +rest}:
      L.bool_cases({Laws.slots_ok(K.set_slot(K.Slot{g, w} <> rest, f, v), sets) == True{} : Bool}, Nat.is_eq(f, g),
        +yes =>
          %Equal.sym(List<&2, K.Slot>, K.set_slot(K.Slot{g, w} <> rest, f, v), K.Slot{g, v} <> rest, L.pick_t(List<&2, K.Slot>, K.Slot{g, v} <> rest, K.Slot{g, w} <> K.set_slot(rest, f, v), Nat.is_eq(f, g), yes)) : {Laws.slots_ok(_, sets) == True{} : Bool}
          L.and_i(value(sets, g, v), Laws.slots_ok(rest, sets), L.subst(Nat, f, g, x => {value(sets, x, v) == True{} : Bool}, N.eq_of_is_eq(f, g, yes), hv), L.and_r(value(sets, g, w), Laws.slots_ok(rest, sets), h)),
        +no =>
          %Equal.sym(List<&2, K.Slot>, K.set_slot(K.Slot{g, w} <> rest, f, v), K.Slot{g, w} <> K.set_slot(rest, f, v), L.pick_f(List<&2, K.Slot>, K.Slot{g, v} <> rest, K.Slot{g, w} <> K.set_slot(rest, f, v), Nat.is_eq(f, g), no)) : {Laws.slots_ok(_, sets) == True{} : Bool}
          L.and_i(value(sets, g, w), Laws.slots_ok(K.set_slot(rest, f, v), sets), L.and_l(value(sets, g, w), Laws.slots_ok(rest, sets), h), set_slot(rest, sets, f, v, L.and_r(value(sets, g, w), Laws.slots_ok(rest, sets), h), hv)))

def apply(p: List<&2, K.Slot>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +hp: {Laws.slots_ok(p, sets) == True{} : Bool}, +hu: {Laws.slots_ok(ui, sets) == True{} : Bool}) -> {Laws.slots_ok(K.apply(p, ui), sets) == True{} : Bool}:
  match p:
    case Nil{}: hu
    case Con{K.Slot{+f, +v}, +rest}: apply(rest, K.set_slot(ui, f, v), sets, L.and_r(value(sets, f, v), Laws.slots_ok(rest, sets), hp), set_slot(ui, sets, f, v, hu, L.and_l(value(sets, f, v), Laws.slots_ok(rest, sets), hp)))

def remove_mem(xs: List<&2, Nat>, +x: Nat, +m: Nat, +h: {K.mem(xs, m) == False{} : Bool}) -> {K.mem(K.remove_first(xs, x), m) == False{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+y, +rest}:
      thunk(List<&2, Nat>, z => {K.mem(z, m) == False{} : Bool}, Nat.is_eq(y, x), rest, y <> K.remove_first(rest, x), L.or_f_r(Nat.is_eq(y, m), K.mem(rest, m), h), Equal.trans(Bool, Nat.is_eq(y, m) || K.mem(K.remove_first(rest, x), m), False{} || K.mem(K.remove_first(rest, x), m), False{}, Equal.cong(Bool, Bool, z => z || K.mem(K.remove_first(rest, x), m), Nat.is_eq(y, m), False{}, L.or_f_l(Nat.is_eq(y, m), K.mem(rest, m), h)), remove_mem(rest, x, m, L.or_f_r(Nat.is_eq(y, m), K.mem(rest, m), h))))

def remove(xs: List<&2, Nat>, +x: Nat, +h: {Laws.distinct(xs) == True{} : Bool}) -> {Laws.distinct(K.remove_first(xs, x)) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+y, +rest}:
      +ht = L.and_r(Bool.not(K.mem(rest, y)), Laws.distinct(rest), h)
      thunk(List<&2, Nat>, z => {Laws.distinct(z) == True{} : Bool}, Nat.is_eq(y, x), rest, y <> K.remove_first(rest, x), ht, L.and_i(Bool.not(K.mem(K.remove_first(rest, x), y)), Laws.distinct(K.remove_first(rest, x)), L.not_false(K.mem(K.remove_first(rest, x), y), remove_mem(rest, x, y, L.not_true(K.mem(rest, y), L.and_l(Bool.not(K.mem(rest, y)), Laws.distinct(rest), h)))), remove(rest, x, ht)))

def set_apply(acc: K.SetAcc, v: K.MVerdict, +m: Nat, +h: {Laws.distinct(M.result(acc)) == True{} : Bool}) -> {Laws.distinct(M.result(K.set_apply(acc, v, m))) == True{} : Bool}:
  match acc v:
    case K.SetAcc{r, c, s} K.MKeep{}: h
    case K.SetAcc{r, c, s} K.MSkip{}: h
    case K.SetAcc{+r, +c, +s} K.MPut{True{}}:
      L.bool_cases({Laws.distinct(M.result(K.set_apply(K.SetAcc{r, c, s}, K.MPut{True{}}, m))) == True{} : Bool}, K.mem(r, m),
        +yes =>
          %Equal.sym(K.SetAcc, K.set_apply(K.SetAcc{r, c, s}, K.MPut{True{}}, m), K.SetAcc{r, c, s}, L.bpick_t(K.SetAcc, K.SetAcc{r, c, s}, K.SetAcc{List.append(&2, Nat, r, [m]), True{}, s}, K.mem(r, m), yes)) : {Laws.distinct(M.result(_)) == True{} : Bool}
          h,
        +no =>
          %Equal.sym(K.SetAcc, K.set_apply(K.SetAcc{r, c, s}, K.MPut{True{}}, m), K.SetAcc{List.append(&2, Nat, r, [m]), True{}, s}, L.bpick_f(K.SetAcc, K.SetAcc{r, c, s}, K.SetAcc{List.append(&2, Nat, r, [m]), True{}, s}, K.mem(r, m), no)) : {Laws.distinct(M.result(_)) == True{} : Bool}
          U.distinct_append_one(r, m, h, no))
    case K.SetAcc{+r, +c, +s} K.MPut{False{}}: choose(K.SetAcc, z => {Laws.distinct(M.result(z)) == True{} : Bool}, K.mem(r, m), K.SetAcc{K.remove_first(r, m), True{}, s}, K.SetAcc{r, c, s}, remove(r, m, h), h)

def set_go(xs: List<&2, Nat>, +o: K.Origin, +f: Nat, +done: List<&2, K.Entry>, +now: List<&2, Nat>, +acc: K.SetAcc, +h: {Laws.distinct(M.result(acc)) == True{} : Bool}) -> {Laws.distinct(M.result(K.set_go(xs, o, f, done, now, acc))) == True{} : Bool}:
  match xs:
    case Nil{}: h
    case Con{+m, +rest}: set_go(rest, o, f, done, now, K.set_apply(acc, K.member_rule(K.member_hits(done, f, m), o, K.mem(now, m)), m), set_apply(acc, K.member_rule(K.member_hits(done, f, m), o, K.mem(now, m)), m, h))

def changes(cs: List<&2, K.Change>, +sets: List<&2, Nat>) -> Bool:
  match cs:
    case Nil{}: True{}
    case Con{K.Change{+f, b, a}, rest}: (value(sets, f, b) && value(sets, f, a)) && changes(rest, sets)

def entries(es: List<&2, K.Entry>, +sets: List<&2, Nat>) -> Bool:
  match es:
    case Nil{}: True{}
    case Con{K.Entry{i, o, t, k, cs}, rest}: changes(cs, sets) && entries(rest, sets)

def stack(st: K.Stack, +sets: List<&2, Nat>) -> Bool:
  match st:
    case K.Stack{d, u}: entries(d, sets) && entries(u, sets)

def diff(fs: List<&2, Nat>, +b: List<&2, K.Slot>, +a: List<&2, K.Slot>, +sets: List<&2, Nat>, +hb: {Laws.slots_ok(b, sets) == True{} : Bool}, +ha: {Laws.slots_ok(a, sets) == True{} : Bool}) -> {changes(K.diff_go(fs, b, a), sets) == True{} : Bool}:
  match fs:
    case Nil{}: {==}
    case Con{+f, +rest}:
      +tail = K.diff_go(rest, b, a)
      +ht = diff(rest, b, a, sets, hb, ha)
      choose(List<&2, K.Change>, z => {changes(z, sets) == True{} : Bool}, K.value_eq(K.lookup(b, f), K.lookup(a, f)), tail, K.Change{f, K.lookup(b, f), K.lookup(a, f)} <> tail, ht, L.and_i(value(sets, f, K.lookup(b, f)) && value(sets, f, K.lookup(a, f)), changes(tail, sets), L.and_i(value(sets, f, K.lookup(b, f)), value(sets, f, K.lookup(a, f)), lookup(b, sets, f, hb), lookup(a, sets, f, ha)), ht))

def taken(es: List<&2, K.Entry>, cap: Nat, +sets: List<&2, Nat>, +h: {entries(es, sets) == True{} : Bool}) -> {entries(List.take(&2, K.Entry, es, cap), sets) == True{} : Bool}:
  match es cap:
    case Nil{} 0n: {==}
    case Nil{} 1n+p: {==}
    case Con{e, rest} 0n: {==}
    case Con{K.Entry{+i, +o, +t, +k, +cs}, +rest} 1n+p: L.and_i(changes(cs, sets), entries(List.take(&2, K.Entry, rest, p), sets), L.and_l(changes(cs, sets), entries(rest, sets), h), taken(rest, p, sets, L.and_r(changes(cs, sets), entries(rest, sets), h)))

def filtered(es: List<&2, K.Entry>, +o: K.Origin, +sets: List<&2, Nat>, +h: {entries(es, sets) == True{} : Bool}) -> {entries(K.without_origin(es, o), sets) == True{} : Bool}:
  match es:
    case Nil{}: {==}
    case Con{K.Entry{+i, +eo, +t, +k, +cs}, +rest}:
      +tail = K.without_origin(rest, o)
      +ht = filtered(rest, o, sets, L.and_r(changes(cs, sets), entries(rest, sets), h))
      choose(List<&2, K.Entry>, z => {entries(z, sets) == True{} : Bool}, K.origin_eq(eo, o), tail, K.Entry{i, eo, t, k, cs} <> tail, ht, L.and_i(changes(cs, sets), entries(tail, sets), L.and_l(changes(cs, sets), entries(rest, sets), h), ht))

def pushed(+cap: Nat, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +i: Nat, +o: K.Origin, +t: Nat, +k: K.EntryKind, +cs: List<&2, K.Change>, +sets: List<&2, Nat>, +hc: {changes(cs, sets) == True{} : Bool}, +hd: {entries(done, sets) == True{} : Bool}) -> {stack(K.push(cap, K.Stack{done, undone}, K.Entry{i, o, t, k, cs}), sets) == True{} : Bool}:
  L.and_i(entries(List.take(&2, K.Entry, K.Entry{i, o, t, k, cs} <> done, cap), sets), True{}, taken(K.Entry{i, o, t, k, cs} <> done, cap, sets, L.and_i(changes(cs, sets), entries(done, sets), hc, hd)), {==})

def actor(fx: List<&2, Nat>, cs: List<&2, K.Change>, +cap: Nat, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +i: Nat, +o: K.Origin, +t: Nat, +sets: List<&2, Nat>, +hc: {changes(cs, sets) == True{} : Bool}, +hs: {stack(K.Stack{done, undone}, sets) == True{} : Bool}) -> {stack(K.observe_actor(fx, cs, cap, K.Stack{done, undone}, i, o, t), sets) == True{} : Bool}:
  match fx cs:
    case Con{x, xs} cs2: pushed(cap, done, undone, i, o, t, K.BarrierStep{}, Nil{}, sets, {==}, L.and_l(entries(done, sets), entries(undone, sets), hs))
    case Nil{} Nil{}: hs
    case Nil{} Con{+c, +rest}: pushed(cap, done, undone, i, o, t, K.LocalStep{}, c <> rest, sets, hc, L.and_l(entries(done, sets), entries(undone, sets), hs))

def observed(o: K.Origin, +cap: Nat, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +i: Nat, +t: Nat, +ui: List<&2, K.Slot>, +after: List<&2, K.Slot>, +fx: List<&2, Nat>, +sets: List<&2, Nat>, +hu: {Laws.slots_ok(ui, sets) == True{} : Bool}, +ha: {Laws.slots_ok(after, sets) == True{} : Bool}, +hs: {stack(K.Stack{done, undone}, sets) == True{} : Bool}) -> {stack(K.observe_step(cap, K.Stack{done, undone}, K.Step{i, o, t, ui, after, fx}), sets) == True{} : Bool}:
  match o:
    case K.System{}: hs
    case K.Person{}: actor(fx, K.diff(ui, after), cap, done, undone, i, K.Person{}, t, sets, diff(K.step_fields(ui, after), ui, after, sets, hu, ha), hs)
    case K.Agent{}: actor(fx, K.diff(ui, after), cap, done, undone, i, K.Agent{}, t, sets, diff(K.step_fields(ui, after), ui, after, sets, hu, ha), hs)

def patch(cs: List<&2, K.Change>, +back: Bool, +sets: List<&2, Nat>, +h: {changes(cs, sets) == True{} : Bool}) -> {Laws.slots_ok(K.patch_of(cs, back), sets) == True{} : Bool}:
  match cs:
    case Nil{}: {==}
    case Con{K.Change{+f, +b, +a}, +rest}:
      +hv = L.and_l(value(sets, f, b) && value(sets, f, a), changes(rest, sets), h)
      L.and_i(value(sets, f, Bool.pick(K.Value, back, b, a)), Laws.slots_ok(K.patch_of(rest, back), sets), choose(K.Value, z => {value(sets, f, z) == True{} : Bool}, back, b, a, L.and_l(value(sets, f, b), value(sets, f, a), hv), L.and_r(value(sets, f, b), value(sets, f, a), hv)), patch(rest, back, sets, L.and_r(value(sets, f, b) && value(sets, f, a), changes(rest, sets), h)))

def good(s: K.Session, +sets: List<&2, Nat>) -> Bool:
  match s:
    case K.Session{ui, st, c}: Laws.slots_ok(ui, sets) && stack(st, sets)

def undo_local(bad: List<&2, Nat>, +i: Nat, +o: K.Origin, +t: Nat, +k: K.EntryKind, +cs: List<&2, K.Change>, +rest: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +clock: Nat, +sets: List<&2, Nat>, +hu: {Laws.slots_ok(ui, sets) == True{} : Bool}, +hc: {changes(cs, sets) == True{} : Bool}, +hr: {entries(rest, sets) == True{} : Bool}, +hd: {entries(undone, sets) == True{} : Bool}) -> {good(K.pressed_session(K.undo_local(bad, K.Entry{i, o, t, k, cs}, rest, undone, K.patch_of(cs, True{})), ui, clock), sets) == True{} : Bool}:
  match bad:
    case Nil{}: L.and_i(Laws.slots_ok(K.apply(K.patch_of(cs, True{}), ui), sets), entries(rest, sets) && entries(K.Entry{i, o, t, k, cs} <> undone, sets), apply(K.patch_of(cs, True{}), ui, sets, patch(cs, True{}, sets, hc), hu), L.and_i(entries(rest, sets), entries(K.Entry{i, o, t, k, cs} <> undone, sets), hr, L.and_i(changes(cs, sets), entries(undone, sets), hc, hd)))
    case Con{f, fs}: L.and_i(Laws.slots_ok(ui, sets), entries(rest, sets) && entries(undone, sets), hu, L.and_i(entries(rest, sets), entries(undone, sets), hr, hd))

def undo(done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +clock: Nat, +sets: List<&2, Nat>, +hu: {Laws.slots_ok(ui, sets) == True{} : Bool}, +hs: {stack(K.Stack{done, undone}, sets) == True{} : Bool}) -> {good(K.pressed_session(K.undo(K.Stack{done, undone}, ui), ui, clock), sets) == True{} : Bool}:
  match done:
    case Nil{}: L.and_i(Laws.slots_ok(ui, sets), stack(K.Stack{Nil{}, undone}, sets), hu, hs)
    case Con{K.Entry{+i, +o, +t, k, +cs}, +rest}:
      match k:
        case K.BarrierStep{}:
          +hd = L.and_l(entries(K.Entry{i, o, t, K.BarrierStep{}, cs} <> rest, sets), entries(undone, sets), hs)
          +hc = L.and_l(changes(cs, sets), entries(rest, sets), hd)
          +hr = L.and_r(changes(cs, sets), entries(rest, sets), hd)
          +hu2 = L.and_r(entries(K.Entry{i, o, t, K.BarrierStep{}, cs} <> rest, sets), entries(undone, sets), hs)
          L.and_i(Laws.slots_ok(ui, sets), entries(rest, sets) && entries(undone, sets), hu, L.and_i(entries(rest, sets), entries(undone, sets), hr, hu2))
        case K.LocalStep{}:
          +hd = L.and_l(entries(K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, sets), entries(undone, sets), hs)
          +hc = L.and_l(changes(cs, sets), entries(rest, sets), hd)
          +hr = L.and_r(changes(cs, sets), entries(rest, sets), hd)
          +hu2 = L.and_r(entries(K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, sets), entries(undone, sets), hs)
          undo_local(K.mismatches(cs, ui, True{}), i, o, t, K.LocalStep{}, cs, rest, undone, ui, clock, sets, hu, hc, hr, hu2)

def redo_local(bad: List<&2, Nat>, +cap: Nat, +i: Nat, +o: K.Origin, +t: Nat, +k: K.EntryKind, +cs: List<&2, K.Change>, +done: List<&2, K.Entry>, +rest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +clock: Nat, +sets: List<&2, Nat>, +hu: {Laws.slots_ok(ui, sets) == True{} : Bool}, +hc: {changes(cs, sets) == True{} : Bool}, +hd: {entries(done, sets) == True{} : Bool}, +hr: {entries(rest, sets) == True{} : Bool}) -> {good(K.pressed_session(K.redo_local(bad, cap, K.Entry{i, o, t, k, cs}, done, rest, K.patch_of(cs, False{})), ui, clock), sets) == True{} : Bool}:
  match bad:
    case Nil{}: L.and_i(Laws.slots_ok(K.apply(K.patch_of(cs, False{}), ui), sets), entries(List.take(&2, K.Entry, K.Entry{i, o, t, k, cs} <> done, cap), sets) && entries(rest, sets), apply(K.patch_of(cs, False{}), ui, sets, patch(cs, False{}, sets, hc), hu), L.and_i(entries(List.take(&2, K.Entry, K.Entry{i, o, t, k, cs} <> done, cap), sets), entries(rest, sets), taken(K.Entry{i, o, t, k, cs} <> done, cap, sets, L.and_i(changes(cs, sets), entries(done, sets), hc, hd)), hr))
    case Con{f, fs}: L.and_i(Laws.slots_ok(ui, sets), entries(done, sets) && entries(rest, sets), hu, L.and_i(entries(done, sets), entries(rest, sets), hd, hr))

def redo(undone: List<&2, K.Entry>, +cap: Nat, +done: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +clock: Nat, +sets: List<&2, Nat>, +hu: {Laws.slots_ok(ui, sets) == True{} : Bool}, +hs: {stack(K.Stack{done, undone}, sets) == True{} : Bool}) -> {good(K.pressed_session(K.redo(cap, K.Stack{done, undone}, ui), ui, clock), sets) == True{} : Bool}:
  match undone:
    case Nil{}: L.and_i(Laws.slots_ok(ui, sets), stack(K.Stack{done, Nil{}}, sets), hu, hs)
    case Con{K.Entry{+i, +o, +t, k, +cs}, +rest}:
      match k:
        case K.BarrierStep{}:
          +hd = L.and_l(entries(done, sets), entries(K.Entry{i, o, t, K.BarrierStep{}, cs} <> rest, sets), hs)
          +hu2 = L.and_r(entries(done, sets), entries(K.Entry{i, o, t, K.BarrierStep{}, cs} <> rest, sets), hs)
          +hc = L.and_l(changes(cs, sets), entries(rest, sets), hu2)
          +hr = L.and_r(changes(cs, sets), entries(rest, sets), hu2)
          L.and_i(Laws.slots_ok(ui, sets), entries(done, sets) && entries(rest, sets), hu, L.and_i(entries(done, sets), entries(rest, sets), hd, hr))
        case K.LocalStep{}:
          +hd = L.and_l(entries(done, sets), entries(K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, sets), hs)
          +hu2 = L.and_r(entries(done, sets), entries(K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, sets), hs)
          +hc = L.and_l(changes(cs, sets), entries(rest, sets), hu2)
          +hr = L.and_r(changes(cs, sets), entries(rest, sets), hu2)
          redo_local(K.mismatches(cs, ui, False{}), cap, i, o, t, K.LocalStep{}, cs, done, rest, ui, clock, sets, hu, hc, hd, hr)

def found(c: Maybe<&2, K.Change>, +sets: List<&2, Nat>, +f: Nat) -> Bool:
  match c:
    case None{}: True{}
    case Some{K.Change{g, b, a}}: value(sets, f, b) && value(sets, f, a)

def change(cs: List<&2, K.Change>, +sets: List<&2, Nat>, +f: Nat, +h: {changes(cs, sets) == True{} : Bool}) -> {found(K.change_of(cs, f), sets, f) == True{} : Bool}:
  match cs:
    case Nil{}: {==}
    case Con{K.Change{+g, +b, +a}, +rest}:
      L.bool_cases({found(K.change_of(K.Change{g, b, a} <> rest, f), sets, f) == True{} : Bool}, Nat.is_eq(f, g),
        +yes =>
          %Equal.sym(Maybe<&2, K.Change>, K.change_of(K.Change{g, b, a} <> rest, f), Some{K.Change{g, b, a}}, L.pick_t(Maybe<&2, K.Change>, Some{K.Change{g, b, a}}, K.change_of(rest, f), Nat.is_eq(f, g), yes)) : {found(_, sets, f) == True{} : Bool}
          L.subst(Nat, g, f, x => {value(sets, x, b) && value(sets, x, a) == True{} : Bool}, Equal.sym(Nat, f, g, N.eq_of_is_eq(f, g, yes)), L.and_l(value(sets, g, b) && value(sets, g, a), changes(rest, sets), h)),
        +no =>
          %Equal.sym(Maybe<&2, K.Change>, K.change_of(K.Change{g, b, a} <> rest, f), K.change_of(rest, f), L.pick_f(Maybe<&2, K.Change>, Some{K.Change{g, b, a}}, K.change_of(rest, f), Nat.is_eq(f, g), no)) : {found(_, sets, f) == True{} : Bool}
          change(rest, sets, f, L.and_r(value(sets, g, b) && value(sets, g, a), changes(rest, sets), h)))

def hits(hs: List<&2, K.Hit>, +sets: List<&2, Nat>, +f: Nat) -> Bool:
  match hs:
    case Nil{}: True{}
    case Con{K.Hit{o, b, a}, rest}: (value(sets, f, b) && value(sets, f, a)) && hits(rest, sets, f)

def hit_onto(c: Maybe<&2, K.Change>, +o: K.Origin, +hs: List<&2, K.Hit>, +sets: List<&2, Nat>, +f: Nat, +hc: {found(c, sets, f) == True{} : Bool}, +hh: {hits(hs, sets, f) == True{} : Bool}) -> {hits(K.hit_onto(c, o, hs), sets, f) == True{} : Bool}:
  match c:
    case None{}: hh
    case Some{K.Change{g, +b, +a}}: L.and_i(value(sets, f, b) && value(sets, f, a), hits(hs, sets, f), hc, hh)

def field_hits(es: List<&2, K.Entry>, +sets: List<&2, Nat>, +f: Nat, +h: {entries(es, sets) == True{} : Bool}) -> {hits(K.field_hits(es, f), sets, f) == True{} : Bool}:
  match es:
    case Nil{}: {==}
    case Con{K.Entry{i, +o, t, k, +cs}, +rest}: hit_onto(K.change_of(cs, f), o, K.field_hits(rest, f), sets, f, change(cs, sets, f, L.and_l(changes(cs, sets), entries(rest, sets), h)), field_hits(rest, sets, f, L.and_r(changes(cs, sets), entries(rest, sets), h)))

def run_start(hs: List<&2, K.Hit>, +o: K.Origin, +v: K.Value, +sets: List<&2, Nat>, +f: Nat, +hv: {value(sets, f, v) == True{} : Bool}, +hh: {hits(hs, sets, f) == True{} : Bool}) -> {value(sets, f, K.run_start(hs, o, v)) == True{} : Bool}:
  match hs:
    case Nil{}: hv
    case Con{K.Hit{+ho, +b, +a}, +rest}:
      +head = L.and_l(value(sets, f, b) && value(sets, f, a), hits(rest, sets, f), hh)
      thunk(K.Value, z => {value(sets, f, z) == True{} : Bool}, K.origin_eq(o, ho) && K.value_eq(a, v), K.run_start(rest, o, b), v, run_start(rest, o, b, sets, f, L.and_l(value(sets, f, b), value(sets, f, a), head), L.and_r(value(sets, f, b) && value(sets, f, a), hits(rest, sets, f), hh)), hv)

def verdict(v: K.Verdict, +sets: List<&2, Nat>, +f: Nat) -> Bool:
  match v:
    case K.Put{w}: value(sets, f, w)
    case _: True{}

def run_rule(hs: List<&2, K.Hit>, +o: K.Origin, +now: K.Value, +sets: List<&2, Nat>, +f: Nat, +hh: {hits(hs, sets, f) == True{} : Bool}) -> {verdict(K.run_rule(hs, o, now), sets, f) == True{} : Bool}:
  match hs:
    case Nil{}: {==}
    case Con{K.Hit{+ho, +b, +a}, +rest}:
      +head = L.and_l(value(sets, f, b) && value(sets, f, a), hits(rest, sets, f), hh)
      +hv = run_start(rest, o, b, sets, f, L.and_l(value(sets, f, b), value(sets, f, a), head), L.and_r(value(sets, f, b) && value(sets, f, a), hits(rest, sets, f), hh))
      +w = K.run_start(rest, o, b)
      thunk(K.Verdict, z => {verdict(z, sets, f) == True{} : Bool}, K.origin_eq(o, ho), Bool.pick(K.Verdict, K.value_eq(now, a), K.Put{w}, K.Skip{}), K.Keep{}, choose(K.Verdict, z => {verdict(z, sets, f) == True{} : Bool}, K.value_eq(now, a), K.Put{w}, K.Skip{}, hv, {==}), {==})

def append(xs: List<&2, K.Slot>, +ys: List<&2, K.Slot>, +sets: List<&2, Nat>, +hx: {Laws.slots_ok(xs, sets) == True{} : Bool}, +hy: {Laws.slots_ok(ys, sets) == True{} : Bool}) -> {Laws.slots_ok(List.append(&2, K.Slot, xs, ys), sets) == True{} : Bool}:
  match xs:
    case Nil{}: hy
    case Con{K.Slot{+f, +v}, +rest}: L.and_i(value(sets, f, v), Laws.slots_ok(List.append(&2, K.Slot, rest, ys), sets), L.and_l(value(sets, f, v), Laws.slots_ok(rest, sets), hx), append(rest, ys, sets, L.and_r(value(sets, f, v), Laws.slots_ok(rest, sets), hx), hy))

def field_acc(acc: K.FieldAcc, +sets: List<&2, Nat>) -> Bool:
  match acc:
    case K.FieldAcc{p, s}: Laws.slots_ok(p, sets)

def whole(acc: K.FieldAcc, v: K.Verdict, +f: Nat, +sets: List<&2, Nat>, +ha: {field_acc(acc, sets) == True{} : Bool}, +hv: {verdict(v, sets, f) == True{} : Bool}) -> {field_acc(K.whole_apply(acc, v, f), sets) == True{} : Bool}:
  match acc v:
    case K.FieldAcc{p, s} K.Keep{}: ha
    case K.FieldAcc{p, s} K.Skip{}: ha
    case K.FieldAcc{+p, s} K.Put{+v}: append(p, [K.Slot{f, v}], sets, ha, L.and_i(value(sets, f, v), True{}, hv, {==}))

def finish(r: K.SetAcc, acc: K.FieldAcc, +f: Nat, +sets: List<&2, Nat>, +ha: {field_acc(acc, sets) == True{} : Bool}, +hr: {value(sets, f, K.Arr{M.result(r)}) == True{} : Bool}) -> {field_acc(K.set_finish(r, f, acc), sets) == True{} : Bool}:
  match r acc:
    case K.SetAcc{+res, True{}, skip} K.FieldAcc{+p, s}: append(p, [K.Slot{f, K.Arr{res}}], sets, ha, L.and_i(value(sets, f, K.Arr{res}), True{}, hr, {==}))
    case K.SetAcc{res, False{}, skip} K.FieldAcc{p, s}: ha

def set_value(+xs: List<&2, Nat>, +o: K.Origin, +f: Nat, +done: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +hu: {Laws.slots_ok(ui, sets) == True{} : Bool}) -> {value(sets, f, K.Arr{M.result(K.set_go(xs, o, f, done, K.members(K.lookup(ui, f)), K.SetAcc{K.members(K.lookup(ui, f)), False{}, False{}}))}) == True{} : Bool}:
  +now = K.members(K.lookup(ui, f))
  +r = K.set_go(xs, o, f, done, now, K.SetAcc{now, False{}, False{}})
  L.bool_cases({value(sets, f, K.Arr{M.result(r)}) == True{} : Bool}, K.mem(sets, f),
    +yes => Equal.trans(Bool, value(sets, f, K.Arr{M.result(r)}), Laws.distinct(M.result(r)), True{}, L.bpick_t(Bool, Laws.distinct(M.result(r)), True{}, K.mem(sets, f), yes), set_go(xs, o, f, done, now, K.SetAcc{now, False{}, False{}}, members(K.lookup(ui, f), sets, f, yes, lookup(ui, sets, f, hu)))),
    +no => L.bpick_f(Bool, Laws.distinct(M.result(r)), True{}, K.mem(sets, f), no))

def fields(fs: List<&2, Nat>, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +undo_sets: List<&2, Nat>, +acc: K.FieldAcc, +sets: List<&2, Nat>, +hu: {Laws.slots_ok(ui, sets) == True{} : Bool}, +hd: {entries(done, sets) == True{} : Bool}, +ha: {field_acc(acc, sets) == True{} : Bool}) -> {field_acc(K.field_go(fs, o, done, oldest, ui, undo_sets, acc), sets) == True{} : Bool}:
  match fs:
    case Nil{}: ha
    case Con{+f, +rest}:
      +xs = K.touched_members(oldest, o, f, Nil{})
      +r = K.set_go(xs, o, f, done, K.members(K.lookup(ui, f)), K.SetAcc{K.members(K.lookup(ui, f)), False{}, False{}})
      +v = K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f))
      +next = Bool.pick(Unit -> K.FieldAcc, K.mem(undo_sets, f), u => K.set_finish(r, f, acc), u => K.whole_apply(acc, v, f))(Unit{})
      fields(rest, o, done, oldest, ui, undo_sets, next, sets, hu, hd, thunk(K.FieldAcc, z => {field_acc(z, sets) == True{} : Bool}, K.mem(undo_sets, f), K.set_finish(r, f, acc), K.whole_apply(acc, v, f), finish(r, acc, f, sets, ha, set_value(xs, o, f, done, ui, sets, hu)), whole(acc, v, f, sets, ha, run_rule(K.field_hits(done, f), o, K.lookup(ui, f), sets, f, field_hits(done, sets, f, hd)))))

def some_apply(p: List<&2, K.Slot>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +hp: {Laws.slots_ok(p, sets) == True{} : Bool}, +hu: {Laws.slots_ok(ui, sets) == True{} : Bool}) -> {Laws.slots_ok(K.apply_maybe(K.some_patch(p), ui), sets) == True{} : Bool}:
  match p:
    case Nil{}: hu
    case Con{+s, +rest}: apply(s <> rest, ui, sets, hp, hu)

def origin_result(acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +clock: Nat, +sets: List<&2, Nat>, +ha: {field_acc(acc, sets) == True{} : Bool}, +hu: {Laws.slots_ok(ui, sets) == True{} : Bool}, +hd: {entries(done, sets) == True{} : Bool}) -> {good(K.origin_session(K.origin_result(acc, o, done), ui, clock), sets) == True{} : Bool}:
  match acc:
    case K.FieldAcc{+p, sk}: L.and_i(Laws.slots_ok(K.apply_maybe(K.some_patch(p), ui), sets), entries(K.without_origin(done, o), sets) && True{}, some_apply(p, ui, sets, ha, hu), L.and_i(entries(K.without_origin(done, o), sets), True{}, filtered(done, o, sets, hd), {==}))

def origin_choice(c: Bool, +acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +clock: Nat, +sets: List<&2, Nat>, +ha: {field_acc(acc, sets) == True{} : Bool}, +hu: {Laws.slots_ok(ui, sets) == True{} : Bool}, +hs: {stack(K.Stack{done, undone}, sets) == True{} : Bool}) -> {good(K.origin_session(Bool.pick(Unit -> K.OriginUndo, c, u => K.origin_result(acc, o, done), u => K.OriginUndo{K.Stack{done, undone}, None{}, 0n, 0n, Nil{}})(Unit{}), ui, clock), sets) == True{} : Bool}:
  match c:
    case True{}: origin_result(acc, o, done, ui, clock, sets, ha, hu, L.and_l(entries(done, sets), entries(undone, sets), hs))
    case False{}: L.and_i(Laws.slots_ok(ui, sets), stack(K.Stack{done, undone}, sets), hu, hs)

def origin(+done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +o: K.Origin, +undo_sets: List<&2, Nat>, +ui: List<&2, K.Slot>, +clock: Nat, +sets: List<&2, Nat>, +hu: {Laws.slots_ok(ui, sets) == True{} : Bool}, +hs: {stack(K.Stack{done, undone}, sets) == True{} : Bool}) -> {good(K.origin_session(K.undo_origin(K.Stack{done, undone}, o, ui, undo_sets), ui, clock), sets) == True{} : Bool}:
  +oldest = List.reverse(&2, K.Entry, done)
  +fs = K.origin_fields(oldest, o, Nil{})
  +acc = K.field_go(fs, o, done, oldest, ui, undo_sets, K.FieldAcc{Nil{}, Nil{}})
  origin_choice(K.has_origin(done, o), acc, o, done, undone, ui, clock, sets, fields(fs, o, done, oldest, ui, undo_sets, K.FieldAcc{Nil{}, Nil{}}, sets, hu, L.and_l(entries(done, sets), entries(undone, sets), hs), {==}), hu, hs)

def step(s: K.Session, ev: K.Op, +cap: Nat, +sets: List<&2, Nat>, +hs: {good(s, sets) == True{} : Bool}, +he: {Laws.ops_ok([ev], sets) == True{} : Bool}) -> {good(K.step_session(s, ev, cap), sets) == True{} : Bool}:
  match s ev:
    case K.Session{+ui, K.Stack{+d, +u}, +clock} K.Act{+o, +t, +edits, +fx}:
      +hu = L.and_l(Laws.slots_ok(ui, sets), stack(K.Stack{d, u}, sets), hs)
      +ha = apply(edits, ui, sets, L.and_l(Laws.slots_ok(edits, sets), True{}, he), hu)
      L.and_i(Laws.slots_ok(K.apply(edits, ui), sets), stack(K.observe_step(cap, K.Stack{d, u}, K.Step{clock, o, t, ui, K.apply(edits, ui), fx}), sets), ha, observed(o, cap, d, u, clock, t, ui, K.apply(edits, ui), fx, sets, hu, ha, L.and_r(Laws.slots_ok(ui, sets), stack(K.Stack{d, u}, sets), hs)))
    case K.Session{+ui, K.Stack{+d, +u}, +clock} K.PressUndo{}: undo(d, u, ui, clock, sets, L.and_l(Laws.slots_ok(ui, sets), stack(K.Stack{d, u}, sets), hs), L.and_r(Laws.slots_ok(ui, sets), stack(K.Stack{d, u}, sets), hs))
    case K.Session{+ui, K.Stack{+d, +u}, +clock} K.PressRedo{}: redo(u, cap, d, ui, clock, sets, L.and_l(Laws.slots_ok(ui, sets), stack(K.Stack{d, u}, sets), hs), L.and_r(Laws.slots_ok(ui, sets), stack(K.Stack{d, u}, sets), hs))
    case K.Session{+ui, K.Stack{+d, +u}, +clock} K.UndoBy{+o, +undo_sets}: origin(d, u, o, undo_sets, ui, clock, sets, L.and_l(Laws.slots_ok(ui, sets), stack(K.Stack{d, u}, sets), hs), L.and_r(Laws.slots_ok(ui, sets), stack(K.Stack{d, u}, sets), hs))
    case K.Session{+ui, st, c} K.Reset{}: L.and_i(Laws.slots_ok(ui, sets), True{}, L.and_l(Laws.slots_ok(ui, sets), stack(st, sets), hs), {==})

def ops_head(ev: K.Op, +rest: List<&2, K.Op>, +sets: List<&2, Nat>, +h: {Laws.ops_ok(ev <> rest, sets) == True{} : Bool}) -> {Laws.ops_ok([ev], sets) == True{} : Bool}:
  match ev:
    case K.Act{o, t, +edits, fx}: L.and_i(Laws.slots_ok(edits, sets), True{}, L.and_l(Laws.slots_ok(edits, sets), Laws.ops_ok(rest, sets), h), {==})
    case K.PressUndo{}: {==}
    case K.PressRedo{}: {==}
    case K.UndoBy{o, xs}: {==}
    case K.Reset{}: {==}

def ops_tail(ev: K.Op, +rest: List<&2, K.Op>, +sets: List<&2, Nat>, +h: {Laws.ops_ok(ev <> rest, sets) == True{} : Bool}) -> {Laws.ops_ok(rest, sets) == True{} : Bool}:
  match ev:
    case K.Act{o, t, +edits, fx}: L.and_r(Laws.slots_ok(edits, sets), Laws.ops_ok(rest, sets), h)
    case K.PressUndo{}: h
    case K.PressRedo{}: h
    case K.UndoBy{o, xs}: h
    case K.Reset{}: h

def play(events: List<&2, K.Op>, +cap: Nat, +s: K.Session, +sets: List<&2, Nat>, +hs: {good(s, sets) == True{} : Bool}, +he: {Laws.ops_ok(events, sets) == True{} : Bool}) -> {good(K.play(events, cap, s), sets) == True{} : Bool}:
  match events:
    case Nil{}: hs
    case Con{+ev, +rest}: play(rest, cap, K.step_session(s, ev, cap), sets, step(s, ev, cap, sets, hs, ops_head(ev, rest, sets, he)), ops_tail(ev, rest, sets, he))

def reachable(+cap: Nat, +ui0: List<&2, K.Slot>, +events: List<&2, K.Op>, +sets: List<&2, Nat>, +h: {Laws.sets_ok(sets, ui0, events) == True{} : Bool}) -> {good(Laws.run(cap, ui0, events), sets) == True{} : Bool}:
  play(events, cap, K.start(ui0), sets, L.and_i(Laws.slots_ok(ui0, sets), True{}, L.and_l(Laws.slots_ok(ui0, sets), Laws.ops_ok(events, sets), h), {==}), L.and_r(Laws.slots_ok(ui0, sets), Laws.ops_ok(events, sets), h))
