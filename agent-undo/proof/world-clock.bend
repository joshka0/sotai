import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./set-shape.bend as Choice

def entries(es: List<&2, K.Entry>, +clock: Nat) -> Bool:
  match es:
    case Nil{}: True{}
    case Con{K.Entry{i, o, t, k, cs}, rest}: Nat.is_lt(i, clock) && entries(rest, clock)

def stack(st: K.Stack, +clock: Nat) -> Bool:
  match st:
    case K.Stack{d, u}: entries(d, clock) && entries(u, clock)

def screen(s: K.Screen, +clock: Nat) -> Bool:
  match s:
    case K.Screen{k, ui, st}: stack(st, clock)

def screens(ss: List<&2, K.Screen>, +clock: Nat) -> Bool:
  match ss:
    case Nil{}: True{}
    case Con{s, rest}: screen(s, clock) && screens(rest, clock)

def good(w: K.World) -> Bool:
  match w:
    case K.World{ss, order, clock}: screens(ss, clock)

def clock(w: K.World) -> Nat:
  match w:
    case K.World{ss, order, c}: c

def lt_step(a: Nat, b: Nat, +h: {Nat.is_lt(a, b) == True{} : Bool}) -> {Nat.is_lt(a, 1n+b) == True{} : Bool}:
  match a b:
    case 0n 0n: L.absurd_ft({Nat.is_lt(0n, 1n) == True{} : Bool}, h)
    case 0n 1n+p: {==}
    case 1n+ap 0n: L.absurd_ft({Nat.is_lt(1n+ap, 1n) == True{} : Bool}, h)
    case 1n+ap 1n+bp: lt_step(ap, bp, h)

def lt_next(n: Nat) -> {Nat.is_lt(n, 1n+n) == True{} : Bool}:
  match n:
    case 0n: {==}
    case 1n+p: lt_next(p)

def lt_ne(a: Nat, b: Nat, +h: {Nat.is_lt(a, b) == True{} : Bool}) -> {Nat.is_eq(a, b) == False{} : Bool}:
  match a b:
    case 0n 0n: L.absurd_ft({True{} == False{} : Bool}, h)
    case 0n 1n+p: {==}
    case 1n+ap 0n: {==}
    case 1n+ap 1n+bp: lt_ne(ap, bp, h)

def lift_entries(es: List<&2, K.Entry>, +c: Nat, +h: {entries(es, c) == True{} : Bool}) -> {entries(es, 1n+c) == True{} : Bool}:
  match es:
    case Nil{}: {==}
    case Con{K.Entry{+i, o, t, k, cs}, +rest}: L.and_i(Nat.is_lt(i, 1n+c), entries(rest, 1n+c), lt_step(i, c, L.and_l(Nat.is_lt(i, c), entries(rest, c), h)), lift_entries(rest, c, L.and_r(Nat.is_lt(i, c), entries(rest, c), h)))

def lift_stack(st: K.Stack, +c: Nat, +h: {stack(st, c) == True{} : Bool}) -> {stack(st, 1n+c) == True{} : Bool}:
  match st:
    case K.Stack{+d, +u}: L.and_i(entries(d, 1n+c), entries(u, 1n+c), lift_entries(d, c, L.and_l(entries(d, c), entries(u, c), h)), lift_entries(u, c, L.and_r(entries(d, c), entries(u, c), h)))

def lift_screens(ss: List<&2, K.Screen>, +c: Nat, +h: {screens(ss, c) == True{} : Bool}) -> {screens(ss, 1n+c) == True{} : Bool}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{+k, +ui, +st}, +rest}: L.and_i(stack(st, 1n+c), screens(rest, 1n+c), lift_stack(st, c, L.and_l(stack(st, c), screens(rest, c), h)), lift_screens(rest, c, L.and_r(stack(st, c), screens(rest, c), h)))

def taken(es: List<&2, K.Entry>, cap: Nat, +c: Nat, +h: {entries(es, c) == True{} : Bool}) -> {entries(List.take(&2, K.Entry, es, cap), c) == True{} : Bool}:
  match es cap:
    case Nil{} 0n: {==}
    case Nil{} 1n+p: {==}
    case Con{e, rest} 0n: {==}
    case Con{K.Entry{+i, o, t, k, cs}, +rest} 1n+p: L.and_i(Nat.is_lt(i, c), entries(List.take(&2, K.Entry, rest, p), c), L.and_l(Nat.is_lt(i, c), entries(rest, c), h), taken(rest, p, c, L.and_r(Nat.is_lt(i, c), entries(rest, c), h)))

