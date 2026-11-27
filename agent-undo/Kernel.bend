import Base

# Candidate only. Reference definitions for web/src/app/fk/agentSurface/undo.pure.ts
# and screens.pure.ts. Encoding and reading: LAWS-READING.md.
#
# Every list of entries or items is NEWEST FIRST (the native arrays are oldest
# first; the harness reverses them). Field names, field values, tags, effects,
# set members and screen keys are opaque Nat tokens compared by equality.

# ---------------------------------------------------------------------------
# Data

type Origin is Data:
  Person{}
  Agent{}
  System{}

# A field value. Tok is any JSON value by its canonical-JSON identity. Arr is an
# array of strings (a field named in `sets`), compared in order as canonical JSON
# does. UI states are total (decided Q3): every state holds every field, so there
# is no absent value.
type Value is Data:
  Tok{token: Nat}
  Arr{members: List<&2, Nat>}

type Slot is Data:
  Slot{field: Nat, value: Value}

type Change is Data:
  Change{field: Nat, before: Value, after: Value}

type EntryKind is Data:
  LocalStep{}
  BarrierStep{}

# The native `before` and `after` records, joined per field.
type Entry is Data:
  Entry{index: Nat, origin: Origin, tag: Nat, kind: EntryKind, changes: List<&2, Change>}

type Stack is Data:
  Stack{done: List<&2, Entry>, undone: List<&2, Entry>}

# A step. `effects` are the server effects it started (only emptiness matters).
type Step is Data:
  Step{index: Nat, origin: Origin, tag: Nat, before: List<&2, Slot>, after: List<&2, Slot>, effects: List<&2, Nat>}

type Outcome is Data:
  Restore{entry: Entry, patch: List<&2, Slot>}
  Barrier{entry: Entry}
  Conflict{entry: Entry, fields: List<&2, Nat>}
  Nothing{}

type Pressed is Data:
  Pressed{stack: Stack, outcome: Outcome}

type OriginUndo is Data:
  OriginUndo{stack: Stack, patch: Maybe<&2, List<&2, Slot>>, undone: Nat, kept: Nat, skipped: List<&2, Nat>}

# The cap on `done` is a parameter of every definition that pushes. The native
# code uses MAX_UNDO.
def MAX_UNDO() -> Nat:
  100n

# ---------------------------------------------------------------------------
# Equality and lookup

def origin_eq(a: Origin, b: Origin) -> Bool:
  match a b:
    case Person{} Person{}: True{}
    case Agent{} Agent{}: True{}
    case System{} System{}: True{}
    case _ _: False{}

def bool_eq(a: Bool, b: Bool) -> Bool:
  match a b:
    case True{} True{}: True{}
    case False{} False{}: True{}
    case _ _: False{}

def nats_eq(xs: List<&2, Nat>, ys: List<&2, Nat>) -> Bool:
  match xs ys:
    case Nil{} Nil{}: True{}
    case Con{x, xt} Con{y, yt}: Nat.is_eq(x, y) && nats_eq(xt, yt)
    case _ _: False{}

def value_eq(a: Value, b: Value) -> Bool:
  match a b:
    case Tok{x} Tok{y}: Nat.is_eq(x, y)
    case Arr{xs} Arr{ys}: nats_eq(xs, ys)
    case _ _: False{}

def maybe_nat_eq(a: Maybe<&2, Nat>, b: Maybe<&2, Nat>) -> Bool:
  match a b:
    case None{} None{}: True{}
    case Some{x} Some{y}: Nat.is_eq(x, y)
    case _ _: False{}

def mem(xs: List<&2, Nat>, +x: Nat) -> Bool:
  match xs:
    case Nil{}: False{}
    case Con{h, t}: Nat.is_eq(h, x) || mem(t, x)

# The value of `field` in a UI state (the first slot that names it). A field
# outside the state is outside the domain (decided Q3); it reads as the empty
# array, as the native `?? []` does for a set field. No reachable entry records
# such a field, so no rule decides on it.
def lookup(ui: List<&2, Slot>, +field: Nat) -> Value:
  match ui:
    case Nil{}: Arr{Nil{}}
    case Con{Slot{f, v}, rest}:
      Bool.pick(Unit -> Value, Nat.is_eq(field, f), u => v, u => lookup(rest, field))(Unit{})

# Appends x unless xs already holds it.
def snoc_new(+xs: List<&2, Nat>, +x: Nat) -> List<&2, Nat>:
  Bool.pick(List<&2, Nat>, mem(xs, x), xs, List.append(&2, Nat, xs, [x]))

# The members of a set field. A value that is not an array has none.
def members(v: Value) -> List<&2, Nat>:
  match v:
    case Arr{ms}: ms
    case _: Nil{}

# ---------------------------------------------------------------------------
# observeStep

def slot_fields(slots: List<&2, Slot>, acc: List<&2, Nat>) -> List<&2, Nat>:
  match slots:
    case Nil{}: acc
    case Con{Slot{f, v}, rest}: slot_fields(rest, snoc_new(acc, f))

# The distinct fields of a step: those of `before`, then new ones of `after`.
def step_fields(before: List<&2, Slot>, after: List<&2, Slot>) -> List<&2, Nat>:
  slot_fields(after, slot_fields(before, Nil{}))

