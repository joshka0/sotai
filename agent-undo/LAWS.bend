import Base
import ./Kernel.bend as K

# Candidate claims from agent-undo/INTENT.md. Intentionally open; no proofs.
# Reading and rule map: LAWS-READING.md.

# ---------------------------------------------------------------------------
# Vocabulary of the claims (stated here, not taken from the kernel's internals)

def is_actor(o: K.Origin) -> Bool:
  match o:
    case K.Person{}: True{}
    case K.Agent{}: True{}
    case K.System{}: False{}

def holds_in(slots: List<&2, K.Slot>, +x: List<&2, K.Slot>, +y: List<&2, K.Slot>) -> Bool:
  match slots:
    case Nil{}: True{}
    case Con{K.Slot{+f, v}, rest}: K.value_eq(K.lookup(x, f), K.lookup(y, f)) && holds_in(rest, x, y)

# Every field of either state has the same value in both.
def same_values(+b: List<&2, K.Slot>, +a: List<&2, K.Slot>) -> Bool:
  holds_in(b, b, a) && holds_in(a, b, a)

def change_at(changes: List<&2, K.Change>, +f: Nat) -> Maybe<&2, K.Change>:
  match changes:
    case Nil{}: None{}
    case Con{K.Change{+g, +b, +a}, rest}:
      Bool.pick(Unit -> Maybe<&2, K.Change>, Nat.is_eq(f, g), u => Some{K.Change{g, b, a}}, u => change_at(rest, f))(Unit{})

def count_field(changes: List<&2, K.Change>, +f: Nat) -> Nat:
  match changes:
    case Nil{}: 0n
    case Con{K.Change{g, b, a}, rest}:
      +n = count_field(rest, f)
      Bool.pick(Nat, Nat.is_eq(f, g), 1n+n, n)

# What a step should record for field f: nothing, or its value before and after.
def expected_change(+f: Nat, +b: List<&2, K.Slot>, +a: List<&2, K.Slot>) -> Maybe<&2, K.Change>:
  Bool.pick(Maybe<&2, K.Change>, K.value_eq(K.lookup(b, f), K.lookup(a, f)), None{}, Some{K.Change{f, K.lookup(b, f), K.lookup(a, f)}})

# Every recorded field holds its `after` (when `backwards`) or its `before`.
def all_hold(changes: List<&2, K.Change>, +current: List<&2, K.Slot>, +backwards: Bool) -> Bool:
  match changes:
    case Nil{}: True{}
    case Con{K.Change{+f, b, a}, rest}:
      K.value_eq(K.lookup(current, f), Bool.pick(K.Value, backwards, a, b)) && all_hold(rest, current, backwards)

def touched_at(c: Maybe<&2, K.Change>, +current: List<&2, K.Slot>, +backwards: Bool) -> Bool:
  match c:
    case None{}: False{}
    case Some{K.Change{+f, b, a}}: Bool.not(K.value_eq(K.lookup(current, f), Bool.pick(K.Value, backwards, a, b)))

# Field f was recorded, and its current value is not the expected side.
def touched(+changes: List<&2, K.Change>, +f: Nat, +current: List<&2, K.Slot>, +backwards: Bool) -> Bool:
  touched_at(change_at(changes, f), current, backwards)

# The values to put back: `before` when `backwards`, else `after`.
def side_patch(changes: List<&2, K.Change>, +backwards: Bool) -> List<&2, K.Slot>:
  match changes:
    case Nil{}: Nil{}
    case Con{K.Change{f, b, a}, rest}: K.Slot{f, Bool.pick(K.Value, backwards, b, a)} <> side_patch(rest, backwards)

def stack_of(p: K.Pressed) -> K.Stack:
  match p:
    case K.Pressed{s, o}: s

def outcome_of(p: K.Pressed) -> K.Outcome:
  match p:
    case K.Pressed{s, o}: o

def is_restore(o: K.Outcome) -> Bool:
  match o:
    case K.Restore{e, p}: True{}
    case _: False{}

def conflict_has(o: K.Outcome, +f: Nat) -> Bool:
  match o:
    case K.Conflict{e, fs}: K.mem(fs, f)
    case _: False{}

def any_origin(entries: List<&2, K.Entry>, +o: K.Origin) -> Bool:
  match entries:
    case Nil{}: False{}
    case Con{K.Entry{i, eo, t, k, cs}, rest}: K.origin_eq(eo, o) || any_origin(rest, o)

def without(entries: List<&2, K.Entry>, +o: K.Origin) -> List<&2, K.Entry>:
  match entries:
    case Nil{}: Nil{}
    case Con{K.Entry{+i, +eo, +t, +k, +cs}, +rest}:
      Bool.pick(Unit -> List<&2, K.Entry>, K.origin_eq(eo, o), u => without(rest, o), u => K.Entry{i, eo, t, k, cs} <> without(rest, o))(Unit{})

def kind_is(k: K.EntryKind, +local: Bool) -> Bool:
  match k:
    case K.LocalStep{}: local
    case K.BarrierStep{}: Bool.not(local)

def count(entries: List<&2, K.Entry>, +o: K.Origin, +local: Bool) -> Nat:
  match entries:
    case Nil{}: 0n
    case Con{K.Entry{i, eo, t, k, cs}, rest}:
      +n = count(rest, o, local)
      Bool.pick(Nat, K.origin_eq(eo, o) && kind_is(k, local), 1n+n, n)

def origin_stack(r: K.OriginUndo) -> K.Stack:
  match r:
    case K.OriginUndo{s, p, n, k, sk}: s

def origin_counts(r: K.OriginUndo) -> Nat & Nat:
  match r:
    case K.OriginUndo{s, p, n, k, sk}: (n, k)