def filtered(es: List<&2, K.Entry>, +o: K.Origin, +c: Nat, +h: {entries(es, c) == True{} : Bool}) -> {entries(K.without_origin(es, o), c) == True{} : Bool}:
  match es:
    case Nil{}: {==}
    case Con{K.Entry{+i, +eo, +t, +k, +cs}, +rest}:
      +tail = K.without_origin(rest, o)
      +ht = filtered(rest, o, c, L.and_r(Nat.is_lt(i, c), entries(rest, c), h))
      Choice.choose(List<&2, K.Entry>, z => {entries(z, c) == True{} : Bool}, K.origin_eq(eo, o), tail, K.Entry{i, eo, t, k, cs} <> tail, ht, L.and_i(Nat.is_lt(i, c), entries(tail, c), L.and_l(Nat.is_lt(i, c), entries(rest, c), h), ht))

def pushed(+cap: Nat, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +i: Nat, +o: K.Origin, +t: Nat, +k: K.EntryKind, +cs: List<&2, K.Change>, +c: Nat, +hi: {Nat.is_lt(i, c) == True{} : Bool}, +hs: {stack(K.Stack{done, undone}, c) == True{} : Bool}) -> {stack(K.push(cap, K.Stack{done, undone}, K.Entry{i, o, t, k, cs}), c) == True{} : Bool}:
  L.and_i(entries(List.take(&2, K.Entry, K.Entry{i, o, t, k, cs} <> done, cap), c), True{}, taken(K.Entry{i, o, t, k, cs} <> done, cap, c, L.and_i(Nat.is_lt(i, c), entries(done, c), hi, L.and_l(entries(done, c), entries(undone, c), hs))), {==})

def actor(fx: List<&2, Nat>, cs: List<&2, K.Change>, +cap: Nat, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +i: Nat, +o: K.Origin, +t: Nat, +c: Nat, +hi: {Nat.is_lt(i, c) == True{} : Bool}, +hs: {stack(K.Stack{done, undone}, c) == True{} : Bool}) -> {stack(K.observe_actor(fx, cs, cap, K.Stack{done, undone}, i, o, t), c) == True{} : Bool}:
  match fx cs:
    case Con{x, xs} cs2: pushed(cap, done, undone, i, o, t, K.BarrierStep{}, Nil{}, c, hi, hs)
    case Nil{} Nil{}: hs
    case Nil{} Con{+x, +rest}: pushed(cap, done, undone, i, o, t, K.LocalStep{}, x <> rest, c, hi, hs)

def observed(o: K.Origin, +cap: Nat, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +i: Nat, +t: Nat, +ui: List<&2, K.Slot>, +after: List<&2, K.Slot>, +fx: List<&2, Nat>, +c: Nat, +hi: {Nat.is_lt(i, c) == True{} : Bool}, +hs: {stack(K.Stack{done, undone}, c) == True{} : Bool}) -> {stack(K.observe_step(cap, K.Stack{done, undone}, K.Step{i, o, t, ui, after, fx}), c) == True{} : Bool}:
  match o:
    case K.System{}: hs
    case K.Person{}: actor(fx, K.diff(ui, after), cap, done, undone, i, K.Person{}, t, c, hi, hs)
    case K.Agent{}: actor(fx, K.diff(ui, after), cap, done, undone, i, K.Agent{}, t, c, hi, hs)

def undo_local(bad: List<&2, Nat>, +i: Nat, +o: K.Origin, +t: Nat, +k: K.EntryKind, +cs: List<&2, K.Change>, +rest: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +patch: List<&2, K.Slot>, +c: Nat, +hi: {Nat.is_lt(i, c) == True{} : Bool}, +hr: {entries(rest, c) == True{} : Bool}, +hu: {entries(undone, c) == True{} : Bool}) -> {stack(Laws.stack_of(K.undo_local(bad, K.Entry{i, o, t, k, cs}, rest, undone, patch)), c) == True{} : Bool}:
  match bad:
    case Nil{}: L.and_i(entries(rest, c), Nat.is_lt(i, c) && entries(undone, c), hr, L.and_i(Nat.is_lt(i, c), entries(undone, c), hi, hu))
    case Con{f, fs}: L.and_i(entries(rest, c), entries(undone, c), hr, hu)