def diff_go(fields: List<&2, Nat>, +before: List<&2, Slot>, +after: List<&2, Slot>) -> List<&2, Change>:
  match fields:
    case Nil{}: Nil{}
    case Con{+f, rest}:
      +b = lookup(before, f)
      +a = lookup(after, f)
      +tail = diff_go(rest, before, after)
      Bool.pick(List<&2, Change>, value_eq(b, a), tail, Change{f, b, a} <> tail)

# The fields a step changed, with their values before and after it.
def diff(+before: List<&2, Slot>, +after: List<&2, Slot>) -> List<&2, Change>:
  diff_go(step_fields(before, after), before, after)

# Puts an entry on top of `done`, keeps the newest `cap`, and empties `undone`.
def push(+cap: Nat, stack: Stack, entry: Entry) -> Stack:
  match stack:
    case Stack{done, undone}: Stack{List.take(&2, Entry, entry <> done, cap), Nil{}}

def observe_actor(effects: List<&2, Nat>, changes: List<&2, Change>, +cap: Nat, stack: Stack, +index: Nat, +origin: Origin, +tag: Nat) -> Stack:
  match effects:
    case Con{x, xs}: push(cap, stack, Entry{index, origin, tag, BarrierStep{}, Nil{}})
    case Nil{}:
      match changes:
        case Nil{}: stack
        case Con{c, cs}: push(cap, stack, Entry{index, origin, tag, LocalStep{}, Con{c, cs}})

def observe_by(origin: Origin, +cap: Nat, stack: Stack, +index: Nat, +tag: Nat, changes: List<&2, Change>, effects: List<&2, Nat>) -> Stack:
  match origin:
    case System{}: stack
    case Person{}: observe_actor(effects, changes, cap, stack, index, Person{}, tag)
    case Agent{}: observe_actor(effects, changes, cap, stack, index, Agent{}, tag)

# observeStep(state, step) -> state
def observe_step(+cap: Nat, stack: Stack, step: Step) -> Stack:
  match step:
    case Step{index, origin, tag, before, after, effects}:
      observe_by(origin, cap, stack, index, tag, diff(before, after), effects)

# ---------------------------------------------------------------------------
# undo and redo

# The fields whose current value is not the expected side (`after` when
# `backwards`, else `before`).
def mismatches(changes: List<&2, Change>, +current: List<&2, Slot>, +backwards: Bool) -> List<&2, Nat>:
  match changes:
    case Nil{}: Nil{}
    case Con{Change{+f, b, a}, rest}:
      +tail = mismatches(rest, current, backwards)
      Bool.pick(List<&2, Nat>, value_eq(lookup(current, f), Bool.pick(Value, backwards, a, b)), tail, f <> tail)

# The patch: `before` when `backwards`, else `after`.
def patch_of(changes: List<&2, Change>, +backwards: Bool) -> List<&2, Slot>:
  match changes:
    case Nil{}: Nil{}
    case Con{Change{f, b, a}, rest}: Slot{f, Bool.pick(Value, backwards, b, a)} <> patch_of(rest, backwards)

def undo_local(bad: List<&2, Nat>, +e: Entry, rest: List<&2, Entry>, undone: List<&2, Entry>, patch: List<&2, Slot>) -> Pressed:
  match bad:
    case Nil{}: Pressed{Stack{rest, e <> undone}, Restore{e, patch}}
    case Con{f, fs}: Pressed{Stack{rest, undone}, Conflict{e, Con{f, fs}}}

def undo_entry(+e: Entry, rest: List<&2, Entry>, undone: List<&2, Entry>, +current: List<&2, Slot>) -> Pressed:
  match e:
    case Entry{index, origin, tag, kind, +changes}:
      match kind:
        case BarrierStep{}: Pressed{Stack{rest, undone}, Barrier{e}}
        case LocalStep{}: undo_local(mismatches(changes, current, True{}), e, rest, undone, patch_of(changes, True{}))

def undo_top(done: List<&2, Entry>, undone: List<&2, Entry>, +current: List<&2, Slot>) -> Pressed:
  match done:
    case Nil{}: Pressed{Stack{Nil{}, undone}, Nothing{}}
    case Con{+e, rest}: undo_entry(e, rest, undone, current)

# undo(state, current) -> { state, outcome }
def undo(stack: Stack, +current: List<&2, Slot>) -> Pressed:
  match stack:
    case Stack{done, undone}: undo_top(done, undone, current)

def redo_local(bad: List<&2, Nat>, +cap: Nat, +e: Entry, done: List<&2, Entry>, rest: List<&2, Entry>, patch: List<&2, Slot>) -> Pressed:
  match bad:
    case Nil{}: Pressed{Stack{List.take(&2, Entry, e <> done, cap), rest}, Restore{e, patch}}
    case Con{f, fs}: Pressed{Stack{done, rest}, Conflict{e, Con{f, fs}}}

def redo_entry(+e: Entry, +cap: Nat, done: List<&2, Entry>, rest: List<&2, Entry>, +current: List<&2, Slot>) -> Pressed:
  match e:
    case Entry{index, origin, tag, kind, +changes}:
      match kind:
        case BarrierStep{}: Pressed{Stack{done, rest}, Barrier{e}}
        case LocalStep{}: redo_local(mismatches(changes, current, False{}), cap, e, done, rest, patch_of(changes, False{}))

def redo_top(undone: List<&2, Entry>, +cap: Nat, done: List<&2, Entry>, +current: List<&2, Slot>) -> Pressed:
  match undone:
    case Nil{}: Pressed{Stack{done, Nil{}}, Nothing{}}
    case Con{+e, rest}: redo_entry(e, cap, done, rest, current)