def origin_skipped(r: K.OriginUndo) -> List<&2, Nat>:
  match r:
    case K.OriginUndo{s, p, n, k, sk}: sk

# One screen, after a log of events from a start state.
def run(+cap: Nat, +ui0: List<&2, K.Slot>, +events: List<&2, K.Op>) -> K.Session:
  K.play(events, cap, K.start(ui0))

def run_then(+cap: Nat, +ui0: List<&2, K.Slot>, +events: List<&2, K.Op>, +more: List<&2, K.Op>) -> K.Session:
  K.play(List.append(&2, K.Op, events, more), cap, K.start(ui0))

def ui_of(s: K.Session) -> List<&2, K.Slot>:
  match s:
    case K.Session{ui, st, c}: ui

def session_stack(s: K.Session) -> K.Stack:
  match s:
    case K.Session{ui, st, c}: st

def done_of(s: K.Session) -> List<&2, K.Entry>:
  match s:
    case K.Session{ui, K.Stack{d, u}, c}: d

# The origin of the newest entry in `done` that changed field f.
def newest_changer(entries: List<&2, K.Entry>, +f: Nat) -> Maybe<&2, K.Origin>:
  match entries:
    case Nil{}: None{}
    case Con{K.Entry{i, +eo, t, k, +cs}, rest}:
      Bool.pick(Unit -> Maybe<&2, K.Origin>, Maybe.is_some(&2, K.Change, change_at(cs, f)), u => Some{eo}, u => newest_changer(rest, f))(Unit{})

def changer_match(m: Maybe<&2, K.Origin>, +o: K.Origin) -> Bool:
  match m:
    case None{}: False{}
    case Some{x}: K.origin_eq(x, o)

def changer_is(+entries: List<&2, K.Entry>, +f: Nat, +o: K.Origin) -> Bool:
  changer_match(newest_changer(entries, f), o)

def after_or(c: Maybe<&2, K.Change>, older: Maybe<&2, K.Value>) -> Maybe<&2, K.Value>:
  match c:
    case None{}: older
    case Some{K.Change{f, b, a}}: Some{a}

# The `after` of the newest entry in `done` that changed field f, if any.
def newest_after(entries: List<&2, K.Entry>, +f: Nat) -> Maybe<&2, K.Value>:
  match entries:
    case Nil{}: None{}
    case Con{K.Entry{i, eo, t, k, cs}, rest}: after_or(change_at(cs, f), newest_after(rest, f))

def holds_value(m: Maybe<&2, K.Value>, +v: K.Value) -> Bool:
  match m:
    case None{}: False{}
    case Some{a}: K.value_eq(a, v)

# Some entry in `done` changed f, and the newest one left it at v.
def is_newest_after(+entries: List<&2, K.Entry>, +f: Nat, +v: K.Value) -> Bool:
  holds_value(newest_after(entries, f), v)

# Whether `after` joins the run whose oldest `before` so far is `acc` (none yet:
# any `after` joins).
def joins(acc: Maybe<&2, K.Value>, +after: K.Value) -> Bool:
  match acc:
    case None{}: True{}
    case Some{b}: K.value_eq(after, b)

# An entry that did not change f passes; one that did continues the run only
# if it is of origin o and its `after` is the run's oldest `before`.
def run_goes_on(c: Maybe<&2, K.Change>, +eo: K.Origin, +o: K.Origin, +acc: Maybe<&2, K.Value>) -> Bool:
  match c:
    case None{}: True{}
    case Some{K.Change{f, b, a}}: K.origin_eq(eo, o) && joins(acc, a)

def run_acc(c: Maybe<&2, K.Change>, +acc: Maybe<&2, K.Value>) -> Maybe<&2, K.Value>:
  match c:
    case None{}: acc
    case Some{K.Change{f, b, a}}: Some{b}

# Walking `done` newest first over the entries that changed f: the `before` of
# the oldest entry of the run of origin o. The run ends at an entry of another
# origin, or at one whose `after` differs from the `before` of the next newer
# entry of the run (a data reply in between, decided Q8).
def run_before_go(entries: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +acc: Maybe<&2, K.Value>) -> Maybe<&2, K.Value>:
  match entries:
    case Nil{}: acc
    case Con{K.Entry{i, +eo, t, k, +cs}, +rest}:
      Bool.pick(Unit -> Maybe<&2, K.Value>, run_goes_on(change_at(cs, f), eo, o, acc),
        u => run_before_go(rest, o, f, run_acc(change_at(cs, f), acc)),
        u => acc)(Unit{})

def run_before(+entries: List<&2, K.Entry>, +o: K.Origin, +f: Nat) -> Maybe<&2, K.Value>:
  run_before_go(entries, o, f, None{})

def in_set(v: K.Value, +m: Nat) -> Bool:
  K.mem(K.members(v), m)

def in_before(c: Maybe<&2, K.Change>, +m: Nat) -> Bool:
  match c:
    case None{}: False{}
    case Some{K.Change{f, b, a}}: in_set(b, m)

def in_after(c: Maybe<&2, K.Change>, +m: Nat) -> Bool:
  match c:
    case None{}: False{}
    case Some{K.Change{f, b, a}}: in_set(a, m)

# The entry moved member m of set field f in or out.
def toggles(+cs: List<&2, K.Change>, +f: Nat, +m: Nat) -> Bool:
  Bool.not(K.bool_eq(in_before(change_at(cs, f), m), in_after(change_at(cs, f), m)))

def newest_toggler(entries: List<&2, K.Entry>, +f: Nat, +m: Nat) -> Maybe<&2, K.Origin>:
  match entries:
    case Nil{}: None{}
    case Con{K.Entry{i, +eo, t, k, +cs}, rest}:
      Bool.pick(Unit -> Maybe<&2, K.Origin>, toggles(cs, f, m), u => Some{eo}, u => newest_toggler(rest, f, m))(Unit{})

