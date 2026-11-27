import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./support.bend as S
import ./session-shape.bend as Sh
import ./ui.bend as Ui
import ./local.bend as Local

def maybe_supported(c: Maybe<&2, K.Change>, +base: List<&2, Nat>) -> Bool:
  match c:
    case None{}: True{}
    case Some{K.Change{f, b, a}}: K.mem(base, f)

def support_choice(c: Bool, +g: Nat, +b: K.Value, +a: K.Value, +tail: Maybe<&2, K.Change>, +base: List<&2, Nat>, +hg: {K.mem(base, g) == True{} : Bool}, +ht: {maybe_supported(tail, base) == True{} : Bool}) -> {maybe_supported(Bool.pick(Unit -> Maybe<&2, K.Change>, c, u => Some{K.Change{g, b, a}}, u => tail)(Unit{}), base) == True{} : Bool}:
  match c:
    case True{}: hg
    case False{}: ht

def change_supported(cs: List<&2, K.Change>, +base: List<&2, Nat>, +f: Nat, +h: {S.changes(cs, base) == True{} : Bool}) -> {maybe_supported(Laws.change_at(cs, f), base) == True{} : Bool}:
  match cs:
    case Nil{}: {==}
    case Con{K.Change{+g, +b, +a}, +rest}: support_choice(Nat.is_eq(f, g), g, b, a, Laws.change_at(rest, f), base, L.and_l(K.mem(base, g), S.changes(rest, base), h), change_supported(rest, base, f, L.and_r(K.mem(base, g), S.changes(rest, base), h)))

def recorded_supported(+cs: List<&2, K.Change>, +base: List<&2, Nat>, +f: Nat, +b: K.Value, +a: K.Value, +hs: {S.changes(cs, base) == True{} : Bool}, +recorded: {Laws.change_at(cs, f) == Some{K.Change{f, b, a}} : Maybe<&2, K.Change>}) -> {K.mem(base, f) == True{} : Bool}:
  L.subst(Maybe<&2, K.Change>, Laws.change_at(cs, f), Some{K.Change{f, b, a}}, x => {maybe_supported(x, base) == True{} : Bool}, recorded, change_supported(cs, base, f, hs))

def top_entry(s: K.Session, +e: K.Entry, +rest: List<&2, K.Entry>, +base: List<&2, Nat>, +h: {Sh.stack(Laws.session_stack(s), base) == True{} : Bool}, +top: {Laws.done_of(s) == e <> rest : List<&2, K.Entry>}) -> {Sh.entry(e, base) == True{} : Bool}:
  match s:
    case K.Session{ui, K.Stack{+done, +undone}, clock}:
      +hd = L.and_l(Sh.entries(done, base), Sh.entries(undone, base), h)
      +ht = L.subst(List<&2, K.Entry>, done, e <> rest, x => {Sh.entries(x, base) == True{} : Bool}, top, hd)
      L.and_l(Sh.entry(e, base), Sh.entries(rest, base), ht)

def touched_reply(+cs: List<&2, K.Change>, +ui: List<&2, K.Slot>, +f: Nat, +b: K.Value, +a: K.Value, +v: K.Value, +recorded: {Laws.change_at(cs, f) == Some{K.Change{f, b, a}} : Maybe<&2, K.Change>}, +hf: {K.lookup(ui, f) == v : K.Value}, +replied: {K.value_eq(v, a) == False{} : Bool}) -> {Laws.touched(cs, f, ui, True{}) == True{} : Bool}:
  +hv = Equal.trans(Bool, K.value_eq(K.lookup(ui, f), a), K.value_eq(v, a), False{}, Equal.cong(K.Value, Bool, x => K.value_eq(x, a), K.lookup(ui, f), v, hf), replied)
  Equal.trans(Bool, Laws.touched(cs, f, ui, True{}), Laws.touched_at(Some{K.Change{f, b, a}}, ui, True{}), True{}, Equal.cong(Maybe<&2, K.Change>, Bool, x => Laws.touched_at(x, ui, True{}), Laws.change_at(cs, f), Some{K.Change{f, b, a}}, recorded), L.not_false(K.value_eq(K.lookup(ui, f), a), hv))

