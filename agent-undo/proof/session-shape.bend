import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./support.bend as S
import ./unique.bend as U

def entry(e: K.Entry, +base: List<&2, Nat>) -> Bool:
  match e:
    case K.Entry{i, o, t, k, +cs}: S.changes(cs, base) && Laws.distinct(Laws.change_names(cs))

def entries(es: List<&2, K.Entry>, +base: List<&2, Nat>) -> Bool:
  match es:
    case Nil{}: True{}
    case Con{+e, rest}: entry(e, base) && entries(rest, base)

def stack(st: K.Stack, +base: List<&2, Nat>) -> Bool:
  match st:
    case K.Stack{d, u}: entries(d, base) && entries(u, base)

def taken(es: List<&2, K.Entry>, +cap: Nat, +base: List<&2, Nat>, +h: {entries(es, base) == True{} : Bool}) -> {entries(List.take(&2, K.Entry, es, cap), base) == True{} : Bool}:
  match es cap:
    case Nil{} 0n: {==}
    case Nil{} 1n+p: {==}
    case Con{e, rest} 0n: {==}
    case Con{+e, +rest} 1n+(+p): L.and_i(entry(e, base), entries(List.take(&2, K.Entry, rest, p), base), L.and_l(entry(e, base), entries(rest, base), h), taken(rest, p, base, L.and_r(entry(e, base), entries(rest, base), h)))

def filtered(es: List<&2, K.Entry>, +o: K.Origin, +base: List<&2, Nat>, +h: {entries(es, base) == True{} : Bool}) -> {entries(K.without_origin(es, o), base) == True{} : Bool}:
  match es:
    case Nil{}: {==}
    case Con{K.Entry{+i, +eo, +t, +k, +cs}, +rest}:
      +e = {K.Entry{i, eo, t, k, cs} : K.Entry}
      +tail = K.without_origin(rest, o)
      +ht = filtered(rest, o, base, L.and_r(entry(e, base), entries(rest, base), h))
      L.bool_cases({entries(K.without_origin(e <> rest, o), base) == True{} : Bool}, K.origin_eq(eo, o),
        +yes => L.subst(List<&2, K.Entry>, tail, K.without_origin(e <> rest, o), x => {entries(x, base) == True{} : Bool}, Equal.sym(List<&2, K.Entry>, K.without_origin(e <> rest, o), tail, L.bpick_t(List<&2, K.Entry>, tail, e <> tail, K.origin_eq(eo, o), yes)), ht),
        +no => L.subst(List<&2, K.Entry>, e <> tail, K.without_origin(e <> rest, o), x => {entries(x, base) == True{} : Bool}, Equal.sym(List<&2, K.Entry>, K.without_origin(e <> rest, o), e <> tail, L.bpick_f(List<&2, K.Entry>, tail, e <> tail, K.origin_eq(eo, o), no)), L.and_i(entry(e, base), entries(tail, base), L.and_l(entry(e, base), entries(rest, base), h), ht)))

def push(+cap: Nat, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +e: K.Entry, +base: List<&2, Nat>, +he: {entry(e, base) == True{} : Bool}, +hd: {entries(done, base) == True{} : Bool}) -> {stack(K.push(cap, K.Stack{done, undone}, e), base) == True{} : Bool}:
  L.and_i(entries(List.take(&2, K.Entry, e <> done, cap), base), True{}, taken(e <> done, cap, base, L.and_i(entry(e, base), entries(done, base), he, hd)), {==})

def observed_actor(fx: List<&2, Nat>, cs: List<&2, K.Change>, +cap: Nat, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +i: Nat, +o: K.Origin, +t: Nat, +base: List<&2, Nat>, +hcs: {S.changes(cs, base) && Laws.distinct(Laws.change_names(cs)) == True{} : Bool}, +h: {stack(K.Stack{done, undone}, base) == True{} : Bool}) -> {stack(K.observe_actor(fx, cs, cap, K.Stack{done, undone}, i, o, t), base) == True{} : Bool}:
  match fx cs:
    case Con{x, xs} cs2: push(cap, done, undone, K.Entry{i, o, t, K.BarrierStep{}, Nil{}}, base, {==}, L.and_l(entries(done, base), entries(undone, base), h))
    case Nil{} Nil{}: h
    case Nil{} Con{+c, +rest}: push(cap, done, undone, K.Entry{i, o, t, K.LocalStep{}, c <> rest}, base, hcs, L.and_l(entries(done, base), entries(undone, base), h))