def toggler_is(+entries: List<&2, K.Entry>, +f: Nat, +m: Nat, +o: K.Origin) -> Bool:
  changer_match(newest_toggler(entries, f, m), o)

# Whether the newest entry that moved m left it in the set.
def toggler_after(entries: List<&2, K.Entry>, +f: Nat, +m: Nat) -> Bool:
  match entries:
    case Nil{}: False{}
    case Con{K.Entry{i, eo, t, k, +cs}, rest}:
      Bool.pick(Unit -> Bool, toggles(cs, f, m), u => in_after(change_at(cs, f), m), u => toggler_after(rest, f, m))(Unit{})

def joins_member(acc: Maybe<&2, Bool>, +after: Bool) -> Bool:
  match acc:
    case None{}: True{}
    case Some{b}: K.bool_eq(after, b)

# As run_before_go, for the membership of m: the run ends at an entry of
# another origin, or where a data reply moved m in between (decided Q8).
def member_before_go(entries: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat, +acc: Maybe<&2, Bool>) -> Maybe<&2, Bool>:
  match entries:
    case Nil{}: acc
    case Con{K.Entry{i, +eo, t, k, +cs}, +rest}:
      Bool.pick(Unit -> Maybe<&2, Bool>, Bool.not(toggles(cs, f, m)),
        u => member_before_go(rest, o, f, m, acc),
        u => Bool.pick(Unit -> Maybe<&2, Bool>, K.origin_eq(eo, o) && joins_member(acc, in_after(change_at(cs, f), m)), v => member_before_go(rest, o, f, m, Some{in_before(change_at(cs, f), m)}), v => acc)(Unit{}))(Unit{})

def member_before(+entries: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat) -> Maybe<&2, Bool>:
  member_before_go(entries, o, f, m, None{})

def distinct(xs: List<&2, Nat>) -> Bool:
  match xs:
    case Nil{}: True{}
    case Con{+x, +rest}: Bool.not(K.mem(rest, x)) && distinct(rest)

def change_names(changes: List<&2, K.Change>) -> List<&2, Nat>:
  match changes:
    case Nil{}: Nil{}
    case Con{K.Change{f, b, a}, rest}: f <> change_names(rest)

def set_value_ok(v: K.Value) -> Bool:
  match v:
    case K.Arr{ms}: distinct(ms)
    case _: False{}

def slots_ok(slots: List<&2, K.Slot>, +sets: List<&2, Nat>) -> Bool:
  match slots:
    case Nil{}: True{}
    case Con{K.Slot{f, v}, rest}: Bool.pick(Bool, K.mem(sets, f), set_value_ok(v), True{}) && slots_ok(rest, sets)

def ops_ok(events: List<&2, K.Op>, +sets: List<&2, Nat>) -> Bool:
  match events:
    case Nil{}: True{}
    case Con{ev, rest}:
      match ev:
        case K.Act{o, t, edits, fx}: slots_ok(edits, sets) && ops_ok(rest, sets)
        case _: ops_ok(rest, sets)

# Every value written to a field named in `sets` is an array of distinct strings.
def sets_ok(+sets: List<&2, Nat>, +ui0: List<&2, K.Slot>, +events: List<&2, K.Op>) -> Bool:
  slots_ok(ui0, sets) && ops_ok(events, sets)

def keep_in(xs: List<&2, Nat>, +ys: List<&2, Nat>) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case Con{+x, +rest}: Bool.pick(List<&2, Nat>, K.mem(ys, x), x <> keep_in(rest, ys), keep_in(rest, ys))

def not_in(xs: List<&2, Nat>, +ys: List<&2, Nat>) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case Con{+x, +rest}: Bool.pick(List<&2, Nat>, K.mem(ys, x), not_in(rest, ys), x <> not_in(rest, ys))

# `next` is `now` less some members, in their order, then new members at the end,
# with no duplicates.
def names_in(c: Maybe<&2, K.Change>) -> List<&2, Nat>:
  match c:
    case None{}: Nil{}
    case Some{K.Change{f, b, a}}: List.append(&2, Nat, K.members(b), K.members(a))

# Every member that some change of set field f names, before or after.
def named_members(entries: List<&2, K.Entry>, +f: Nat) -> List<&2, Nat>:
  match entries:
    case Nil{}: Nil{}
    case Con{K.Entry{i, eo, t, k, +cs}, rest}: List.append(&2, Nat, names_in(change_at(cs, f)), named_members(rest, f))

# Some member in `ms` was last moved by origin o, and its membership in `now`
# is not what that move left.
def some_member_skips(ms: List<&2, Nat>, +entries: List<&2, K.Entry>, +f: Nat, +o: K.Origin, +now: K.Value) -> Bool:
  match ms:
    case Nil{}: False{}
    case Con{+m, rest}:
      (toggler_is(entries, f, m, o) && Bool.not(K.bool_eq(in_set(now, m), toggler_after(entries, f, m)))) || some_member_skips(rest, entries, f, o, now)

def ordered_merge(+now: List<&2, Nat>, +next: List<&2, Nat>) -> Bool:
  K.nats_eq(next, List.append(&2, Nat, keep_in(now, next), not_in(next, now))) && distinct(next)

# Several screens.
def wrun(+cap: Nat, +screens: List<&2, K.Screen>, +events: List<&2, K.WOp>) -> K.World:
  K.play_world(events, cap, K.fresh_world(screens))

