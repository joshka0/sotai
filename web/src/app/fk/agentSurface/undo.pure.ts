import { Predicate, type Schema } from 'effect';
import { Data } from 'effect';
// Spike (malleable UI): Cmd-Z and Cmd-Shift-Z over the message log. Pure: no DOM.
//
// Operator, 2026-11-14: at first Cmd-Z undoes UI state only; server inverses come later. So each screen
// names its UI state (open rows, open sections, the open menu, the layout) as a record of fields, and an
// undo step puts back the fields that one person or agent message changed. A message that started a
// server effect is a barrier: Cmd-Z cannot undo it, says so, and the next Cmd-Z goes on with the step
// before it. Data replies (`system`) never make a step, and an undo never reverts them: it touches only
// the fields its step changed, and only while they still hold the value that step left.

export type UiState = Readonly<Record<string, Schema.Json>>;

/**
 * `local`: a UI change Cmd-Z puts back. `barrier`: a server step Cmd-Z cannot undo. `inverse`: a server step whose screen
 * named an inverse message (star, page icon): Cmd-Z sends that message, guarded by the server facts the step changed.
 */
export type UndoStepKind = 'local' | 'barrier' | 'inverse';

/** Server facts a step changed, by key (`star:page:<id>`, `icon:<pageId>`): not UI state, read from the screen's data. */
export type Facts = Readonly<Record<string, Schema.Json>>;

/** What a screen gives for a server step it can invert: the messages, and the facts before and after the step. */
export type InverseStep = Readonly<{ undo: Schema.Json; redo: Schema.Json; before: Facts; after: Facts }>;

export type UndoEntry<Ui extends UiState> = Readonly<{
  /** The log index of the message. */
  index: number;
  origin: 'person' | 'agent';
  tag: string;
  kind: UndoStepKind;
  /**
   * The fields the message changed, with their values before and after it. Empty for a barrier. For an inverse entry,
   * the server facts the step changed (fact keys never name a UI field).
   */
  before: Partial<Ui>;
  after: Partial<Ui>;
  /** The messages that undo and redo an inverse entry; present exactly when `kind` is `inverse`. */
  inverse?: Readonly<{ undo: Schema.Json; redo: Schema.Json }>;
}>;

export type UndoState<Ui extends UiState> = Readonly<{
  /** Oldest first; the last is undone next. At most `MAX_UNDO`. */
  done: ReadonlyArray<UndoEntry<Ui>>;
  /** Oldest first; the last is redone next. */
  undone: ReadonlyArray<UndoEntry<Ui>>;
}>;

export const MAX_UNDO = 100;

/** What the host does for one Cmd-Z or Cmd-Shift-Z. */
export type UndoOutcome<Ui extends UiState> =
  /** Put these fields back (through a screen Message the host sends as `system`). */
  | Readonly<Data.TaggedEnum<{ 'Restore': { entry: UndoEntry<Ui>; patch: Partial<Ui> } }>>
  /** An inverse entry whose facts are as the step left them: send this message (undo or redo) to its screen. */
  | Readonly<Data.TaggedEnum<{ 'Invert': { entry: UndoEntry<Ui>; message: Schema.Json } }>>
  /** The step started a server effect: not undone; the person is told. Undo only. */
  | Readonly<Data.TaggedEnum<{ 'Barrier': { entry: UndoEntry<Ui> } }>>
  /** The fields changed again since (by a data reply, or a space switch): the step is dropped, nothing changes. */
  | Readonly<Data.TaggedEnum<{ 'Conflict': { entry: UndoEntry<Ui>; fields: ReadonlyArray<string> } }>>
  | Readonly<Data.TaggedEnum<{ 'Nothing': {  } }>>;

interface UndoOutcomeDefinition extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: UndoOutcome<this['A'] & UiState>;
}

export const UndoOutcome = Data.taggedEnum<UndoOutcomeDefinition>();

const canonical = (value: Schema.Json | undefined): string | undefined => JSON.stringify(value, (_key, nested: Schema.Json) =>
  nested && Predicate.isObjectOrArray(nested) && !Array.isArray(nested)
    ? Object.fromEntries(Object.entries(nested).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) : nested);

// SAFETY: The recording and UI policies supply plain JSON data; this round trip detaches that data without changing its domain shape.
const copy = <A>(value: A): A => JSON.parse(JSON.stringify(value)) as A;

export const emptyUndo = <Ui extends UiState>(): UndoState<Ui> => ({ done: [], undone: [] });