def undo(done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +c: Nat, +hs: {stack(K.Stack{done, undone}, c) == True{} : Bool}) -> {stack(Laws.stack_of(K.undo(K.Stack{done, undone}, ui)), c) == True{} : Bool}:
  match done:
    case Nil{}: hs
    case Con{K.Entry{+i, +o, +t, k, +cs}, +rest}:
      match k:
        case K.BarrierStep{}:
          +hd = L.and_l(entries(K.Entry{i, o, t, K.BarrierStep{}, cs} <> rest, c), entries(undone, c), hs)
          L.and_i(entries(rest, c), entries(undone, c), L.and_r(Nat.is_lt(i, c), entries(rest, c), hd), L.and_r(entries(K.Entry{i, o, t, K.BarrierStep{}, cs} <> rest, c), entries(undone, c), hs))
        case K.LocalStep{}:
          +hd = L.and_l(entries(K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, c), entries(undone, c), hs)
          undo_local(K.mismatches(cs, ui, True{}), i, o, t, K.LocalStep{}, cs, rest, undone, K.patch_of(cs, True{}), c, L.and_l(Nat.is_lt(i, c), entries(rest, c), hd), L.and_r(Nat.is_lt(i, c), entries(rest, c), hd), L.and_r(entries(K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, c), entries(undone, c), hs))

def redo_local(bad: List<&2, Nat>, +cap: Nat, +i: Nat, +o: K.Origin, +t: Nat, +k: K.EntryKind, +cs: List<&2, K.Change>, +done: List<&2, K.Entry>, +rest: List<&2, K.Entry>, +patch: List<&2, K.Slot>, +c: Nat, +hi: {Nat.is_lt(i, c) == True{} : Bool}, +hd: {entries(done, c) == True{} : Bool}, +hr: {entries(rest, c) == True{} : Bool}) -> {stack(Laws.stack_of(K.redo_local(bad, cap, K.Entry{i, o, t, k, cs}, done, rest, patch)), c) == True{} : Bool}:
  match bad:
    case Nil{}: L.and_i(entries(List.take(&2, K.Entry, K.Entry{i, o, t, k, cs} <> done, cap), c), entries(rest, c), taken(K.Entry{i, o, t, k, cs} <> done, cap, c, L.and_i(Nat.is_lt(i, c), entries(done, c), hi, hd)), hr)
    case Con{f, fs}: L.and_i(entries(done, c), entries(rest, c), hd, hr)

def redo(undone: List<&2, K.Entry>, +cap: Nat, +done: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +c: Nat, +hs: {stack(K.Stack{done, undone}, c) == True{} : Bool}) -> {stack(Laws.stack_of(K.redo(cap, K.Stack{done, undone}, ui)), c) == True{} : Bool}:
  match undone:
    case Nil{}: hs
    case Con{K.Entry{+i, +o, +t, k, +cs}, +rest}:
      match k:
        case K.BarrierStep{}:
          +hu = L.and_r(entries(done, c), entries(K.Entry{i, o, t, K.BarrierStep{}, cs} <> rest, c), hs)
          L.and_i(entries(done, c), entries(rest, c), L.and_l(entries(done, c), entries(K.Entry{i, o, t, K.BarrierStep{}, cs} <> rest, c), hs), L.and_r(Nat.is_lt(i, c), entries(rest, c), hu))
        case K.LocalStep{}:
          +hu = L.and_r(entries(done, c), entries(K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, c), hs)
          redo_local(K.mismatches(cs, ui, False{}), cap, i, o, t, K.LocalStep{}, cs, done, rest, K.patch_of(cs, False{}), c, L.and_l(Nat.is_lt(i, c), entries(rest, c), hu), L.and_l(entries(done, c), entries(K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, c), hs), L.and_r(Nat.is_lt(i, c), entries(rest, c), hu))