def wrun_then(+cap: Nat, +screens: List<&2, K.Screen>, +events: List<&2, K.WOp>, +more: List<&2, K.WOp>) -> K.World:
  K.play_world(List.append(&2, K.WOp, events, more), cap, K.fresh_world(screens))

# The indexes of the items of screen k, newest first.
def items_of(items: List<&2, K.Item>, +k: Nat) -> List<&2, Nat>:
  match items:
    case Nil{}: Nil{}
    case Con{K.Item{s, +i}, +rest}: Bool.pick(List<&2, Nat>, Nat.is_eq(s, k), i <> items_of(rest, k), items_of(rest, k))

def entry_indexes(entries: List<&2, K.Entry>) -> List<&2, Nat>:
  match entries:
    case Nil{}: Nil{}
    case Con{K.Entry{i, o, t, k, cs}, rest}: i <> entry_indexes(rest)

def found_indexes(s: Maybe<&2, K.Screen>, +want_done: Bool) -> List<&2, Nat>:
  match s:
    case None{}: Nil{}
    case Some{K.Screen{k, ui, K.Stack{d, u}}}: entry_indexes(Bool.pick(List<&2, K.Entry>, want_done, d, u))

# The indexes of screen k's done (or undone) stack, newest first; none if absent.
def stack_indexes(+w: K.World, +k: Nat, +want_done: Bool) -> List<&2, Nat>:
  found_indexes(K.screen_get(K.screens_of(w), k), want_done)

def is_sublist(xs: List<&2, K.Item>, ys: List<&2, K.Item>) -> Bool:
  match xs ys:
    case Nil{} ys2: True{}
    case Con{+x, +xt} Con{+y, +yt}:
      Bool.pick(Unit -> Bool, K.item_eq(x, y), u => is_sublist(xt, yt), u => is_sublist(Con{x, xt}, yt))(Unit{})
    case _ _: False{}

# A person's or agent's step that changes a field or starts a server effect.
def has_item(items: List<&2, K.Item>, +x: K.Item) -> Bool:
  match items:
    case Nil{}: False{}
    case Con{y, rest}: K.item_eq(y, x) || has_item(rest, x)

# `after` is `before` less some items, in their order, with at most one item
# that `before` did not hold, put on top.
def fresh_on_top(after: List<&2, K.Item>, +before: List<&2, K.Item>) -> Bool:
  match after:
    case Nil{}: True{}
    case Con{+x, +rest}: Bool.not(has_item(before, x)) && is_sublist(rest, before)

def keeps_time_order(+before: List<&2, K.Item>, +after: List<&2, K.Item>) -> Bool:
  is_sublist(after, before) || fresh_on_top(after, before)

def records(+ui: List<&2, K.Slot>, +o: K.Origin, +edits: List<&2, K.Slot>, +fx: List<&2, Nat>) -> Bool:
  is_actor(o) && (Bool.not(List.is_empty(&2, Nat, fx)) || Bool.not(same_values(ui, K.apply(edits, ui))))

# ---------------------------------------------------------------------------
# observeStep (rules 1-3)

law system_step_is_ignored:
  for +cap: Nat
  for +s: K.Stack
  for +i: Nat
  for +t: Nat
  for +b: List<&2, K.Slot>
  for +a: List<&2, K.Slot>
  for +fx: List<&2, Nat>
  {K.observe_step(cap, s, K.Step{i, K.System{}, t, b, a, fx}) == s : K.Stack}

law quiet_step_is_ignored:
  for +cap: Nat
  for +s: K.Stack
  for +i: Nat
  for +o: K.Origin
  for +t: Nat
  for +b: List<&2, K.Slot>
  for +a: List<&2, K.Slot>
  for actor: {is_actor(o) == True{} : Bool}
  for quiet: {same_values(b, a) == True{} : Bool}
  {K.observe_step(cap, s, K.Step{i, o, t, b, a, Nil{}}) == s : K.Stack}

law effect_step_pushes_barrier:
  for +cap: Nat
  for +done: List<&2, K.Entry>
  for +undone: List<&2, K.Entry>
  for +i: Nat
  for +o: K.Origin
  for +t: Nat
  for +b: List<&2, K.Slot>
  for +a: List<&2, K.Slot>
  for +x: Nat
  for +xs: List<&2, Nat>
  for actor: {is_actor(o) == True{} : Bool}
  {K.observe_step(cap, K.Stack{done, undone}, K.Step{i, o, t, b, a, Con{x, xs}}) == K.Stack{List.take(&2, K.Entry, Con{K.Entry{i, o, t, K.BarrierStep{}, Nil{}}, done}, cap), Nil{}} : K.Stack}

law changing_step_pushes_local:
  for +cap: Nat
  for +done: List<&2, K.Entry>
  for +undone: List<&2, K.Entry>
  for +i: Nat
  for +o: K.Origin
  for +t: Nat
  for +b: List<&2, K.Slot>
  for +a: List<&2, K.Slot>
  for +g: Nat
  for actor: {is_actor(o) == True{} : Bool}
  for changed: {K.value_eq(K.lookup(b, g), K.lookup(a, g)) == False{} : Bool}
  {K.observe_step(cap, K.Stack{done, undone}, K.Step{i, o, t, b, a, Nil{}}) == K.Stack{List.take(&2, K.Entry, Con{K.Entry{i, o, t, K.LocalStep{}, K.diff(b, a)}, done}, cap), Nil{}} : K.Stack}

law diff_records_each_field:
  for +b: List<&2, K.Slot>
  for +a: List<&2, K.Slot>
  for +f: Nat
  {change_at(K.diff(b, a), f) == expected_change(f, b, a) : Maybe<&2, K.Change>}

law diff_names_each_field_once:
  for +b: List<&2, K.Slot>
  for +a: List<&2, K.Slot>
  for +f: Nat
  {Nat.is_le(count_field(K.diff(b, a), f), 1n) == True{} : Bool}