export const observeStep = <Ui extends UiState>(
  state: UndoState<Ui>,
  step: Readonly<{
    index: number; origin: 'person' | 'agent' | 'system'; tag: string; before: Ui; after: Ui; effects: ReadonlyArray<string>;
    /** For a server step: its inverse, when the screen names one (then the entry is `inverse`, else `barrier`). */
    inverse?: InverseStep | null;
  }>,
): UndoState<Ui> => {
  if (step.origin === 'system') return state;

  if (step.effects.length > 0 && step.inverse) {
    const inverse = step.inverse;
    const facts = [...new Set([...Object.keys(inverse.before), ...Object.keys(inverse.after)])]
      .filter(key => canonical(inverse.before[key]) !== canonical(inverse.after[key]));

    if (facts.length > 0) {
      // SAFETY: Fact keys never name a UI field; the entry stores them in its before/after records, as the contract says.
      const entry: UndoEntry<Ui> = {
        index: step.index, origin: step.origin, tag: step.tag, kind: 'inverse',
        before: copy(Object.fromEntries(facts.map(key => [key, inverse.before[key]]))) as Partial<Ui>,
        after: copy(Object.fromEntries(facts.map(key => [key, inverse.after[key]]))) as Partial<Ui>,
        inverse: copy({ undo: inverse.undo, redo: inverse.redo }),
      };

      return { done: [...state.done, entry].slice(-MAX_UNDO), undone: [] };
    }
  }

  const fields = [...new Set([...Object.keys(step.before), ...Object.keys(step.after)])]
    .filter(key => canonical(step.before[key]) !== canonical(step.after[key]));

  const barrier = step.effects.length > 0;

  if (!barrier && fields.length === 0) return state;

  // SAFETY: Every key and value comes from the same UI snapshot; the result is a subset of its fields.
  const entry: UndoEntry<Ui> = {
    index: step.index, origin: step.origin, tag: step.tag, kind: barrier ? 'barrier' : 'local',
    before: barrier ? {} : copy(Object.fromEntries(fields.map(key => [key, step.before[key]]))) as Partial<Ui>,
    after: barrier ? {} : copy(Object.fromEntries(fields.map(key => [key, step.after[key]]))) as Partial<Ui>,
  };

  return { done: [...state.done, entry].slice(-MAX_UNDO), undone: [] };
};

export type UndoResult<Ui extends UiState> = Readonly<{ state: UndoState<Ui>; outcome: UndoOutcome<Ui> }>;

const restore = <Ui extends UiState>(state: UndoState<Ui>, current: Ui, backwards: boolean): UndoResult<Ui> => {
  const source = backwards ? state.done : state.undone;
  const entry = source.at(-1);

  if (!entry) return { state, outcome: UndoOutcome.Nothing() };
  const popped = backwards ? { ...state, done: source.slice(0, -1) } : { ...state, undone: source.slice(0, -1) };

  if (entry.kind === 'barrier') return { state: popped, outcome: UndoOutcome.Barrier({ entry }) };
  const expected = backwards ? entry.after : entry.before;
  const fields = Object.keys(expected).filter(key => canonical(current[key]) !== canonical(expected[key]));

  if (fields.length) return { state: popped, outcome: UndoOutcome.Conflict({ entry, fields }) };

  const moved = backwards ? { ...popped, undone: [...popped.undone, entry] } : { ...popped, done: [...popped.done, entry].slice(-MAX_UNDO) };

  if (entry.inverse) return { state: moved, outcome: UndoOutcome.Invert({ entry, message: backwards ? entry.inverse.undo : entry.inverse.redo }) };

  return { state: moved, outcome: UndoOutcome.Restore({ entry, patch: copy(backwards ? entry.before : entry.after) }) };
};

/** What `undoOrigin` did. */
export type OriginUndo<Ui extends UiState> = Readonly<{
  state: UndoState<Ui>;
  /** The fields to put back, or null when none. */
  patch: Partial<Ui> | null;
  /** The inverse messages to send for undone inverse entries, newest first (facts never appear in `patch`). */
  inverses: ReadonlyArray<Schema.Json>;
  /** Local and inverse entries of the origin taken off the stack. */
  undone: number;
  /** Barrier entries of the origin taken off the stack: server steps that stay done. */
  kept: number;
  /** Fields the origin changed last whose value changed again since (a data reply): left as they are. */
  skipped: ReadonlyArray<string>;
}>;

/**
 * Undoes every step of one origin at once (ui-sdk's `undoSource`), over UI state. All entries of `origin` leave
 * `done`; entries of other origins stay, in order; `undone` (redo) empties. With no entry of `origin`, nothing
 * changes: the state is returned as it was (redo kept), with a null patch (decided 2026-11-14, gate item O8). For each field a removed local entry
 * changed: if the newest entry in `done` that changed it is of another origin, the field keeps its value.
 * Otherwise the field goes back to the `before` of the oldest entry in the run of `origin` entries that changed
 * it after the newest other-origin entry that changed it (so to the value the other origins left), and only if
 * its current value is the `after` of the newest of them; else it is in `skipped`. A data reply between two steps of
 * the run (a step's `before` differs from the previous step's `after`) also ends the run, so undo never puts back a
 * value from before data the server sent (decided 2026-11-16 by the coordinating agent, Q8 in agent-undo/INTENT.md).
 *
 * `sets` names the fields that are unordered sets of strings (open rows). Such a field is undone per member by the
 * same rule, each member being in or out of the set: a person's later choice on one row does not keep the agent's
 * choice on another (decided 2026-11-15 for the operator, jev proof F1, revertable). The patch keeps the current
 * order of the members that stay and adds the others at the end. A field not in `sets` is undone as a whole value.
 *
 * Inverse entries (server facts) follow the same run rule per fact: for a fact whose run is undone, the run's undo
 * messages go into `inverses`, newest step first across all facts; a fact that changed since is in `skipped`
 * (2026-11-16, server inverses).
 */