# redo(state, current) -> { state, outcome }
def redo(+cap: Nat, stack: Stack, +current: List<&2, Slot>) -> Pressed:
  match stack:
    case Stack{done, undone}: redo_top(undone, cap, done, current)

# ---------------------------------------------------------------------------
# undoOrigin

def is_local(k: EntryKind) -> Bool:
  match k:
    case LocalStep{}: True{}
    case BarrierStep{}: False{}

def has_origin(entries: List<&2, Entry>, +o: Origin) -> Bool:
  match entries:
    case Nil{}: False{}
    case Con{Entry{i, eo, t, k, cs}, rest}: origin_eq(eo, o) || has_origin(rest, o)

def without_origin(entries: List<&2, Entry>, +o: Origin) -> List<&2, Entry>:
  match entries:
    case Nil{}: Nil{}
    case Con{Entry{+i, +eo, +t, +k, +cs}, rest}:
      +tail = without_origin(rest, o)
      Bool.pick(List<&2, Entry>, origin_eq(eo, o), tail, Entry{i, eo, t, k, cs} <> tail)

# The number of entries of origin `o` whose kind is local (or a barrier).
def count_origin(entries: List<&2, Entry>, +o: Origin, +local: Bool) -> Nat:
  match entries:
    case Nil{}: 0n
    case Con{Entry{i, eo, t, k, cs}, rest}:
      +n = count_origin(rest, o, local)
      Bool.pick(Nat, origin_eq(eo, o) && bool_eq(is_local(k), local), 1n+n, n)

def change_fields(changes: List<&2, Change>, acc: List<&2, Nat>) -> List<&2, Nat>:
  match changes:
    case Nil{}: acc
    case Con{Change{f, b, a}, rest}: change_fields(rest, snoc_new(acc, f))

# The distinct fields that entries of origin `o` changed, oldest entry first
# (`entries` is given oldest first).
def origin_fields(entries: List<&2, Entry>, +o: Origin, +acc: List<&2, Nat>) -> List<&2, Nat>:
  match entries:
    case Nil{}: acc
    case Con{Entry{i, eo, t, k, cs}, rest}:
      origin_fields(rest, o, Bool.pick(List<&2, Nat>, origin_eq(eo, o), change_fields(cs, acc), acc))

# The first change of `f`, if any.
def change_of(changes: List<&2, Change>, +f: Nat) -> Maybe<&2, Change>:
  match changes:
    case Nil{}: None{}
    case Con{Change{+g, +b, +a}, rest}:
      Bool.pick(Unit -> Maybe<&2, Change>, Nat.is_eq(f, g), u => Some{Change{g, b, a}}, u => change_of(rest, f))(Unit{})

# One entry that changed a field: its origin and the field's values.
type Hit is Data:
  Hit{origin: Origin, before: Value, after: Value}

def hit_onto(c: Maybe<&2, Change>, eo: Origin, tail: List<&2, Hit>) -> List<&2, Hit>:
  match c:
    case None{}: tail
    case Some{Change{g, b, a}}: Hit{eo, b, a} <> tail

# The entries that changed field `f`, newest first.
def field_hits(entries: List<&2, Entry>, +f: Nat) -> List<&2, Hit>:
  match entries:
    case Nil{}: Nil{}
    case Con{Entry{i, eo, t, k, cs}, rest}: hit_onto(change_of(cs, f), eo, field_hits(rest, f))

type Verdict is Data:
  Keep{}
  Skip{}
  Put{value: Value}

# The `before` of the oldest entry of the run of origin `o` that starts at the
# head. `start` is the `before` of the oldest entry so far. The run ends at an
# entry of another origin, or at one whose `after` is not `start`: a data reply
# changed the value in between (decided Q8).
def run_start(hits: List<&2, Hit>, +o: Origin, +start: Value) -> Value:
  match hits:
    case Nil{}: start
    case Con{Hit{ho, b, a}, rest}:
      Bool.pick(Unit -> Value, origin_eq(o, ho) && value_eq(a, start), u => run_start(rest, o, b), u => start)(Unit{})

# The run rule for a whole value.
def run_rule(hits: List<&2, Hit>, +o: Origin, +now: Value) -> Verdict:
  match hits:
    case Nil{}: Keep{}
    case Con{Hit{ho, +b, +a}, rest}:
      Bool.pick(Unit -> Verdict, origin_eq(o, ho),
        u => Bool.pick(Verdict, value_eq(now, a), Put{run_start(rest, o, b)}, Skip{}),
        u => Keep{})(Unit{})

# One entry that moved a set member in or out: its origin and the membership.
type MHit is Data:
  MHit{origin: Origin, before: Bool, after: Bool}

def mhit_onto(c: Maybe<&2, Change>, eo: Origin, +m: Nat, +tail: List<&2, MHit>) -> List<&2, MHit>:
  match c:
    case None{}: tail
    case Some{Change{g, bv, av}}:
      +b = mem(members(bv), m)
      +a = mem(members(av), m)
      Bool.pick(List<&2, MHit>, bool_eq(b, a), tail, MHit{eo, b, a} <> tail)