# ---------------------------------------------------------------------------
# undo and redo (rules 4-5)

law undo_on_empty_does_nothing:
  for +undone: List<&2, K.Entry>
  for +cur: List<&2, K.Slot>
  {K.undo(K.Stack{Nil{}, undone}, cur) == K.Pressed{K.Stack{Nil{}, undone}, K.Nothing{}} : K.Pressed}

law undo_barrier_drops_entry:
  for +i: Nat
  for +o: K.Origin
  for +t: Nat
  for +cs: List<&2, K.Change>
  for +rest: List<&2, K.Entry>
  for +undone: List<&2, K.Entry>
  for +cur: List<&2, K.Slot>
  {K.undo(K.Stack{Con{K.Entry{i, o, t, K.BarrierStep{}, cs}, rest}, undone}, cur) == K.Pressed{K.Stack{rest, undone}, K.Barrier{K.Entry{i, o, t, K.BarrierStep{}, cs}}} : K.Pressed}

law undo_untouched_restores:
  for +i: Nat
  for +o: K.Origin
  for +t: Nat
  for +cs: List<&2, K.Change>
  for +rest: List<&2, K.Entry>
  for +undone: List<&2, K.Entry>
  for +cur: List<&2, K.Slot>
  for untouched: {all_hold(cs, cur, True{}) == True{} : Bool}
  {K.undo(K.Stack{Con{K.Entry{i, o, t, K.LocalStep{}, cs}, rest}, undone}, cur) == K.Pressed{K.Stack{rest, Con{K.Entry{i, o, t, K.LocalStep{}, cs}, undone}}, K.Restore{K.Entry{i, o, t, K.LocalStep{}, cs}, side_patch(cs, True{})}} : K.Pressed}

law undo_touched_drops_entry:
  for +i: Nat
  for +o: K.Origin
  for +t: Nat
  for +cs: List<&2, K.Change>
  for +rest: List<&2, K.Entry>
  for +undone: List<&2, K.Entry>
  for +cur: List<&2, K.Slot>
  for +f: Nat
  for moved: {touched(cs, f, cur, True{}) == True{} : Bool}
  {stack_of(K.undo(K.Stack{Con{K.Entry{i, o, t, K.LocalStep{}, cs}, rest}, undone}, cur)) == K.Stack{rest, undone} : K.Stack}

law undo_touched_names_field:
  for +i: Nat
  for +o: K.Origin
  for +t: Nat
  for +cs: List<&2, K.Change>
  for +rest: List<&2, K.Entry>
  for +undone: List<&2, K.Entry>
  for +cur: List<&2, K.Slot>
  for +f: Nat
  for moved: {touched(cs, f, cur, True{}) == True{} : Bool}
  {conflict_has(outcome_of(K.undo(K.Stack{Con{K.Entry{i, o, t, K.LocalStep{}, cs}, rest}, undone}, cur)), f) == True{} : Bool}

law undo_conflict_names_only_touched_fields:
  for +i: Nat
  for +o: K.Origin
  for +t: Nat
  for +k: K.EntryKind
  for +cs: List<&2, K.Change>
  for +rest: List<&2, K.Entry>
  for +undone: List<&2, K.Entry>
  for +cur: List<&2, K.Slot>
  for +f: Nat
  for once: {distinct(change_names(cs)) == True{} : Bool}
  for named: {conflict_has(outcome_of(K.undo(K.Stack{Con{K.Entry{i, o, t, k, cs}, rest}, undone}, cur)), f) == True{} : Bool}
  {touched(cs, f, cur, True{}) == True{} : Bool}

law redo_on_empty_does_nothing:
  for +cap: Nat
  for +done: List<&2, K.Entry>
  for +cur: List<&2, K.Slot>
  {K.redo(cap, K.Stack{done, Nil{}}, cur) == K.Pressed{K.Stack{done, Nil{}}, K.Nothing{}} : K.Pressed}

law redo_untouched_restores:
  for +cap: Nat
  for +i: Nat
  for +o: K.Origin
  for +t: Nat
  for +cs: List<&2, K.Change>
  for +done: List<&2, K.Entry>
  for +rest: List<&2, K.Entry>
  for +cur: List<&2, K.Slot>
  for untouched: {all_hold(cs, cur, False{}) == True{} : Bool}
  {K.redo(cap, K.Stack{done, Con{K.Entry{i, o, t, K.LocalStep{}, cs}, rest}}, cur) == K.Pressed{K.Stack{List.take(&2, K.Entry, Con{K.Entry{i, o, t, K.LocalStep{}, cs}, done}, cap), rest}, K.Restore{K.Entry{i, o, t, K.LocalStep{}, cs}, side_patch(cs, False{})}} : K.Pressed}

law redo_touched_drops_entry:
  for +cap: Nat
  for +i: Nat
  for +o: K.Origin
  for +t: Nat
  for +cs: List<&2, K.Change>
  for +done: List<&2, K.Entry>
  for +rest: List<&2, K.Entry>
  for +cur: List<&2, K.Slot>
  for +f: Nat
  for moved: {touched(cs, f, cur, False{}) == True{} : Bool}
  {stack_of(K.redo(cap, K.Stack{done, Con{K.Entry{i, o, t, K.LocalStep{}, cs}, rest}}, cur)) == K.Stack{done, rest} : K.Stack}