def observed(o: K.Origin, +cap: Nat, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +i: Nat, +t: Nat, +ui: List<&2, K.Slot>, +edits: List<&2, K.Slot>, +fx: List<&2, Nat>, +base: List<&2, Nat>, +hdomain: {S.domain(ui) == base : List<&2, Nat>}, +h: {stack(K.Stack{done, undone}, base) == True{} : Bool}) -> {stack(K.observe_step(cap, K.Stack{done, undone}, K.Step{i, o, t, ui, K.apply(edits, ui), fx}), base) == True{} : Bool}:
  match o:
    case K.System{}: h
    case K.Person{}:
      +cs = K.diff(ui, K.apply(edits, ui))
      +support = L.subst(List<&2, Nat>, S.domain(ui), base, x => {S.changes(cs, x) == True{} : Bool}, hdomain, S.diff_supported(ui, edits))
      +unique = U.names_unique(K.step_fields(ui, K.apply(edits, ui)), ui, K.apply(edits, ui), U.slots_distinct(K.apply(edits, ui), K.slot_fields(ui, Nil{}), U.slots_distinct(ui, Nil{}, {==})))
      observed_actor(fx, cs, cap, done, undone, i, K.Person{}, t, base, L.and_i(S.changes(cs, base), Laws.distinct(Laws.change_names(cs)), support, unique), h)
    case K.Agent{}:
      +cs = K.diff(ui, K.apply(edits, ui))
      +support = L.subst(List<&2, Nat>, S.domain(ui), base, x => {S.changes(cs, x) == True{} : Bool}, hdomain, S.diff_supported(ui, edits))
      +unique = U.names_unique(K.step_fields(ui, K.apply(edits, ui)), ui, K.apply(edits, ui), U.slots_distinct(K.apply(edits, ui), K.slot_fields(ui, Nil{}), U.slots_distinct(ui, Nil{}, {==})))
      observed_actor(fx, cs, cap, done, undone, i, K.Agent{}, t, base, L.and_i(S.changes(cs, base), Laws.distinct(Laws.change_names(cs)), support, unique), h)

def undo_local(bad: List<&2, Nat>, +e: K.Entry, +rest: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +patch: List<&2, K.Slot>, +base: List<&2, Nat>, +he: {entry(e, base) == True{} : Bool}, +hr: {entries(rest, base) == True{} : Bool}, +hu: {entries(undone, base) == True{} : Bool}) -> {stack(Laws.stack_of(K.undo_local(bad, e, rest, undone, patch)), base) == True{} : Bool}:
  match bad:
    case Nil{}: L.and_i(entries(rest, base), entries(e <> undone, base), hr, L.and_i(entry(e, base), entries(undone, base), he, hu))
    case Con{f, fs}: L.and_i(entries(rest, base), entries(undone, base), hr, hu)

def undone(done: List<&2, K.Entry>, +undone_: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +base: List<&2, Nat>, +h: {stack(K.Stack{done, undone_}, base) == True{} : Bool}) -> {stack(Laws.stack_of(K.undo(K.Stack{done, undone_}, ui)), base) == True{} : Bool}:
  match done:
    case Nil{}: h
    case Con{K.Entry{+i, +o, +t, k, +cs}, +rest}:
      match k:
        case K.BarrierStep{}: L.and_i(entries(rest, base), entries(undone_, base), L.and_r(entry(K.Entry{i, o, t, K.BarrierStep{}, cs}, base), entries(rest, base), L.and_l(entries(K.Entry{i, o, t, K.BarrierStep{}, cs} <> rest, base), entries(undone_, base), h)), L.and_r(entries(K.Entry{i, o, t, K.BarrierStep{}, cs} <> rest, base), entries(undone_, base), h))
        case K.LocalStep{}:
          +e = {K.Entry{i, o, t, K.LocalStep{}, cs} : K.Entry}
          +hd = L.and_l(entries(e <> rest, base), entries(undone_, base), h)
          undo_local(K.mismatches(cs, ui, True{}), e, rest, undone_, K.patch_of(cs, True{}), base, L.and_l(entry(e, base), entries(rest, base), hd), L.and_r(entry(e, base), entries(rest, base), hd), L.and_r(entries(e <> rest, base), entries(undone_, base), h))

def redo_local(bad: List<&2, Nat>, +cap: Nat, +e: K.Entry, +done: List<&2, K.Entry>, +rest: List<&2, K.Entry>, +patch: List<&2, K.Slot>, +base: List<&2, Nat>, +he: {entry(e, base) == True{} : Bool}, +hd: {entries(done, base) == True{} : Bool}, +hr: {entries(rest, base) == True{} : Bool}) -> {stack(Laws.stack_of(K.redo_local(bad, cap, e, done, rest, patch)), base) == True{} : Bool}:
  match bad:
    case Nil{}: L.and_i(entries(List.take(&2, K.Entry, e <> done, cap), base), entries(rest, base), taken(e <> done, cap, base, L.and_i(entry(e, base), entries(done, base), he, hd)), hr)
    case Con{f, fs}: L.and_i(entries(done, base), entries(rest, base), hd, hr)