def member_hits(entries: List<&2, Entry>, +f: Nat, +m: Nat) -> List<&2, MHit>:
  match entries:
    case Nil{}: Nil{}
    case Con{Entry{i, eo, t, k, cs}, rest}: mhit_onto(change_of(cs, f), eo, m, member_hits(rest, f, m))

type MVerdict is Data:
  MKeep{}
  MSkip{}
  MPut{inside: Bool}

# As run_start, for the membership of one set member (decided Q8 per member).
def member_start(hits: List<&2, MHit>, +o: Origin, +start: Bool) -> Bool:
  match hits:
    case Nil{}: start
    case Con{MHit{ho, b, a}, rest}:
      Bool.pick(Unit -> Bool, origin_eq(o, ho) && bool_eq(a, start), u => member_start(rest, o, b), u => start)(Unit{})

# The run rule for one set member.
def member_rule(hits: List<&2, MHit>, +o: Origin, +now: Bool) -> MVerdict:
  match hits:
    case Nil{}: MKeep{}
    case Con{MHit{ho, +b, +a}, rest}:
      Bool.pick(Unit -> MVerdict, origin_eq(o, ho),
        u => Bool.pick(MVerdict, bool_eq(now, a), MPut{member_start(rest, o, b)}, MSkip{}),
        u => MKeep{})(Unit{})

def toggled(both: List<&2, Nat>, +before: List<&2, Nat>, +after: List<&2, Nat>, +acc: List<&2, Nat>) -> List<&2, Nat>:
  match both:
    case Nil{}: acc
    case Con{+m, rest}:
      toggled(rest, before, after, Bool.pick(List<&2, Nat>, bool_eq(mem(before, m), mem(after, m)), acc, snoc_new(acc, m)))

# `acc` with the members that one change moved in or out.
def moved_members(c: Maybe<&2, Change>, +acc: List<&2, Nat>) -> List<&2, Nat>:
  match c:
    case None{}: acc
    case Some{Change{g, bv, av}}:
      +b = members(bv)
      +a = members(av)
      toggled(List.append(&2, Nat, b, a), b, a, acc)

# The members of set field `f` that entries of origin `o` moved, oldest entry
# first (`entries` is given oldest first).
def touched_members(entries: List<&2, Entry>, +o: Origin, +f: Nat, +acc: List<&2, Nat>) -> List<&2, Nat>:
  match entries:
    case Nil{}: acc
    case Con{Entry{i, eo, t, k, cs}, rest}:
      touched_members(rest, o, f, Bool.pick(List<&2, Nat>, origin_eq(eo, o), moved_members(change_of(cs, f), acc), acc))

def remove_first(xs: List<&2, Nat>, +x: Nat) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case Con{+h, +t}: Bool.pick(Unit -> List<&2, Nat>, Nat.is_eq(h, x), u => t, u => h <> remove_first(t, x))(Unit{})

type SetAcc is Data:
  SetAcc{result: List<&2, Nat>, changed: Bool, skip: Bool}

def set_apply(acc: SetAcc, verdict: MVerdict, +m: Nat) -> SetAcc:
  match acc:
    case SetAcc{+result, +changed, +skip}:
      match verdict:
        case MKeep{}: SetAcc{result, changed, skip}
        case MSkip{}: SetAcc{result, changed, True{}}
        case MPut{inside}:
          match inside:
            case True{}: Bool.pick(SetAcc, mem(result, m), SetAcc{result, changed, skip}, SetAcc{List.append(&2, Nat, result, [m]), True{}, skip})
            case False{}: Bool.pick(SetAcc, mem(result, m), SetAcc{remove_first(result, m), True{}, skip}, SetAcc{result, changed, skip})

def set_go(touched: List<&2, Nat>, +o: Origin, +f: Nat, +done: List<&2, Entry>, +now: List<&2, Nat>, acc: SetAcc) -> SetAcc:
  match touched:
    case Nil{}: acc
    case Con{+m, rest}:
      set_go(rest, o, f, done, now, set_apply(acc, member_rule(member_hits(done, f, m), o, mem(now, m)), m))

type FieldAcc is Data:
  FieldAcc{patch: List<&2, Slot>, skipped: List<&2, Nat>}

def put_slot(+acc_patch: List<&2, Slot>, +f: Nat, +v: Value) -> List<&2, Slot>:
  List.append(&2, Slot, acc_patch, [Slot{f, v}])

def whole_apply(acc: FieldAcc, verdict: Verdict, +f: Nat) -> FieldAcc:
  match acc:
    case FieldAcc{patch, skipped}:
      match verdict:
        case Keep{}: FieldAcc{patch, skipped}
        case Skip{}: FieldAcc{patch, List.append(&2, Nat, skipped, [f])}
        case Put{v}: FieldAcc{put_slot(patch, f, v), skipped}

def set_finish(result: SetAcc, +f: Nat, acc: FieldAcc) -> FieldAcc:
  match result acc:
    case SetAcc{res, changed, skip} FieldAcc{+patch, +skipped}:
      FieldAcc{Bool.pick(List<&2, Slot>, changed, put_slot(patch, f, Arr{res}), patch), Bool.pick(List<&2, Nat>, skip, List.append(&2, Nat, skipped, [f]), skipped)}