law redo_touched_names_field:
  for +cap: Nat
  for +i: Nat
  for +o: K.Origin
  for +t: Nat
  for +cs: List<&2, K.Change>
  for +done: List<&2, K.Entry>
  for +rest: List<&2, K.Entry>
  for +cur: List<&2, K.Slot>
  for +f: Nat
  for moved: {touched(cs, f, cur, False{}) == True{} : Bool}
  {conflict_has(outcome_of(K.redo(cap, K.Stack{done, Con{K.Entry{i, o, t, K.LocalStep{}, cs}, rest}}, cur)), f) == True{} : Bool}

law redo_conflict_names_only_touched_fields:
  for +cap: Nat
  for +i: Nat
  for +o: K.Origin
  for +t: Nat
  for +k: K.EntryKind
  for +cs: List<&2, K.Change>
  for +done: List<&2, K.Entry>
  for +rest: List<&2, K.Entry>
  for +cur: List<&2, K.Slot>
  for +f: Nat
  for once: {distinct(change_names(cs)) == True{} : Bool}
  for named: {conflict_has(outcome_of(K.redo(cap, K.Stack{done, Con{K.Entry{i, o, t, k, cs}, rest}}, cur)), f) == True{} : Bool}
  {touched(cs, f, cur, False{}) == True{} : Bool}

# ---------------------------------------------------------------------------
# One screen over a log (rules 3-5; never: restore over a data reply)

law session_done_within_cap:
  for +cap: Nat
  for +ui0: List<&2, K.Slot>
  for +events: List<&2, K.Op>
  {Nat.is_le(List.length(&2, K.Entry, done_of(run(cap, ui0, events))), cap) == True{} : Bool}

law undo_redo_round_trip:
  for +cap: Nat
  for +ui0: List<&2, K.Slot>
  for +events: List<&2, K.Op>
  for restores: {is_restore(outcome_of(K.undo(session_stack(run(cap, ui0, events)), ui_of(run(cap, ui0, events))))) == True{} : Bool}
  {run_then(cap, ui0, events, [K.PressUndo{}, K.PressRedo{}]) == run(cap, ui0, events) : K.Session}

law data_reply_blocks_restore:
  for +cap: Nat
  for +ui0: List<&2, K.Slot>
  for +events: List<&2, K.Op>
  for +i: Nat
  for +o: K.Origin
  for +t: Nat
  for +cs: List<&2, K.Change>
  for +rest: List<&2, K.Entry>
  for +f: Nat
  for +b: K.Value
  for +a: K.Value
  for +v: K.Value
  for +tag: Nat
  for top: {done_of(run(cap, ui0, events)) == Con{K.Entry{i, o, t, K.LocalStep{}, cs}, rest} : List<&2, K.Entry>}
  for recorded: {change_at(cs, f) == Some{K.Change{f, b, a}} : Maybe<&2, K.Change>}
  for replied: {K.value_eq(v, a) == False{} : Bool}
  {ui_of(run_then(cap, ui0, events, [K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}, K.PressUndo{}])) == ui_of(run_then(cap, ui0, events, [K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}])) : List<&2, K.Slot>}

# ---------------------------------------------------------------------------
# undoOrigin (rule 6; never: the wrong origin's change reverted or kept)

law origin_absent_changes_nothing:
  for +done: List<&2, K.Entry>
  for +undone: List<&2, K.Entry>
  for +o: K.Origin
  for +cur: List<&2, K.Slot>
  for +sets: List<&2, Nat>
  for absent: {any_origin(done, o) == False{} : Bool}
  {K.undo_origin(K.Stack{done, undone}, o, cur, sets) == K.OriginUndo{K.Stack{done, undone}, None{}, 0n, 0n, Nil{}} : K.OriginUndo}

law origin_removes_its_entries:
  for +done: List<&2, K.Entry>
  for +undone: List<&2, K.Entry>
  for +o: K.Origin
  for +cur: List<&2, K.Slot>
  for +sets: List<&2, Nat>
  for present: {any_origin(done, o) == True{} : Bool}
  {origin_stack(K.undo_origin(K.Stack{done, undone}, o, cur, sets)) == K.Stack{without(done, o), Nil{}} : K.Stack}

law origin_counts_removed_entries:
  for +done: List<&2, K.Entry>
  for +undone: List<&2, K.Entry>
  for +o: K.Origin
  for +cur: List<&2, K.Slot>
  for +sets: List<&2, Nat>
  {origin_counts(K.undo_origin(K.Stack{done, undone}, o, cur, sets)) == (count(done, o, True{}), count(done, o, False{})) : Nat & Nat}

law origin_reverts_own_field:
  for +cap: Nat
  for +ui0: List<&2, K.Slot>
  for +events: List<&2, K.Op>
  for +o: K.Origin
  for +sets: List<&2, Nat>
  for +f: Nat
  for whole: {K.mem(sets, f) == False{} : Bool}
  for owned: {changer_is(done_of(run(cap, ui0, events)), f, o) == True{} : Bool}
  for still: {is_newest_after(done_of(run(cap, ui0, events)), f, K.lookup(ui_of(run(cap, ui0, events)), f)) == True{} : Bool}
  {Some{K.lookup(ui_of(run_then(cap, ui0, events, [K.UndoBy{o, sets}])), f)} == run_before(done_of(run(cap, ui0, events)), o, f) : Maybe<&2, K.Value>}

law origin_keeps_field_it_does_not_own:
  for +cap: Nat
  for +ui0: List<&2, K.Slot>
  for +events: List<&2, K.Op>
  for +o: K.Origin
  for +sets: List<&2, Nat>
  for +f: Nat
  for whole: {K.mem(sets, f) == False{} : Bool}
  for other: {changer_is(done_of(run(cap, ui0, events)), f, o) == False{} : Bool}
  {K.lookup(ui_of(run_then(cap, ui0, events, [K.UndoBy{o, sets}])), f) == K.lookup(ui_of(run(cap, ui0, events)), f) : K.Value}