export const undoOrigin = <Ui extends UiState>(
  state: UndoState<Ui>, origin: 'person' | 'agent', current: Ui, sets: ReadonlySet<string> = new Set(),
): OriginUndo<Ui> => {
  const removed = state.done.filter(entry => entry.origin === origin);

  if (!removed.length) return { state, patch: null, inverses: [], undone: 0, kept: 0, skipped: [] };
  const fields = new Set(removed.flatMap(entry => Object.keys(entry.after)));
  const patch: Record<string, Schema.Json | undefined> = {};
  const skipped: string[] = [];

  // The run rule for one value: what to put back, `skip` when it changed since, or `keep` when another origin owns it.
  const rule = <V extends Schema.Json | undefined>(changes: ReadonlyArray<UndoEntry<Ui>>, valueOf: (entry: UndoEntry<Ui>, side: 'before' | 'after') => V, now: V):
    { put: V; run: ReadonlyArray<UndoEntry<Ui>> } | 'keep' | 'skip' => {
    const newest = changes.at(-1);

    if (!newest || newest.origin !== origin) return 'keep';

    if (canonical(now) !== canonical(valueOf(newest, 'after'))) return 'skip';
    let oldest = newest;
    const run = [newest];

    for (let at = changes.length - 2; at >= 0; at--) {
      const entry = changes[at]!;

      // A data reply makes no entry: where it changed the value between two steps of this origin, the newer step's
      // `before` differs from the older step's `after`, and the run ends there (decided 2026-11-16, Q8).
      if (entry.origin !== origin || canonical(valueOf(entry, 'after')) !== canonical(valueOf(oldest, 'before'))) break;
      oldest = entry;
      run.push(entry);
    }

    return { put: valueOf(oldest, 'before'), run };
  };

  const local = state.done.filter(entry => entry.kind !== 'barrier');
  const facts = new Set(removed.filter(entry => entry.kind === 'inverse').flatMap(entry => Object.keys(entry.after)));
  const inverted: UndoEntry<Ui>[] = [];

  for (const field of fields) {
    if (sets.has(field)) {
      // SAFETY: The screen configuration names this field in its set of unordered string-id arrays.
      const members = (entry: UndoEntry<Ui>, side: 'before' | 'after') => new Set(entry[side][field] as ReadonlyArray<string>);

      const touched = new Set(removed.filter(entry => entry.kind === 'local' && Object.hasOwn(entry.after, field)).flatMap(entry => {
        const before = members(entry, 'before'), after = members(entry, 'after');

        return [...new Set([...before, ...after])].filter(member => before.has(member) !== after.has(member));
      }));

      // SAFETY: The screen configuration names this field in its set of unordered string-id arrays.
      const now = (current[field] as ReadonlyArray<string> | undefined) ?? [];
      const result = [...now];
      let changed = false, skip = false;

      for (const member of touched) {
        const changes = local.filter(entry => Object.hasOwn(entry.after, field)
          && members(entry, 'before').has(member) !== members(entry, 'after').has(member));

        const outcome = rule(changes, (entry, side) => members(entry, side).has(member), now.includes(member));

        if (outcome === 'keep') continue;

        if (outcome === 'skip') { skip = true; continue; }

        if (outcome.put && !result.includes(member)) { result.push(member); changed = true; }

        if (!outcome.put && result.includes(member)) { result.splice(result.indexOf(member), 1); changed = true; }
      }

      if (skip) skipped.push(field);

      if (changed) patch[field] = result;
      continue;
    }

    const outcome = rule(local.filter(entry => Object.hasOwn(entry.after, field)), (entry, side) => entry[side][field], current[field]);

    if (outcome === 'skip') skipped.push(field);
    else if (outcome !== 'keep' && facts.has(field)) inverted.push(...outcome.run.filter(entry => !inverted.includes(entry)));
    else if (outcome !== 'keep') patch[field] = outcome.put;
  }

  // SAFETY: The loop copies only keys and values from this UI state into the patch.
  return {
    state: { done: state.done.filter(entry => entry.origin !== origin), undone: [] },
    patch: Object.keys(patch).length ? structuredClone(patch) as Partial<Ui> : null,
    // Newest step first, across facts: the server steps are reversed in the order they happened.
    inverses: [...inverted].sort((a, b) => b.index - a.index).flatMap(entry => entry.inverse ? [entry.inverse.undo] : []),
    undone: removed.filter(entry => entry.kind !== 'barrier').length,
    kept: removed.filter(entry => entry.kind === 'barrier').length, skipped,
  };
};

export const undo = <Ui extends UiState>(state: UndoState<Ui>, current: Ui): UndoResult<Ui> => restore(state, current, true);

export const redo = <Ui extends UiState>(state: UndoState<Ui>, current: Ui): UndoResult<Ui> => restore(state, current, false);