def redone(undone_: List<&2, K.Entry>, +cap: Nat, +done: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +base: List<&2, Nat>, +h: {stack(K.Stack{done, undone_}, base) == True{} : Bool}) -> {stack(Laws.stack_of(K.redo(cap, K.Stack{done, undone_}, ui)), base) == True{} : Bool}:
  match undone_:
    case Nil{}: h
    case Con{K.Entry{+i, +o, +t, k, +cs}, +rest}:
      match k:
        case K.BarrierStep{}: L.and_i(entries(done, base), entries(rest, base), L.and_l(entries(done, base), entries(K.Entry{i, o, t, K.BarrierStep{}, cs} <> rest, base), h), L.and_r(entry(K.Entry{i, o, t, K.BarrierStep{}, cs}, base), entries(rest, base), L.and_r(entries(done, base), entries(K.Entry{i, o, t, K.BarrierStep{}, cs} <> rest, base), h)))
        case K.LocalStep{}:
          +e = {K.Entry{i, o, t, K.LocalStep{}, cs} : K.Entry}
          +hu = L.and_r(entries(done, base), entries(e <> rest, base), h)
          redo_local(K.mismatches(cs, ui, False{}), cap, e, done, rest, K.patch_of(cs, False{}), base, L.and_l(entry(e, base), entries(rest, base), hu), L.and_l(entries(done, base), entries(e <> rest, base), h), L.and_r(entry(e, base), entries(rest, base), hu))

def origin_result(acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>, +base: List<&2, Nat>, +h: {entries(done, base) == True{} : Bool}) -> {stack(Laws.origin_stack(K.origin_result(acc, o, done)), base) == True{} : Bool}:
  match acc:
    case K.FieldAcc{patch, skipped}: L.and_i(entries(K.without_origin(done, o), base), True{}, filtered(done, o, base, h), {==})

def origin_choice(c: Bool, +acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>, +undone_: List<&2, K.Entry>, +base: List<&2, Nat>, +h: {stack(K.Stack{done, undone_}, base) == True{} : Bool}) -> {stack(Laws.origin_stack(Bool.pick(Unit -> K.OriginUndo, c, u => K.origin_result(acc, o, done), u => K.OriginUndo{K.Stack{done, undone_}, None{}, 0n, 0n, Nil{}})(Unit{})), base) == True{} : Bool}:
  match c:
    case True{}: origin_result(acc, o, done, base, L.and_l(entries(done, base), entries(undone_, base), h))
    case False{}: h

def origin(+done: List<&2, K.Entry>, +undone_: List<&2, K.Entry>, +o: K.Origin, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +base: List<&2, Nat>, +h: {stack(K.Stack{done, undone_}, base) == True{} : Bool}) -> {stack(Laws.origin_stack(K.undo_origin(K.Stack{done, undone_}, o, ui, sets)), base) == True{} : Bool}:
  origin_choice(K.has_origin(done, o), K.field_go(K.origin_fields(List.reverse(&2, K.Entry, done), o, Nil{}), o, done, List.reverse(&2, K.Entry, done), ui, sets, K.FieldAcc{Nil{}, Nil{}}), o, done, undone_, base, h)

def outcome_domain(o: K.Outcome, +ui: List<&2, K.Slot>) -> {S.domain(K.apply_outcome(o, ui)) == S.domain(ui) : List<&2, Nat>}:
  match o:
    case K.Restore{e, +patch}: S.slot_fields_apply(patch, ui, Nil{})
    case K.Barrier{e}: {==}
    case K.Conflict{e, fs}: {==}
    case K.Nothing{}: {==}

def pressed_domain(p: K.Pressed, +ui: List<&2, K.Slot>, +clock: Nat) -> {S.domain(Laws.ui_of(K.pressed_session(p, ui, clock))) == S.domain(ui) : List<&2, Nat>}:
  match p:
    case K.Pressed{st, +o}: outcome_domain(o, ui)

def origin_domain(r: K.OriginUndo, +ui: List<&2, K.Slot>, +clock: Nat) -> {S.domain(Laws.ui_of(K.origin_session(r, ui, clock))) == S.domain(ui) : List<&2, Nat>}:
  match r:
    case K.OriginUndo{st, None{}, n, k, sk}: {==}
    case K.OriginUndo{st, Some{+patch}, n, k, sk}: S.slot_fields_apply(patch, ui, Nil{})