law origin_skips_changed_field:
  for +cap: Nat
  for +ui0: List<&2, K.Slot>
  for +events: List<&2, K.Op>
  for +o: K.Origin
  for +sets: List<&2, Nat>
  for +f: Nat
  for whole: {K.mem(sets, f) == False{} : Bool}
  for owned: {changer_is(done_of(run(cap, ui0, events)), f, o) == True{} : Bool}
  for since: {is_newest_after(done_of(run(cap, ui0, events)), f, K.lookup(ui_of(run(cap, ui0, events)), f)) == False{} : Bool}
  {K.lookup(ui_of(run_then(cap, ui0, events, [K.UndoBy{o, sets}])), f) == K.lookup(ui_of(run(cap, ui0, events)), f) : K.Value}

law origin_skipped_field_is_exact:
  for +cap: Nat
  for +ui0: List<&2, K.Slot>
  for +events: List<&2, K.Op>
  for +o: K.Origin
  for +sets: List<&2, Nat>
  for +f: Nat
  for whole: {K.mem(sets, f) == False{} : Bool}
  {K.mem(origin_skipped(K.undo_origin(session_stack(run(cap, ui0, events)), o, ui_of(run(cap, ui0, events)), sets)), f) == (changer_is(done_of(run(cap, ui0, events)), f, o) && Bool.not(is_newest_after(done_of(run(cap, ui0, events)), f, K.lookup(ui_of(run(cap, ui0, events)), f)))) : Bool}

law origin_reverts_own_member:
  for +cap: Nat
  for +ui0: List<&2, K.Slot>
  for +events: List<&2, K.Op>
  for +o: K.Origin
  for +sets: List<&2, Nat>
  for +f: Nat
  for +m: Nat
  for set: {K.mem(sets, f) == True{} : Bool}
  for shaped: {sets_ok(sets, ui0, events) == True{} : Bool}
  for owned: {toggler_is(done_of(run(cap, ui0, events)), f, m, o) == True{} : Bool}
  for still: {K.bool_eq(in_set(K.lookup(ui_of(run(cap, ui0, events)), f), m), toggler_after(done_of(run(cap, ui0, events)), f, m)) == True{} : Bool}
  {Some{in_set(K.lookup(ui_of(run_then(cap, ui0, events, [K.UndoBy{o, sets}])), f), m)} == member_before(done_of(run(cap, ui0, events)), o, f, m) : Maybe<&2, Bool>}

law origin_keeps_member_it_does_not_own:
  for +cap: Nat
  for +ui0: List<&2, K.Slot>
  for +events: List<&2, K.Op>
  for +o: K.Origin
  for +sets: List<&2, Nat>
  for +f: Nat
  for +m: Nat
  for set: {K.mem(sets, f) == True{} : Bool}
  for shaped: {sets_ok(sets, ui0, events) == True{} : Bool}
  for other: {toggler_is(done_of(run(cap, ui0, events)), f, m, o) == False{} : Bool}
  {in_set(K.lookup(ui_of(run_then(cap, ui0, events, [K.UndoBy{o, sets}])), f), m) == in_set(K.lookup(ui_of(run(cap, ui0, events)), f), m) : Bool}

law origin_skips_changed_member:
  for +cap: Nat
  for +ui0: List<&2, K.Slot>
  for +events: List<&2, K.Op>
  for +o: K.Origin
  for +sets: List<&2, Nat>
  for +f: Nat
  for +m: Nat
  for set: {K.mem(sets, f) == True{} : Bool}
  for shaped: {sets_ok(sets, ui0, events) == True{} : Bool}
  for owned: {toggler_is(done_of(run(cap, ui0, events)), f, m, o) == True{} : Bool}
  for since: {K.bool_eq(in_set(K.lookup(ui_of(run(cap, ui0, events)), f), m), toggler_after(done_of(run(cap, ui0, events)), f, m)) == False{} : Bool}
  {in_set(K.lookup(ui_of(run_then(cap, ui0, events, [K.UndoBy{o, sets}])), f), m) == in_set(K.lookup(ui_of(run(cap, ui0, events)), f), m) : Bool}

law origin_skipped_set_field_is_exact:
  for +cap: Nat
  for +ui0: List<&2, K.Slot>
  for +events: List<&2, K.Op>
  for +o: K.Origin
  for +sets: List<&2, Nat>
  for +f: Nat
  for set: {K.mem(sets, f) == True{} : Bool}
  for shaped: {sets_ok(sets, ui0, events) == True{} : Bool}
  {K.mem(origin_skipped(K.undo_origin(session_stack(run(cap, ui0, events)), o, ui_of(run(cap, ui0, events)), sets)), f) == some_member_skips(named_members(done_of(run(cap, ui0, events)), f), done_of(run(cap, ui0, events)), f, o, K.lookup(ui_of(run(cap, ui0, events)), f)) : Bool}

law origin_set_keeps_order:
  for +cap: Nat
  for +ui0: List<&2, K.Slot>
  for +events: List<&2, K.Op>
  for +o: K.Origin
  for +sets: List<&2, Nat>
  for +f: Nat
  for set: {K.mem(sets, f) == True{} : Bool}
  for shaped: {sets_ok(sets, ui0, events) == True{} : Bool}
  {ordered_merge(K.members(K.lookup(ui_of(run(cap, ui0, events)), f)), K.members(K.lookup(ui_of(run_then(cap, ui0, events, [K.UndoBy{o, sets}])), f))) == True{} : Bool}

# ---------------------------------------------------------------------------
# One order across screens (rules 7-11; never: redo after a new step, order
# and stacks disagree)

