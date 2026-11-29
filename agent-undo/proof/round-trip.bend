import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./support.bend as S
import ./session-shape.bend as Sh
import ./patches.bend as P

def take_all(es: List<&2, K.Entry>, +cap: Nat, +h: {Nat.is_le(List.length(&2, K.Entry, es), cap) == True{} : Bool}) -> {List.take(&2, K.Entry, es, cap) == es : List<&2, K.Entry>}:
  match es cap:
    case Nil{} 0n: {==}
    case Nil{} 1n+p: {==}
    case Con{+e, +rest} 0n: L.absurd_ft({Nil{} == e <> rest : List<&2, K.Entry>}, h)
    case Con{+e, +rest} 1n+(+p): Equal.cong(List<&2, K.Entry>, List<&2, K.Entry>, x => e <> x, List.take(&2, K.Entry, rest, p), rest, take_all(rest, p, h))

def restore_bad_nil(bad: List<&2, Nat>, +e: K.Entry, +rest: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +patch: List<&2, K.Slot>, +restores: {Laws.is_restore(Laws.outcome_of(K.undo_local(bad, e, rest, undone, patch))) == True{} : Bool}) -> {bad == Nil{} : List<&2, Nat>}:
  match bad:
    case Nil{}: {==}
    case Con{+f, +fs}: L.absurd_ft({f <> fs == Nil{} : List<&2, Nat>}, restores)

def normal_undo(+ui: List<&2, K.Slot>, +undone: List<&2, K.Entry>, +clock: Nat, +cap: Nat, +i: Nat, +o: K.Origin, +t: Nat, +cs: List<&2, K.Change>, +rest: List<&2, K.Entry>, +bad: {K.mismatches(cs, ui, True{}) == Nil{} : List<&2, Nat>}) -> {K.step_session(K.Session{ui, K.Stack{K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, undone}, clock}, K.PressUndo{}, cap) == K.Session{K.apply(K.patch_of(cs, True{}), ui), K.Stack{rest, K.Entry{i, o, t, K.LocalStep{}, cs} <> undone}, clock} : K.Session}:
  %Equal.sym(List<&2, Nat>, K.mismatches(cs, ui, True{}), Nil{}, bad) : {K.pressed_session(K.undo_local(_, K.Entry{i, o, t, K.LocalStep{}, cs}, rest, undone, K.patch_of(cs, True{})), ui, clock) == K.Session{K.apply(K.patch_of(cs, True{}), ui), K.Stack{rest, K.Entry{i, o, t, K.LocalStep{}, cs} <> undone}, clock} : K.Session}
  {==}

def normal_redo(+ui: List<&2, K.Slot>, +undone: List<&2, K.Entry>, +clock: Nat, +cap: Nat, +i: Nat, +o: K.Origin, +t: Nat, +cs: List<&2, K.Change>, +rest: List<&2, K.Entry>, +bad: {K.mismatches(cs, ui, False{}) == Nil{} : List<&2, Nat>}) -> {K.step_session(K.Session{ui, K.Stack{rest, K.Entry{i, o, t, K.LocalStep{}, cs} <> undone}, clock}, K.PressRedo{}, cap) == K.Session{K.apply(K.patch_of(cs, False{}), ui), K.Stack{List.take(&2, K.Entry, K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, cap), undone}, clock} : K.Session}:
  %Equal.sym(List<&2, Nat>, K.mismatches(cs, ui, False{}), Nil{}, bad) : {K.pressed_session(K.redo_local(_, cap, K.Entry{i, o, t, K.LocalStep{}, cs}, rest, undone, K.patch_of(cs, False{})), ui, clock) == K.Session{K.apply(K.patch_of(cs, False{}), ui), K.Stack{List.take(&2, K.Entry, K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, cap), undone}, clock} : K.Session}
  {==}