def step_domain(s: K.Session, +ev: K.Op, +cap: Nat) -> {S.domain(Laws.ui_of(K.step_session(s, ev, cap))) == S.domain(Laws.ui_of(s)) : List<&2, Nat>}:
  match s:
    case K.Session{+ui, +st, +clock}:
      match ev:
        case K.Act{o, t, +edits, fx}: S.slot_fields_apply(edits, ui, Nil{})
        case K.PressUndo{}: pressed_domain(K.undo(st, ui), ui, clock)
        case K.PressRedo{}: pressed_domain(K.redo(cap, st, ui), ui, clock)
        case K.UndoBy{+o, +sets}: origin_domain(K.undo_origin(st, o, ui, sets), ui, clock)
        case K.Reset{}: {==}

def pressed_stack(p: K.Pressed, +ui: List<&2, K.Slot>, +clock: Nat) -> {Laws.session_stack(K.pressed_session(p, ui, clock)) == Laws.stack_of(p) : K.Stack}:
  match p:
    case K.Pressed{st, o}: {==}

def origin_stack(r: K.OriginUndo, +ui: List<&2, K.Slot>, +clock: Nat) -> {Laws.session_stack(K.origin_session(r, ui, clock)) == Laws.origin_stack(r) : K.Stack}:
  match r:
    case K.OriginUndo{st, patch, n, k, sk}: {==}

def step_good(s: K.Session, +ev: K.Op, +cap: Nat, +base: List<&2, Nat>, +hd: {S.domain(Laws.ui_of(s)) == base : List<&2, Nat>}, +h: {stack(Laws.session_stack(s), base) == True{} : Bool}) -> {stack(Laws.session_stack(K.step_session(s, ev, cap)), base) == True{} : Bool}:
  match s:
    case K.Session{+ui, K.Stack{+done, +undone_}, +clock}:
      match ev:
        case K.Act{+o, +t, +edits, +fx}: observed(o, cap, done, undone_, clock, t, ui, edits, fx, base, hd, h)
        case K.PressUndo{}:
          +p = K.undo(K.Stack{done, undone_}, ui)
          %Equal.sym(K.Stack, Laws.session_stack(K.pressed_session(p, ui, clock)), Laws.stack_of(p), pressed_stack(p, ui, clock)) : {stack(_, base) == True{} : Bool}
          undone(done, undone_, ui, base, h)
        case K.PressRedo{}:
          +p = K.redo(cap, K.Stack{done, undone_}, ui)
          %Equal.sym(K.Stack, Laws.session_stack(K.pressed_session(p, ui, clock)), Laws.stack_of(p), pressed_stack(p, ui, clock)) : {stack(_, base) == True{} : Bool}
          redone(undone_, cap, done, ui, base, h)
        case K.UndoBy{+o, +sets}:
          +r = K.undo_origin(K.Stack{done, undone_}, o, ui, sets)
          %Equal.sym(K.Stack, Laws.session_stack(K.origin_session(r, ui, clock)), Laws.origin_stack(r), origin_stack(r, ui, clock)) : {stack(_, base) == True{} : Bool}
          origin(done, undone_, o, ui, sets, base, h)
        case K.Reset{}: {==}

def play_good(events: List<&2, K.Op>, +cap: Nat, +s: K.Session, +base: List<&2, Nat>, +hd: {S.domain(Laws.ui_of(s)) == base : List<&2, Nat>}, +h: {stack(Laws.session_stack(s), base) == True{} : Bool}) -> {stack(Laws.session_stack(K.play(events, cap, s)), base) == True{} : Bool}:
  match events:
    case Nil{}: h
    case Con{+ev, +rest}: play_good(rest, cap, K.step_session(s, ev, cap), base, Equal.trans(List<&2, Nat>, S.domain(Laws.ui_of(K.step_session(s, ev, cap))), S.domain(Laws.ui_of(s)), base, step_domain(s, ev, cap), hd), step_good(s, ev, cap, base, hd, h))

def play_domain(events: List<&2, K.Op>, +cap: Nat, +s: K.Session) -> {S.domain(Laws.ui_of(K.play(events, cap, s))) == S.domain(Laws.ui_of(s)) : List<&2, Nat>}:
  match events:
    case Nil{}: {==}
    case Con{+ev, +rest}: Equal.trans(List<&2, Nat>, S.domain(Laws.ui_of(K.play(rest, cap, K.step_session(s, ev, cap)))), S.domain(Laws.ui_of(K.step_session(s, ev, cap))), S.domain(Laws.ui_of(s)), play_domain(rest, cap, K.step_session(s, ev, cap)), step_domain(s, ev, cap))

def reachable(+cap: Nat, +ui0: List<&2, K.Slot>, +events: List<&2, K.Op>) -> {stack(Laws.session_stack(Laws.run(cap, ui0, events)), S.domain(ui0)) == True{} : Bool}:
  play_good(events, cap, K.start(ui0), S.domain(ui0), {==}, {==})