def bad_ui(bad: List<&2, Nat>, +e: K.Entry, +rest: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +patch: List<&2, K.Slot>, +ui: List<&2, K.Slot>, +clock: Nat, +f: Nat, +named: {K.mem(bad, f) == True{} : Bool}) -> {Laws.ui_of(K.pressed_session(K.undo_local(bad, e, rest, undone, patch), ui, clock)) == ui : List<&2, K.Slot>}:
  match bad:
    case Nil{}: L.absurd_ft({Laws.ui_of(K.pressed_session(K.undo_local(Nil{}, e, rest, undone, patch), ui, clock)) == ui : List<&2, K.Slot>}, named)
    case Con{g, gs}: {==}

def reply_top(+ui: List<&2, K.Slot>, +undone: List<&2, K.Entry>, +clock: Nat, +cap: Nat, +i: Nat, +o: K.Origin, +t: Nat, +cs: List<&2, K.Change>, +rest: List<&2, K.Entry>, +f: Nat, +b: K.Value, +a: K.Value, +v: K.Value, +tag: Nat, +supported: {K.mem(S.domain(ui), f) == True{} : Bool}, +recorded: {Laws.change_at(cs, f) == Some{K.Change{f, b, a}} : Maybe<&2, K.Change>}, +replied: {K.value_eq(v, a) == False{} : Bool}) -> {Laws.ui_of(K.play([K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}, K.PressUndo{}], cap, K.Session{ui, K.Stack{K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, undone}, clock})) == Laws.ui_of(K.play([K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}], cap, K.Session{ui, K.Stack{K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, undone}, clock})) : List<&2, K.Slot>}:
  +after = K.set_slot(ui, f, v)
  +touch = touched_reply(cs, after, f, b, a, v, recorded, Ui.set_present(ui, Nil{}, f, v, {==}, supported), replied)
  bad_ui(K.mismatches(cs, after, True{}), K.Entry{i, o, t, K.LocalStep{}, cs}, rest, undone, K.patch_of(cs, True{}), after, 1n+clock, f, Local.mismatch_named(cs, after, True{}, f, touch))

def reply_session(s: K.Session, +cap: Nat, +i: Nat, +o: K.Origin, +t: Nat, +cs: List<&2, K.Change>, +rest: List<&2, K.Entry>, +f: Nat, +b: K.Value, +a: K.Value, +v: K.Value, +tag: Nat, +top: {Laws.done_of(s) == K.Entry{i, o, t, K.LocalStep{}, cs} <> rest : List<&2, K.Entry>}, +supported: {K.mem(S.domain(Laws.ui_of(s)), f) == True{} : Bool}, +recorded: {Laws.change_at(cs, f) == Some{K.Change{f, b, a}} : Maybe<&2, K.Change>}, +replied: {K.value_eq(v, a) == False{} : Bool}) -> {Laws.ui_of(K.play([K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}, K.PressUndo{}], cap, s)) == Laws.ui_of(K.play([K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}], cap, s)) : List<&2, K.Slot>}:
  match s:
    case K.Session{+ui, K.Stack{+done, +undone}, +clock}:
      %Equal.sym(List<&2, K.Entry>, done, K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, top) : {Laws.ui_of(K.play([K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}, K.PressUndo{}], cap, K.Session{ui, K.Stack{_, undone}, clock})) == Laws.ui_of(K.play([K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}], cap, K.Session{ui, K.Stack{done, undone}, clock})) : List<&2, K.Slot>}
      %Equal.sym(List<&2, K.Entry>, done, K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, top) : {Laws.ui_of(K.play([K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}, K.PressUndo{}], cap, K.Session{ui, K.Stack{K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, undone}, clock})) == Laws.ui_of(K.play([K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}], cap, K.Session{ui, K.Stack{_, undone}, clock})) : List<&2, K.Slot>}
      reply_top(ui, undone, clock, cap, i, o, t, cs, rest, f, b, a, v, tag, supported, recorded, replied)