def origin_result(acc: K.FieldAcc, +o: K.Origin, +d: List<&2, K.Entry>, +c: Nat, +h: {entries(d, c) == True{} : Bool}) -> {stack(Laws.origin_stack(K.origin_result(acc, o, d)), c) == True{} : Bool}:
  match acc:
    case K.FieldAcc{p, sk}: L.and_i(entries(K.without_origin(d, o), c), True{}, filtered(d, o, c, h), {==})

def origin(+d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +o: K.Origin, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +c: Nat, +h: {stack(K.Stack{d, u}, c) == True{} : Bool}) -> {stack(Laws.origin_stack(K.undo_origin(K.Stack{d, u}, o, ui, sets)), c) == True{} : Bool}:
  +oldest = List.reverse(&2, K.Entry, d)
  +acc = K.field_go(K.origin_fields(oldest, o, Nil{}), o, d, oldest, ui, sets, K.FieldAcc{Nil{}, Nil{}})
  Choice.thunk(K.OriginUndo, z => {stack(Laws.origin_stack(z), c) == True{} : Bool}, K.has_origin(d, o), K.origin_result(acc, o, d), K.OriginUndo{K.Stack{d, u}, None{}, 0n, 0n, Nil{}}, origin_result(acc, o, d, c, L.and_l(entries(d, c), entries(u, c), h)), h)

def found(s: Maybe<&2, K.Screen>, +c: Nat) -> Bool:
  match s:
    case None{}: True{}
    case Some{x}: screen(x, c)

def get(ss: List<&2, K.Screen>, +k: Nat, +c: Nat, +h: {screens(ss, c) == True{} : Bool}) -> {found(K.screen_get(ss, k), c) == True{} : Bool}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{+key, +ui, +st}, +rest}: Choice.thunk(Maybe<&2, K.Screen>, z => {found(z, c) == True{} : Bool}, Nat.is_eq(key, k), Some{K.Screen{key, ui, st}}, K.screen_get(rest, k), L.and_l(stack(st, c), screens(rest, c), h), get(rest, k, c, L.and_r(stack(st, c), screens(rest, c), h)))

def put(ss: List<&2, K.Screen>, +s: K.Screen, +c: Nat, +h: {screens(ss, c) == True{} : Bool}, +hs: {screen(s, c) == True{} : Bool}) -> {screens(K.screen_put(ss, s), c) == True{} : Bool}:
  match ss s:
    case Nil{} s2: {==}
    case Con{K.Screen{+key, +ui, +st}, +rest} K.Screen{+k, +u, +stk}:
      Choice.thunk(List<&2, K.Screen>, z => {screens(z, c) == True{} : Bool}, Nat.is_eq(key, k), K.Screen{k, u, stk} <> rest, K.Screen{key, ui, st} <> K.screen_put(rest, K.Screen{k, u, stk}), L.and_i(stack(stk, c), screens(rest, c), hs, L.and_r(stack(st, c), screens(rest, c), h)), L.and_i(stack(st, c), screens(K.screen_put(rest, K.Screen{k, u, stk}), c), L.and_l(stack(st, c), screens(rest, c), h), put(rest, K.Screen{k, u, stk}, c, L.and_r(stack(st, c), screens(rest, c), h), hs)))

def clear(ss: List<&2, K.Screen>, +keep: Maybe<&2, Nat>, +c: Nat, +h: {screens(ss, c) == True{} : Bool}) -> {screens(K.clear_except(ss, keep), c) == True{} : Bool}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{+k, ui, K.Stack{+d, +u}}, +rest}:
      +hs = L.and_l(stack(K.Stack{d, u}, c), screens(rest, c), h)
      L.and_i(entries(d, c) && entries(Bool.pick(List<&2, K.Entry>, K.maybe_nat_eq(Some{k}, keep), u, Nil{}), c), screens(K.clear_except(rest, keep), c), L.and_i(entries(d, c), entries(Bool.pick(List<&2, K.Entry>, K.maybe_nat_eq(Some{k}, keep), u, Nil{}), c), L.and_l(entries(d, c), entries(u, c), hs), Choice.choose(List<&2, K.Entry>, z => {entries(z, c) == True{} : Bool}, K.maybe_nat_eq(Some{k}, keep), u, Nil{}, L.and_r(entries(d, c), entries(u, c), hs), {==})), clear(rest, keep, c, L.and_r(stack(K.Stack{d, u}, c), screens(rest, c), h)))