law order_done_matches_stacks:
  for +cap: Nat
  for +screens: List<&2, K.Screen>
  for +events: List<&2, K.WOp>
  for +k: Nat
  {items_of(K.done_items(K.order_of(wrun(cap, screens, events))), k) == stack_indexes(wrun(cap, screens, events), k, True{}) : List<&2, Nat>}

law order_undone_matches_stacks:
  for +cap: Nat
  for +screens: List<&2, K.Screen>
  for +events: List<&2, K.WOp>
  for +k: Nat
  {items_of(K.undone_items(K.order_of(wrun(cap, screens, events))), k) == stack_indexes(wrun(cap, screens, events), k, False{}) : List<&2, Nat>}

law indexes_unique_per_screen:
  for +cap: Nat
  for +screens: List<&2, K.Screen>
  for +events: List<&2, K.WOp>
  for +k: Nat
  {distinct(List.append(&2, Nat, stack_indexes(wrun(cap, screens, events), k, True{}), stack_indexes(wrun(cap, screens, events), k, False{}))) == True{} : Bool}

law order_within_cap:
  for +cap: Nat
  for +screens: List<&2, K.Screen>
  for +events: List<&2, K.WOp>
  for +k: Nat
  {Nat.is_le(List.length(&2, Nat, items_of(K.done_items(K.order_of(wrun(cap, screens, events))), k)), cap) == True{} : Bool}

law no_redo_after_new_step:
  for +cap: Nat
  for +screens: List<&2, K.Screen>
  for +events: List<&2, K.WOp>
  for +k: Nat
  for +key: Nat
  for +ui: List<&2, K.Slot>
  for +st: K.Stack
  for +o: K.Origin
  for +t: Nat
  for +edits: List<&2, K.Slot>
  for +fx: List<&2, Nat>
  for found: {K.screen_get(K.screens_of(wrun(cap, screens, events)), k) == Some{K.Screen{key, ui, st}} : Maybe<&2, K.Screen>}
  for step: {records(ui, o, edits, fx) == True{} : Bool}
  {K.next_screen(K.order_of(wrun_then(cap, screens, events, [K.WAct{k, o, t, edits, fx}])), True{}) == None{} : Maybe<&2, Nat>}

law origin_undo_clears_redo:
  for +cap: Nat
  for +screens: List<&2, K.Screen>
  for +events: List<&2, K.WOp>
  for +o: K.Origin
  for +sets: List<&2, Nat>
  {K.next_screen(K.order_of(wrun_then(cap, screens, events, [K.WUndoBy{o, sets}])), True{}) == None{} : Maybe<&2, Nat>}

law order_keeps_time_order:
  for +cap: Nat
  for +screens: List<&2, K.Screen>
  for +events: List<&2, K.WOp>
  for +ev: K.WOp
  {(keeps_time_order(K.done_items(K.order_of(wrun(cap, screens, events))), K.done_items(K.order_of(wrun_then(cap, screens, events, [ev])))), keeps_time_order(K.undone_items(K.order_of(wrun(cap, screens, events))), K.undone_items(K.order_of(wrun_then(cap, screens, events, [ev]))))) == (True{}, True{}) : Bool & Bool}

law cmd_z_consumes_newest_item:
  for +cap: Nat
  for +screens: List<&2, K.Screen>
  for +events: List<&2, K.WOp>
  for +k: Nat
  for +i: Nat
  for +rest: List<&2, K.Item>
  for newest: {K.done_items(K.order_of(wrun(cap, screens, events))) == Con{K.Item{k, i}, rest} : List<&2, K.Item>}
  {K.done_items(K.order_of(wrun_then(cap, screens, events, [K.WUndo{}]))) == rest : List<&2, K.Item>}

law cmd_shift_z_consumes_newest_item:
  for +cap: Nat
  for +screens: List<&2, K.Screen>
  for +events: List<&2, K.WOp>
  for +k: Nat
  for +i: Nat
  for +rest: List<&2, K.Item>
  for newest: {K.undone_items(K.order_of(wrun(cap, screens, events))) == Con{K.Item{k, i}, rest} : List<&2, K.Item>}
  {K.undone_items(K.order_of(wrun_then(cap, screens, events, [K.WRedo{}]))) == rest : List<&2, K.Item>}

law undo_restore_enables_redo:
  for +cap: Nat
  for +screens: List<&2, K.Screen>
  for +events: List<&2, K.WOp>
  for +k: Nat
  for +key: Nat
  for +ui: List<&2, K.Slot>
  for +st: K.Stack
  for target: {K.next_screen(K.order_of(wrun(cap, screens, events)), False{}) == Some{k} : Maybe<&2, Nat>}
  for found: {K.screen_get(K.screens_of(wrun(cap, screens, events)), k) == Some{K.Screen{key, ui, st}} : Maybe<&2, K.Screen>}
  for restores: {is_restore(outcome_of(K.undo(st, ui))) == True{} : Bool}
  {K.next_screen(K.order_of(wrun_then(cap, screens, events, [K.WUndo{}])), True{}) == Some{k} : Maybe<&2, Nat>}

law reset_keeps_other_screens:
  for +cap: Nat
  for +screens: List<&2, K.Screen>
  for +events: List<&2, K.WOp>
  for +k: Nat
  for +j: Nat
  for other: {Nat.is_eq(j, k) == False{} : Bool}
  {(items_of(K.done_items(K.order_of(wrun_then(cap, screens, events, [K.WReset{k}]))), j), items_of(K.undone_items(K.order_of(wrun_then(cap, screens, events, [K.WReset{k}]))), j)) == (items_of(K.done_items(K.order_of(wrun(cap, screens, events))), j), items_of(K.undone_items(K.order_of(wrun(cap, screens, events))), j)) : List<&2, Nat> & List<&2, Nat>}