def field_go(fields: List<&2, Nat>, +o: Origin, +done: List<&2, Entry>, +oldest: List<&2, Entry>, +current: List<&2, Slot>, +sets: List<&2, Nat>, +acc: FieldAcc) -> FieldAcc:
  match fields:
    case Nil{}: acc
    case Con{+f, rest}:
      +now = members(lookup(current, f))
      +set_result = set_go(touched_members(oldest, o, f, Nil{}), o, f, done, now, SetAcc{now, False{}, False{}})
      +whole = run_rule(field_hits(done, f), o, lookup(current, f))
      field_go(rest, o, done, oldest, current, sets, Bool.pick(Unit -> FieldAcc, mem(sets, f), u => set_finish(set_result, f, acc), u => whole_apply(acc, whole, f))(Unit{}))

def some_patch(patch: List<&2, Slot>) -> Maybe<&2, List<&2, Slot>>:
  match patch:
    case Nil{}: None{}
    case Con{s, ss}: Some{Con{s, ss}}

def origin_result(acc: FieldAcc, +o: Origin, +done: List<&2, Entry>) -> OriginUndo:
  match acc:
    case FieldAcc{patch, skipped}:
      OriginUndo{Stack{without_origin(done, o), Nil{}}, some_patch(patch), count_origin(done, o, True{}), count_origin(done, o, False{}), skipped}

def origin_go(+done: List<&2, Entry>, undone: List<&2, Entry>, +o: Origin, +current: List<&2, Slot>, +sets: List<&2, Nat>) -> OriginUndo:
  +oldest = List.reverse(&2, Entry, done)
  Bool.pick(Unit -> OriginUndo, has_origin(done, o),
    u => origin_result(field_go(origin_fields(oldest, o, Nil{}), o, done, oldest, current, sets, FieldAcc{Nil{}, Nil{}}), o, done),
    u => OriginUndo{Stack{done, undone}, None{}, 0n, 0n, Nil{}})(Unit{})

# undoOrigin(state, origin, current, sets) -> { state, patch, undone, kept, skipped }
def undo_origin(stack: Stack, +o: Origin, +current: List<&2, Slot>, +sets: List<&2, Nat>) -> OriginUndo:
  match stack:
    case Stack{done, undone}: origin_go(done, undone, o, current, sets)

# ---------------------------------------------------------------------------
# One order across screens (screens.pure)

type Item is Data:
  Item{screen: Nat, index: Nat}

type Summary is Data:
  Summary{done: Nat, undone: Nat, last: Maybe<&2, Nat>}

type Order is Data:
  Order{done: List<&2, Item>, undone: List<&2, Item>}

type Remaining is Data:
  Remaining{screen: Nat, indexes: List<&2, Nat>}

def item_eq(a: Item, b: Item) -> Bool:
  match a b:
    case Item{s, i} Item{t, j}: Nat.is_eq(s, t) && Nat.is_eq(i, j)

def drop_screen(items: List<&2, Item>, +screen: Nat) -> List<&2, Item>:
  match items:
    case Nil{}: Nil{}
    case Con{Item{+s, +i}, rest}:
      +tail = drop_screen(rest, screen)
      Bool.pick(List<&2, Item>, Nat.is_eq(s, screen), tail, Item{s, i} <> tail)

def remove_item(items: List<&2, Item>, +item: Item) -> List<&2, Item>:
  match items:
    case Nil{}: Nil{}
    case Con{+x, rest}:
      +tail = remove_item(rest, item)
      Bool.pick(List<&2, Item>, item_eq(x, item), tail, x <> tail)

# Keeps the newest `room` items of `screen`; drops its older ones.
def bound_go(items: List<&2, Item>, +screen: Nat, room: Nat) -> List<&2, Item>:
  match items:
    case Nil{}: Nil{}
    case Con{Item{+s, +i}, +rest}:
      match room:
        case 0n:
          Bool.pick(Unit -> List<&2, Item>, Nat.is_eq(s, screen), u => bound_go(rest, screen, 0n), u => Item{s, i} <> bound_go(rest, screen, 0n))(Unit{})
        case 1n+(+p):
          Bool.pick(Unit -> List<&2, Item>, Nat.is_eq(s, screen), u => Item{s, i} <> bound_go(rest, screen, p), u => Item{s, i} <> bound_go(rest, screen, 1n+p))(Unit{})

def bounded(+cap: Nat, +screen: Nat, items: List<&2, Item>) -> List<&2, Item>:
  bound_go(items, screen, cap)

def reset_order(order: Order, +screen: Nat) -> Order:
  match order:
    case Order{done, undone}: Order{drop_screen(done, screen), drop_screen(undone, screen)}

def record_push(last: Maybe<&2, Nat>, +cap: Nat, order: Order, +screen: Nat) -> Order:
  match last order:
    case Some{l} Order{done, undone}: Order{bounded(cap, screen, Item{screen, l} <> done), Nil{}}
    case None{} o: o

# recordStep(order, screen, before, after) -> order
def record_step(+cap: Nat, +order: Order, +screen: Nat, before: Summary, after: Summary) -> Order:
  match before after:
    case Summary{bd, bu, bl} Summary{ad, +au, +al}:
      +reset = Nat.is_eq(ad, 0n) && (Nat.is_gt(bd, 0n) || Nat.is_gt(bu, au))
      +pushed = Maybe.is_some(&2, Nat, al) && Bool.not(maybe_nat_eq(al, bl)) && Nat.is_eq(au, 0n)
      Bool.pick(Unit -> Order, reset,
        u => reset_order(order, screen),
        u => Bool.pick(Unit -> Order, pushed, v => record_push(al, cap, order, screen), v => order)(Unit{}))(Unit{})