def settle(+ss: List<&2, K.Screen>, +keep: Maybe<&2, Nat>, +order: K.Order, +c: Nat, +h: {screens(ss, c) == True{} : Bool}) -> {screens(K.settle(ss, keep, order), c) == True{} : Bool}:
  Choice.choose(List<&2, K.Screen>, z => {screens(z, c) == True{} : Bool}, List.is_empty(&2, K.Item, K.undone_items(order)), K.clear_except(ss, keep), ss, clear(ss, keep, c, h), h)

def act(s: Maybe<&2, K.Screen>, +cap: Nat, w: K.World, +o: K.Origin, +tag: Nat, +edits: List<&2, K.Slot>, +fx: List<&2, Nat>, +hs: {found(s, clock(w)) == True{} : Bool}, +hw: {good(w) == True{} : Bool}) -> {good(K.world_act(s, cap, w, o, tag, edits, fx)) == True{} : Bool}:
  match s w:
    case None{} w2: hw
    case Some{K.Screen{+k, +ui, K.Stack{+d, +u}}} K.World{+ss, +order, +c}:
      +st = {K.Stack{d, u} : K.Stack}
      +after = K.apply(edits, ui)
      +st2 = K.observe_step(cap, st, K.Step{c, o, tag, ui, after, fx})
      +next = K.record_step(cap, order, k, K.summarize(st), K.summarize(st2))
      +h2 = observed(o, cap, d, u, c, tag, ui, after, fx, 1n+c, lt_next(c), lift_stack(st, c, hs))
      settle(K.screen_put(ss, K.Screen{k, after, st2}), Some{k}, next, 1n+c, put(ss, K.Screen{k, after, st2}, 1n+c, lift_screens(ss, c, hw), h2))

def reset(s: Maybe<&2, K.Screen>, +cap: Nat, w: K.World, +hw: {good(w) == True{} : Bool}) -> {good(K.world_reset(s, cap, w)) == True{} : Bool}:
  match s w:
    case None{} w2: hw
    case Some{K.Screen{+k, +ui, +st}} K.World{+ss, +order, +c}:
      +next = K.record_step(cap, order, k, K.summarize(st), K.summarize(K.empty_stack()))
      settle(K.screen_put(ss, K.Screen{k, ui, K.empty_stack()}), Some{k}, next, c, put(ss, K.Screen{k, ui, K.empty_stack()}, c, hw, {==}))

def pressed(p: K.Pressed, +k: Nat, +ui: List<&2, K.Slot>, +c: Nat, +h: {stack(Laws.stack_of(p), c) == True{} : Bool}) -> {screen(K.pressed_screen(p, k, ui), c) == True{} : Bool}:
  match p:
    case K.Pressed{st, out}: h

def press_on(s: Maybe<&2, K.Screen>, +cap: Nat, w: K.World, +forward: Bool, +hs: {found(s, clock(w)) == True{} : Bool}, +hw: {good(w) == True{} : Bool}) -> {good(K.world_press_on(s, cap, w, forward)) == True{} : Bool}:
  match s w:
    case None{} w2: hw
    case Some{K.Screen{+k, +ui, K.Stack{+d, +u}}} K.World{+ss, +order, +c}:
      +st = {K.Stack{d, u} : K.Stack}
      +p = Bool.pick(Unit -> K.Pressed, forward, v => K.redo(cap, st, ui), v => K.undo(st, ui))(Unit{})
      +hp = Choice.thunk(K.Pressed, z => {stack(Laws.stack_of(z), c) == True{} : Bool}, forward, K.redo(cap, st, ui), K.undo(st, ui), redo(u, cap, d, ui, c, hs), undo(d, u, ui, c, hs))
      +next = K.pressed_screen(p, k, ui)
      +moved = K.after_press(cap, order, k, forward, K.summarize(st), K.summarize(K.screen_stack(next)))
      settle(K.screen_put(ss, next), Some{k}, moved, c, put(ss, next, c, hw, pressed(p, k, ui, c, hp)))

def get_world(w: K.World, +k: Nat, +h: {good(w) == True{} : Bool}) -> {found(K.screen_get(K.screens_of(w), k), clock(w)) == True{} : Bool}:
  match w:
    case K.World{+ss, order, +c}: get(ss, k, c, h)

