# Agent surface undo: intent

Status: intent for an independent formalization, 2026-11-16. No model is frozen and nothing is proven yet.
Topic: [[effect-folio-web-ui-agent-surface]]. Operator decision 2026-11-15 (via rowan-joshka-main): prove the undo
rules with Bend after MR !130, in their own MR, on the dev box.

## Native modules and interface

Both are pure units (no DOM, clock or I/O) in `web/src/app/fk/agentSurface/`:

- `undo.pure.ts`: `observeStep(state, step) → state`, `undo(state, current) → { state, outcome }`,
  `redo(state, current) → { state, outcome }`, `undoOrigin(state, origin, current, sets) → { state, patch, undone,
  kept, skipped }`. Outcomes: `Restore { entry, patch }`, `Barrier { entry }`, `Conflict { entry, fields }`,
  `Nothing`. `MAX_UNDO = 100`.
- `screens.pure.ts`: `recordStep(order, screen, before, after) → order`, `nextScreen(order, redo) → screen | null`,
  `afterPress(order, screen, redo, before, after) → order`, `afterOriginUndo(order, remaining) → order`. A screen stack
  is summarized as `{ done, undone, last }` (counts and the newest done log index).

UI state is a record of fields. Field values are JSON; the model may treat a value as an opaque token compared by
canonical equality (`canonical` sorts object keys). A field named in `sets` holds an unordered set of strings.

## Rules: one screen (`undo.pure`)

1. A step of origin `system` (a data reply) never makes an entry and never changes the state.
2. A person or agent step makes an entry only when it changed at least one field, or started a server effect.
   An entry records, for each changed field, its value before and after. A step with a server effect is a
   `barrier` and records no fields.
3. A new entry goes on top of `done` and empties `undone` (no redo after a new step). `done` keeps the newest
   `MAX_UNDO` entries; the oldest is dropped.
4. Undo takes the newest `done` entry:
   - none: `Nothing`, state unchanged;
   - a barrier: `Barrier`, the entry leaves `done` and does not go to `undone`; nothing is restored;
   - a local entry whose every field still holds its `after` value: `Restore` with the `before` values, the entry
     moves to `undone`;
   - otherwise (a field changed since): `Conflict` naming those fields, the entry leaves `done`, nothing is restored,
     and it does not go to `undone`.
5. Redo mirrors undo on `undone`, with `before` and `after` swapped; a redone entry goes back on top of `done`
   (still bounded by `MAX_UNDO`). A restore never makes a new entry (the host applies it as `system`).
6. Undo by origin (`undoOrigin(origin)`):
   - With no entry of that origin in `done`: nothing changes, `undone` is kept, and the patch is null.
   - Otherwise every entry of that origin leaves `done`; entries of the other origin stay, in order; `undone` empties.
     `undone` counts the removed local entries and `kept` the removed barriers.
   - For each field a removed local entry changed: if the newest local entry in `done` that changed it is of the other
     origin, the field keeps its value. Otherwise, consider the run of entries of this origin that changed the field
     after the newest other-origin entry that changed it: if the field's current value is the `after` of the newest
     entry of the run, the patch puts back the `before` of the oldest entry of the run; else the field is `skipped`.
   - A field named in `sets` follows the same rule per member, a member being in or out of the set. The patch keeps
     the current order of the members that stay and adds members that come back at the end, with no duplicates.
     A field not in `sets` follows the rule as a whole value.

## Rules: one order across screens (`screens.pure`)

7. Each screen has its own stack (rules 1–6). The order lists `{ screen, index }` items for `done` and `undone`,
   oldest first, where `index` is the screen's log index of the entry (unique within that screen).
8. After a screen observed a step: if its newest done index changed to a non-null value and its `undone` is empty,
   the item `{ screen, last }` is appended to the order's `done` and the order's `undone` empties for every screen.
   This holds also when the screen's stack is full (the push is detected by `last`, not by counts). If the screen's
   `done` became empty (a scope reset), every item of that screen leaves both lists, and no other screen's items.
9. The next Cmd-Z goes to the screen of the newest item in the order's `done`; the next Cmd-Shift-Z to the screen of the
   newest item in its `undone`; null when that list is empty.
10. After a press on that screen: a successful undo moves its item from the order's `done` to its `undone`; a
    successful redo moves it back; a barrier or a conflict drops the item from the order's `done` (it does not go to
    `undone`); a rejected redo drops the screen's newest redo item.
11. After undo by origin on every screen: the order's `done` keeps exactly the items whose `{ screen, index }` survive
    in that screen's `done`, in the order's existing order; the order's `undone` empties.

## What must never happen

- An undo restores a field that a data reply changed since the step (it conflicts instead).
- A person's change is reverted by undo by origin of the agent, or the agent's change survives it while no later
  change of the person on the same field (or set member) exists and the value is still the agent's.
- Redo is possible after a new step on any screen.
- The cross-screen order and the screens' stacks disagree: an item names an entry that is not in that screen's stack,
  or a screen's entry has no item.

## Questions (for the spec author to list, not to guess)

- Whether the model includes `MAX_UNDO` eviction, or treats the bound as a separate law over a small bound.
- Whether `afterPress` after a rejected redo should be modelled through screen stacks or only on the order.

## Answers 2026-11-16 (parent, from the code and earlier decisions; newest section wins)

Answers to the spec author's Questions in LAWS-READING.md:

- Q1 Laws over every cap ≥ 1 are acceptable in place of exactly 100; the native constant is a parameter value.
- Q2 Yes: a rejected redo is modelled through real screen stacks.
- Q3 UI states are total: `UiState` is `Record<string, Schema.Json>`, which has no `undefined`, and every screen's
  `ui(model)` returns every field (null where unset). The model needs no `Absent` value for UI fields.
- Q4 Every screen's `undone` stack empties when a step on any screen empties the order's `undone`: the root does this
  (`web/src/app/fk/root/agentHost.ts`, `withHost`). The world model must include it, and the must-never item "a
  screen's entry has no item" holds for `undone` too.
- Q5 Intended: `observeStep`, `undo` and `redo` compare whole values; only `undoOrigin` treats `sets` fields as unordered.
- Q6 Yes: a `sets` field holds an array of distinct strings; nothing else is in its domain.
- Q7 Intended: a whole-value patch may restore an equal value; a set field is patched only when membership changes.
- Q9 A scope reset empties both `done` and `undone` of that screen.
- Q10 Confirmed: redo of a barrier is unreachable (a barrier never goes to `undone`); no law wanted.
- Q8 Decided 2026-11-16 by rowan-joshka-main as coordinator (the operator may reverse it): the run of `origin`
  entries in rule 6 also ends where an entry's `after` differs from the `before` of the next newer entry of the run
  (a data reply changed the value in between). So agent 10→11, data reply 11→15, agent 15→16 puts back 15. For a
  `sets` field this holds per member. Native change: main c1469fa3 (MR !146), tests U13–U16.
- Q11 Decided 2026-11-16 (parent, local fix in the app, option (a)): after undo by origin every screen's `undone`
  stack empties, as the order's `undone` does. Native change: main bd7b613e (MR !147), regression test
  `web/src/app/fk/root/agentUndoRedo.test.ts`. The must-never item "a screen's entry has no item" holds for `undone`
  after undo by origin too.