def head_screen(items: List<&2, Item>) -> Maybe<&2, Nat>:
  match items:
    case Nil{}: None{}
    case Con{Item{s, i}, rest}: Some{s}

# nextScreen(order, redo) -> screen | null
def next_screen(order: Order, +redo: Bool) -> Maybe<&2, Nat>:
  match order:
    case Order{done, undone}: head_screen(Bool.pick(List<&2, Item>, redo, undone, done))

# The newest item of `screen` (any index when `at` is None) whose index is `at`.
def find_item(items: List<&2, Item>, +screen: Nat, +at: Maybe<&2, Nat>) -> Maybe<&2, Item>:
  match items:
    case Nil{}: None{}
    case Con{Item{+s, +i}, rest}:
      Bool.pick(Unit -> Maybe<&2, Item>, Nat.is_eq(s, screen) && (Maybe.is_none(&2, Nat, at) || maybe_nat_eq(Some{i}, at)),
        u => Some{Item{s, i}}, u => find_item(rest, screen, at))(Unit{})

def undone_items(order: Order) -> List<&2, Item>:
  match order:
    case Order{done, undone}: undone

def done_items(order: Order) -> List<&2, Item>:
  match order:
    case Order{done, undone}: done

def move_redo(found: Maybe<&2, Item>, +cap: Nat, order: Order, +screen: Nat, +moved: Bool) -> Order:
  match found order:
    case None{} o: o
    case Some{+e} Order{+done, +undone}:
      Order{Bool.pick(List<&2, Item>, moved, bounded(cap, screen, e <> done), done), remove_item(undone, e)}

def after_redo(+cap: Nat, +order: Order, +screen: Nat, before: Summary, after: Summary) -> Order:
  match before after:
    case Summary{bd, bu, +bl} Summary{ad, au, +al}:
      +moved = Bool.not(maybe_nat_eq(al, bl)) && Maybe.is_some(&2, Nat, al)
      +undone = undone_items(order)
      Bool.pick(Unit -> Order, Nat.is_ge(au, bu),
        u => order,
        u => move_redo(find_item(undone, screen, Bool.pick(Maybe<&2, Nat>, moved, al, None{})), cap, order, screen, moved))(Unit{})

def move_undo(found: Maybe<&2, Item>, order: Order, +grew: Bool) -> Order:
  match found order:
    case None{} o: o
    case Some{+e} Order{+done, +undone}:
      Order{remove_item(done, e), Bool.pick(List<&2, Item>, grew, e <> undone, undone)}

def after_undo(+order: Order, +screen: Nat, before: Summary, after: Summary) -> Order:
  match before after:
    case Summary{bd, bu, +bl} Summary{ad, au, al}:
      Bool.pick(Unit -> Order, Nat.is_ge(ad, bd) || Maybe.is_none(&2, Nat, bl),
        u => order,
        u => move_undo(find_item(done_items(order), screen, bl), order, Nat.is_gt(au, bu)))(Unit{})

# afterPress(order, screen, redo, before, after) -> order
def after_press(+cap: Nat, +order: Order, +screen: Nat, +redo: Bool, +before: Summary, +after: Summary) -> Order:
  Bool.pick(Unit -> Order, redo, u => after_redo(cap, order, screen, before, after), u => after_undo(order, screen, before, after))(Unit{})

def survives(remaining: List<&2, Remaining>, +item: Item) -> Bool:
  match remaining:
    case Nil{}: False{}
    case Con{Remaining{s, +ix}, rest}:
      match item:
        case Item{+t, +i}:
          Bool.pick(Unit -> Bool, Nat.is_eq(s, t), u => mem(ix, i), u => survives(rest, Item{t, i}))(Unit{})

def keep_surviving(items: List<&2, Item>, +remaining: List<&2, Remaining>) -> List<&2, Item>:
  match items:
    case Nil{}: Nil{}
    case Con{+x, rest}:
      +tail = keep_surviving(rest, remaining)
      Bool.pick(List<&2, Item>, survives(remaining, x), x <> tail, tail)

# afterOriginUndo(order, remaining) -> order
def after_origin_undo(order: Order, +remaining: List<&2, Remaining>) -> Order:
  match order:
    case Order{done, undone}: Order{keep_surviving(done, remaining), Nil{}}

# ---------------------------------------------------------------------------
# Host model. Not native code: it defines the reachable states the laws quantify
# over. A host applies every patch as a `system` step, and a scope reset
# replaces a screen's stack (`done` and `undone`) with an empty one (decided Q9).

# Writes v to field f. A state is total and keeps its fields (decided Q3): an
# edit of a field the state does not hold changes nothing.
def set_slot(ui: List<&2, Slot>, +f: Nat, +v: Value) -> List<&2, Slot>:
  match ui:
    case Nil{}: Nil{}
    case Con{Slot{+g, +w}, +rest}:
      Bool.pick(Unit -> List<&2, Slot>, Nat.is_eq(f, g), u => Slot{g, v} <> rest, u => Slot{g, w} <> set_slot(rest, f, v))(Unit{})

# Writes each slot of `patch` over `ui`, in order.
def apply(patch: List<&2, Slot>, ui: List<&2, Slot>) -> List<&2, Slot>:
  match patch:
    case Nil{}: ui
    case Con{Slot{f, v}, rest}: apply(rest, set_slot(ui, f, v))