def top(+ui: List<&2, K.Slot>, +undone: List<&2, K.Entry>, +clock: Nat, +cap: Nat, +i: Nat, +o: K.Origin, +t: Nat, +cs: List<&2, K.Change>, +rest: List<&2, K.Entry>, +base: List<&2, Nat>, +hdomain: {S.domain(ui) == base : List<&2, Nat>}, +hs: {S.changes(cs, base) == True{} : Bool}, +hu: {Laws.distinct(Laws.change_names(cs)) == True{} : Bool}, +hb: {Nat.is_le(1n+List.length(&2, K.Entry, rest), cap) == True{} : Bool}, +bad: {K.mismatches(cs, ui, True{}) == Nil{} : List<&2, Nat>}) -> {K.play([K.PressUndo{}, K.PressRedo{}], cap, K.Session{ui, K.Stack{K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, undone}, clock}) == K.Session{ui, K.Stack{K.Entry{i, o, t, K.LocalStep{}, cs} <> rest, undone}, clock} : K.Session}:
  +e = {K.Entry{i, o, t, K.LocalStep{}, cs} : K.Entry}
  +s = {K.Session{ui, K.Stack{e <> rest, undone}, clock} : K.Session}
  +before = K.apply(K.patch_of(cs, True{}), ui)
  +after = K.apply(K.patch_of(cs, False{}), before)
  +smid = {K.Session{before, K.Stack{rest, e <> undone}, clock} : K.Session}
  +snext = {K.Session{after, K.Stack{List.take(&2, K.Entry, e <> rest, cap), undone}, clock} : K.Session}
  +u = normal_undo(ui, undone, clock, cap, i, o, t, cs, rest, bad)
  +r = normal_redo(before, undone, clock, cap, i, o, t, cs, rest, P.restored(cs, ui, base, True{}, hdomain, hs, hu))
  +both = Equal.trans(K.Session, K.play([K.PressUndo{}, K.PressRedo{}], cap, s), K.step_session(smid, K.PressRedo{}, cap), snext, Equal.cong(K.Session, K.Session, x => K.step_session(x, K.PressRedo{}, cap), K.step_session(s, K.PressUndo{}, cap), smid, u), r)
  +ui_back = Equal.trans(List<&2, K.Slot>, after, K.apply(K.patch_of(cs, False{}), ui), ui, P.dominates(cs, ui, True{}, False{}, hu), P.apply_equal(K.patch_of(cs, False{}), ui, P.expected_patch(cs, ui, True{}, P.mismatch_hold(cs, ui, True{}, bad))))
  %Equal.sym(K.Session, K.play([K.PressUndo{}, K.PressRedo{}], cap, s), snext, both) : {_ == s : K.Session}
  %Equal.sym(List<&2, K.Slot>, after, ui, ui_back) : {K.Session{_, K.Stack{List.take(&2, K.Entry, e <> rest, cap), undone}, clock} == s : K.Session}
  %Equal.sym(List<&2, K.Entry>, List.take(&2, K.Entry, e <> rest, cap), e <> rest, take_all(e <> rest, cap, hb)) : {K.Session{ui, K.Stack{_, undone}, clock} == s : K.Session}
  {==}

def session(s: K.Session, +cap: Nat, +base: List<&2, Nat>, +hdomain: {S.domain(Laws.ui_of(s)) == base : List<&2, Nat>}, +hshape: {Sh.stack(Laws.session_stack(s), base) == True{} : Bool}, +hbound: {Nat.is_le(List.length(&2, K.Entry, Laws.done_of(s)), cap) == True{} : Bool}, +restores: {Laws.is_restore(Laws.outcome_of(K.undo(Laws.session_stack(s), Laws.ui_of(s)))) == True{} : Bool}) -> {K.play([K.PressUndo{}, K.PressRedo{}], cap, s) == s : K.Session}:
  match s:
    case K.Session{+ui, K.Stack{done, +undone}, +clock}:
      match done:
        case Nil{}: L.absurd_ft({K.play([K.PressUndo{}, K.PressRedo{}], cap, K.Session{ui, K.Stack{Nil{}, undone}, clock}) == K.Session{ui, K.Stack{Nil{}, undone}, clock} : K.Session}, restores)
        case Con{K.Entry{+i, +o, +t, kind, +cs}, +rest}:
          match kind:
            case K.BarrierStep{}: L.absurd_ft({K.play([K.PressUndo{}, K.PressRedo{}], cap, K.Session{ui, K.Stack{K.Entry{i, o, t, K.BarrierStep{}, cs} <> rest, undone}, clock}) == K.Session{ui, K.Stack{K.Entry{i, o, t, K.BarrierStep{}, cs} <> rest, undone}, clock} : K.Session}, restores)
            case K.LocalStep{}:
              +e = {K.Entry{i, o, t, K.LocalStep{}, cs} : K.Entry}
              +hd = L.and_l(Sh.entries(e <> rest, base), Sh.entries(undone, base), hshape)
              +he = L.and_l(Sh.entry(e, base), Sh.entries(rest, base), hd)
              +hs = L.and_l(S.changes(cs, base), Laws.distinct(Laws.change_names(cs)), he)
              +hu = L.and_r(S.changes(cs, base), Laws.distinct(Laws.change_names(cs)), he)
              top(ui, undone, clock, cap, i, o, t, cs, rest, base, hdomain, hs, hu, hbound, restore_bad_nil(K.mismatches(cs, ui, True{}), e, rest, undone, K.patch_of(cs, True{}), restores))