def press(target: Maybe<&2, Nat>, +cap: Nat, +w: K.World, +forward: Bool, +h: {good(w) == True{} : Bool}) -> {good(K.world_press(target, cap, w, forward)) == True{} : Bool}:
  match target:
    case None{}: h
    case Some{+k}: press_on(K.screen_get(K.screens_of(w), k), cap, w, forward, get_world(w, k, h), h)

def swept(r: K.Swept, +c: Nat) -> Bool:
  match r:
    case K.Swept{ss, rs}: screens(ss, c)

def sweep_one(r: K.OriginUndo, tail: K.Swept, +k: Nat, +ui: List<&2, K.Slot>, +c: Nat, +hr: {stack(Laws.origin_stack(r), c) == True{} : Bool}, +ht: {swept(tail, c) == True{} : Bool}) -> {swept(K.sweep_one(r, tail, k, ui), c) == True{} : Bool}:
  match r tail:
    case K.OriginUndo{K.Stack{d, u}, p, n, kept, sk} K.Swept{+ss, rs}: L.and_i(stack(K.Stack{d, u}, c), screens(ss, c), hr, ht)

def sweep(ss: List<&2, K.Screen>, +o: K.Origin, +sets: List<&2, Nat>, +c: Nat, +h: {screens(ss, c) == True{} : Bool}) -> {swept(K.sweep(ss, o, sets), c) == True{} : Bool}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{+k, +ui, K.Stack{+d, +u}}, +rest}: sweep_one(K.undo_origin(K.Stack{d, u}, o, ui, sets), K.sweep(rest, o, sets), k, ui, c, origin(d, u, o, ui, sets, c, L.and_l(stack(K.Stack{d, u}, c), screens(rest, c), h)), sweep(rest, o, sets, c, L.and_r(stack(K.Stack{d, u}, c), screens(rest, c), h)))

def swept_world(r: K.Swept, +order: K.Order, +c: Nat, +h: {swept(r, c) == True{} : Bool}) -> {good(K.swept_world(r, order, c)) == True{} : Bool}:
  match r:
    case K.Swept{+ss, rs}: clear(ss, None{}, c, h)

def undo_by(w: K.World, +o: K.Origin, +sets: List<&2, Nat>, +h: {good(w) == True{} : Bool}) -> {good(K.world_undo_by(w, o, sets)) == True{} : Bool}:
  match w:
    case K.World{+ss, +order, +c}: swept_world(K.sweep(ss, o, sets), order, c, sweep(ss, o, sets, c, h))

def step(ev: K.WOp, +cap: Nat, +w: K.World, +h: {good(w) == True{} : Bool}) -> {good(K.step_world(ev, cap, w)) == True{} : Bool}:
  match ev:
    case K.WAct{+k, +o, +t, +edits, +fx}: act(K.screen_get(K.screens_of(w), k), cap, w, o, t, edits, fx, get_world(w, k, h), h)
    case K.WReset{+k}: reset(K.screen_get(K.screens_of(w), k), cap, w, h)
    case K.WUndo{}: press(K.next_screen(K.order_of(w), False{}), cap, w, False{}, h)
    case K.WRedo{}: press(K.next_screen(K.order_of(w), True{}), cap, w, True{}, h)
    case K.WUndoBy{+o, +sets}: undo_by(w, o, sets, h)

def play(events: List<&2, K.WOp>, +cap: Nat, +w: K.World, +h: {good(w) == True{} : Bool}) -> {good(K.play_world(events, cap, w)) == True{} : Bool}:
  match events:
    case Nil{}: h
    case Con{+ev, +rest}: play(rest, cap, K.step_world(ev, cap, w), step(ev, cap, w, h))

def fresh(ss: List<&2, K.Screen>) -> {screens(K.fresh_screens(ss), 0n) == True{} : Bool}:
  match ss:
    case Nil{}: {==}
    case Con{K.Screen{k, ui, st}, +rest}: L.and_i(True{}, screens(K.fresh_screens(rest), 0n), {==}, fresh(rest))

def reachable(+cap: Nat, +ss: List<&2, K.Screen>, +events: List<&2, K.WOp>) -> {good(Laws.wrun(cap, ss, events)) == True{} : Bool}:
  play(events, cap, K.fresh_world(ss), fresh(ss))