def apply_outcome(outcome: Outcome, ui: List<&2, Slot>) -> List<&2, Slot>:
  match outcome:
    case Restore{e, patch}: apply(patch, ui)
    case _: ui

def apply_maybe(patch: Maybe<&2, List<&2, Slot>>, ui: List<&2, Slot>) -> List<&2, Slot>:
  match patch:
    case None{}: ui
    case Some{p}: apply(p, ui)

def index_of(entries: List<&2, Entry>) -> Maybe<&2, Nat>:
  match entries:
    case Nil{}: None{}
    case Con{Entry{i, o, t, k, cs}, rest}: Some{i}

# The summary a host hands to recordStep and afterPress.
def summarize(+stack: Stack) -> Summary:
  match stack:
    case Stack{+done, +undone}: Summary{List.length(&2, Entry, done), List.length(&2, Entry, undone), index_of(done)}

type Session is Data:
  Session{ui: List<&2, Slot>, stack: Stack, clock: Nat}

type Op is Data:
  Act{origin: Origin, tag: Nat, edits: List<&2, Slot>, effects: List<&2, Nat>}
  PressUndo{}
  PressRedo{}
  UndoBy{origin: Origin, sets: List<&2, Nat>}
  Reset{}

def empty_stack() -> Stack:
  Stack{Nil{}, Nil{}}

def start(ui: List<&2, Slot>) -> Session:
  Session{ui, empty_stack(), 0n}

def pressed_session(p: Pressed, +ui: List<&2, Slot>, +clock: Nat) -> Session:
  match p:
    case Pressed{stack, outcome}: Session{apply_outcome(outcome, ui), stack, clock}

def origin_session(r: OriginUndo, +ui: List<&2, Slot>, +clock: Nat) -> Session:
  match r:
    case OriginUndo{stack, patch, n, k, skipped}: Session{apply_maybe(patch, ui), stack, clock}

def step_session(s: Session, ev: Op, +cap: Nat) -> Session:
  match s:
    case Session{+ui, +stack, +clock}:
      match ev:
        case Act{origin, tag, edits, effects}:
          +after = apply(edits, ui)
          Session{after, observe_step(cap, stack, Step{clock, origin, tag, ui, after, effects}), 1n+clock}
        case PressUndo{}: pressed_session(undo(stack, ui), ui, clock)
        case PressRedo{}: pressed_session(redo(cap, stack, ui), ui, clock)
        case UndoBy{o, sets}: origin_session(undo_origin(stack, o, ui, sets), ui, clock)
        case Reset{}: Session{ui, empty_stack(), clock}

# The session after a log of events, oldest first.
def play(events: List<&2, Op>, +cap: Nat, s: Session) -> Session:
  match events:
    case Nil{}: s
    case Con{ev, rest}: play(rest, cap, step_session(s, ev, cap))

# Several screens under one order.
type Screen is Data:
  Screen{key: Nat, ui: List<&2, Slot>, stack: Stack}

type World is Data:
  World{screens: List<&2, Screen>, order: Order, clock: Nat}

type WOp is Data:
  WAct{screen: Nat, origin: Origin, tag: Nat, edits: List<&2, Slot>, effects: List<&2, Nat>}
  WReset{screen: Nat}
  WUndo{}
  WRedo{}
  WUndoBy{origin: Origin, sets: List<&2, Nat>}

def fresh_screens(screens: List<&2, Screen>) -> List<&2, Screen>:
  match screens:
    case Nil{}: Nil{}
    case Con{Screen{k, ui, st}, rest}: Screen{k, ui, empty_stack()} <> fresh_screens(rest)

# A world whose screens start with empty stacks and an empty order.
def fresh_world(screens: List<&2, Screen>) -> World:
  World{fresh_screens(screens), Order{Nil{}, Nil{}}, 0n}

def screen_get(screens: List<&2, Screen>, +k: Nat) -> Maybe<&2, Screen>:
  match screens:
    case Nil{}: None{}
    case Con{Screen{+key, +ui, +st}, rest}:
      Bool.pick(Unit -> Maybe<&2, Screen>, Nat.is_eq(key, k), u => Some{Screen{key, ui, st}}, u => screen_get(rest, k))(Unit{})

def screen_put(screens: List<&2, Screen>, +s: Screen) -> List<&2, Screen>:
  match screens:
    case Nil{}: Nil{}
    case Con{+x, +rest}:
      match x s:
        case Screen{+key, xu, xs} Screen{+k, +u, +st}:
          Bool.pick(Unit -> List<&2, Screen>, Nat.is_eq(key, k), v => Screen{k, u, st} <> rest, v => Screen{key, xu, xs} <> screen_put(rest, Screen{k, u, st}))(Unit{})

def screens_of(w: World) -> List<&2, Screen>:
  match w:
    case World{screens, order, clock}: screens

def order_of(w: World) -> Order:
  match w:
    case World{screens, order, clock}: order

# Empties the `undone` stack of every screen but `keep`.
def clear_except(screens: List<&2, Screen>, +keep: Maybe<&2, Nat>) -> List<&2, Screen>:
  match screens:
    case Nil{}: Nil{}
    case Con{Screen{+k, ui, Stack{done, +undone}}, rest}:
      Screen{k, ui, Stack{done, Bool.pick(List<&2, Entry>, maybe_nat_eq(Some{k}, keep), undone, Nil{})}} <> clear_except(rest, keep)

# The root's `withHost` after a host update on screen `keep` with the new order:
# when the order's `undone` is empty, every other screen's `undone` stack
# empties (decided Q4).
def settle(+screens: List<&2, Screen>, +keep: Maybe<&2, Nat>, +order: Order) -> List<&2, Screen>:
  Bool.pick(List<&2, Screen>, List.is_empty(&2, Item, undone_items(order)), clear_except(screens, keep), screens)

def world_act(found: Maybe<&2, Screen>, +cap: Nat, +w: World, +origin: Origin, +tag: Nat, +edits: List<&2, Slot>, +effects: List<&2, Nat>) -> World:
  match found w:
    case None{} x: x
    case Some{Screen{+k, +ui, +st}} World{screens, order, +clock}:
      +after = apply(edits, ui)
      +st2 = observe_step(cap, st, Step{clock, origin, tag, ui, after, effects})
      +next = record_step(cap, order, k, summarize(st), summarize(st2))
      World{settle(screen_put(screens, Screen{k, after, st2}), Some{k}, next), next, 1n+clock}

def world_reset(found: Maybe<&2, Screen>, +cap: Nat, +w: World) -> World:
  match found w:
    case None{} x: x
    case Some{Screen{+k, +ui, +st}} World{screens, order, clock}:
      +next = record_step(cap, order, k, summarize(st), summarize(empty_stack()))
      World{settle(screen_put(screens, Screen{k, ui, empty_stack()}), Some{k}, next), next, clock}

def pressed_screen(p: Pressed, +k: Nat, +ui: List<&2, Slot>) -> Screen:
  match p:
    case Pressed{stack, outcome}: Screen{k, apply_outcome(outcome, ui), stack}

def screen_stack(s: Screen) -> Stack:
  match s:
    case Screen{k, ui, st}: st

# One Cmd-Z (or Cmd-Shift-Z when `redo`) on the screen the order names.
def world_press_on(found: Maybe<&2, Screen>, +cap: Nat, +w: World, +forward: Bool) -> World:
  match found w:
    case None{} x: x
    case Some{Screen{+k, +ui, +st}} World{screens, order, clock}:
      +pressed = Bool.pick(Unit -> Pressed, forward, u => redo(cap, st, ui), u => undo(st, ui))(Unit{})
      +next = pressed_screen(pressed, k, ui)
      +moved = after_press(cap, order, k, forward, summarize(st), summarize(screen_stack(next)))
      World{settle(screen_put(screens, next), Some{k}, moved), moved, clock}

def world_press(target: Maybe<&2, Nat>, +cap: Nat, +w: World, +forward: Bool) -> World:
  match target:
    case None{}: w
    case Some{k}: world_press_on(screen_get(screens_of(w), k), cap, w, forward)

type Swept is Data:
  Swept{screens: List<&2, Screen>, remaining: List<&2, Remaining>}

def done_indexes(entries: List<&2, Entry>) -> List<&2, Nat>:
  match entries:
    case Nil{}: Nil{}
    case Con{Entry{i, o, t, k, cs}, rest}: i <> done_indexes(rest)

def sweep_one(r: OriginUndo, swept: Swept, +k: Nat, +ui: List<&2, Slot>) -> Swept:
  match r swept:
    case OriginUndo{Stack{+done, undone}, patch, n, kept, skipped} Swept{ss, rs}:
      Swept{Screen{k, apply_maybe(patch, ui), Stack{done, undone}} <> ss, Remaining{k, done_indexes(done)} <> rs}


# Undo by origin on every screen, collecting each screen's surviving indexes.
def sweep(screens: List<&2, Screen>, +o: Origin, +sets: List<&2, Nat>) -> Swept:
  match screens:
    case Nil{}: Swept{Nil{}, Nil{}}
    case Con{Screen{+k, +ui, st}, rest}:
      sweep_one(undo_origin(st, o, ui, sets), sweep(rest, o, sets), k, ui)

def swept_world(swept: Swept, order: Order, +clock: Nat) -> World:
  match swept:
    case Swept{ss, rs}: World{clear_except(ss, None{}), after_origin_undo(order, rs), clock}

# Undo by origin as the root's `agentUndo` runs it: `undoOrigin` on every
# screen (a screen without an entry of `o` is unchanged), then
# `afterOriginUndo`, and every screen's `undone` stack empties with the order's
# `undone`, on the agent-steps path and on the fallback path (decided Q11).
def world_undo_by(w: World, +o: Origin, +sets: List<&2, Nat>) -> World:
  match w:
    case World{screens, order, clock}: swept_world(sweep(screens, o, sets), order, clock)

def step_world(ev: WOp, +cap: Nat, +w: World) -> World:
  match ev:
    case WAct{k, origin, tag, edits, effects}: world_act(screen_get(screens_of(w), k), cap, w, origin, tag, edits, effects)
    case WReset{k}: world_reset(screen_get(screens_of(w), k), cap, w)
    case WUndo{}: world_press(next_screen(order_of(w), False{}), cap, w, False{})
    case WRedo{}: world_press(next_screen(order_of(w), True{}), cap, w, True{})
    case WUndoBy{o, sets}: world_undo_by(w, o, sets)

# The world after a log of events, oldest first.
def play_world(events: List<&2, WOp>, +cap: Nat, +w: World) -> World:
  match events:
    case Nil{}: w
    case Con{ev, rest}: play_world(rest, cap, step_world(ev, cap, w))
