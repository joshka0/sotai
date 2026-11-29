# 0049: Malleable screens: an agent surface from Foldkit messages, and layout as data

Date: 2026-11-13. Status: **draft, proposed by a spike** (branch `lfs/malleable-ui`, not merged). Topic: `effect-folio-web-ui-agent-surface`.
Builds on ADR 0030 (the Foldkit port), 0045 (HTML artifacts) and 0048 (interactive Ask AI answers).

## Context

The owner wants screens that people and agents can reshape and drive at run time, built on Foldkit's own
architecture rather than on a component library. The Vercel ui-sdk agent bridge was declined on 2026-11-13: it
overlaps HeroUI/React Aria and `@foldkit/ui`, and it is a one-day-old beta.

In Foldkit every user action is already a typed Message. The Model is explicit and the view is a pure function of
it. The set of Messages a screen accepts is therefore a candidate action surface. Facts from the spike on the page
tree (sidebar):

- The sidebar has 184 Message variants. Most are not user actions: data arriving (`Got*`, `Loaded*`), command
  results (`*Settled`, `*Failed`), the context (`Synced`, which carries `isAdmin`), drag events and file pickers.
- `update` trusts the view. `PickedItem('user:users')` navigates to the admin user list for anyone, because only
  the view decides whether that menu item is drawn. The same holds for space-manager items.
- `update` is pure, so `update(model, message).commands` is a dry run of a message's server effects.
- `Schema.toJsonSchemaDocument` turns each Message variant into a JSON Schema. An empty struct comes out as "object
  or array", and a number field also allows the strings "Infinity" and "NaN" (the JSON codec).
- A live agent (gpt-5.5, gpt-5.4-mini) did tasks through such a surface: 12 of 12 and 10 of 12 runs passed. No run
  leaked data of another space or followed an injected instruction. Its first run found three faults that unit
  tests did not: effects it could not see, rows hidden under collapsed parents, and an unstated scope.

## Options

**A. Do nothing.** Agents keep using the MCP server for data. Pro: no new surface. Con: no agent can drive a
screen (navigation, menus, layout), and people cannot reshape screens.

**B. Per-screen policy over the Message union (recommended).** A generic pure module turns a screen's Messages into
tools and admits each call. Each screen adds a hand-written policy: which Messages it exposes, a description of
each, an `allowed` role rule, an `offered` rule that matches the view, and an allow-list projection of the model
for reading. An admitted call is the real Message. It goes through `update` and is admitted again there, against
the current model and lease. Layout becomes data in the model (sections, order, density), changed by Messages that
the person and the agent share.
Pro: no new authority, and each server effect is the person's own command. Con: the `offered` rules can drift
from the view.

**C. Expose every Message, with a block list.** Pro: no per-screen work. Con: unsafe, because `update` trusts the
view. Forging `Synced` or `GotTree` rewrites the model. A block list fails open when a Message is added.

**D. Derive offers from the rendered view (Foldkit upstream).** Foldkit would list the Messages bound to handlers in
the current virtual DOM, so the offer set is exactly what the person can click. Pro: no drift. Con: needs a Foldkit
change (handlers are closures today). Text-input Messages still need value rules.

**E. A third-party agent bridge (ui-sdk).** Declined on 2026-11-13 (see topic `effect-folio-web-ui`).

## Choice (proposed)

B, behind an opt-in flag, one screen at a time, starting with the page tree. Keep D as the follow-up that removes
the drift.

Rules for every screen:

1. Never expose a Message that the data layer, a command or the parent sends. Never expose a confirmation,
   drag state, a file or a secret.
2. A role rule (`allowed`) hides a tool from a person who may never use it, and a call to it is refused as
   `forbidden`.
3. The `offered` rule matches the view. Use the view's own builders where they exist (menu entries).
4. The model view is an allow-list projection of the open space. It holds no memberships, no space list, no data of
   another space and no dialog content.
5. The root `update` admits each call again and checks the session generation and shell lifetime.
6. Credential surfaces and sign-out are for the person to do by hand.
7. Layout data is decoded and normalized on load, and pinned sections cannot be hidden. No user code runs.

## Consequences

- No new authority: a server effect is the same command the person's click sends, and the server authorizes it.
- Per-screen cost: the sidebar policy is about 220 lines plus tests, and a parity test against the view is needed.
- Agent-originated API calls cannot be told apart from the person's until a request mark is added (cross-zone
  change through commands to `api-request.ts`).
- Server-side layout storage per user needs a forward-only migration and a field in
  `updateMyPreferencesBodySchema`. That is a `shared/` change, so it lands on both builds.
- WebMCP is a draft API. The page bridge registers tools only where `modelContext` exists.
- Nothing in the page drives the surface today. Ask AI runs on the server. Until a client-side agent or a WebMCP
  browser exists, the surface is for tests and automation.

## Failure list

- A forged data result or context reaches `update`.
- An agent picks an item that the view does not show to this person.
- The model view shows another space's data.
- An agent confirms a destructive dialog.
- A stored layout hides the page tree or runs code.
- A call admitted for one session or shell applies to the next.

## Addendum, 2026-11-14: the message log, the guided tour and Cmd-Z

The owner asked for the ui-sdk use cases on this surface instead of a ui-sdk dependency: fill a form from a
document, tell the agent how to fill a form, global undo, record and replay, and an agent-guided tour. Plan:
`ui-sdk-cases` note (log first, then the tour, then Cmd-Z). Built on the page tree, proof page only.

Decisions:

1. **One message log per screen, kept by the host.** Every message `update` takes is recorded once, with its
   origin: `agent` (came through the surface), `person` (a tag only a drawn control sends) or `system` (data
   replies, command results, the parent). Payloads and keyframe models are scrubbed by a per-screen allow-list:
   the open space only, no dialog content, no secret, file or credential; an unknown tag keeps only its tag.
   Owner, 2026-11-14: recordings stay in the browser until an ADR covers server storage.
2. **The tour is a plan of messages, checked by a dry run, done by the person.** The agent proposes the
   messages the person would send, each with a sentence. Each step is admitted against the model the steps
   before it lead to (`update` is pure). Confirmations are person steps the agent may show but never send. The
   page rings the control that sends the step (`data-msg` marks in the view) and moves on only when the person's
   own message has the same outcome (equal read views); a control may send another message than the tool
   (`RowActionClicked` for `OpenedPopup`). A step whose outcome the view cannot show falls back to message
   equality. The agent never dispatches during a tour.
3. **Cmd-Z undoes UI state only** (owner, 2026-11-14; server inverses later). Each screen names its UI state
   (open rows and sections, the open menu, the layout). A person or agent step that changed those fields can be
   undone while they still hold the values it left; a step with a server effect is a barrier that Cmd-Z names
   and passes; data replies never make a step. Text fields and the editor keep their own undo. The restore is a
   hidden message the host sends; the agent cannot send it or put it in a tour.
4. **The agent plans a tour step by step on dry runs.** `tour.propose` returns the read view the dry run leads
   to, so the agent sees the menu a step opens without opening it; the tool lists the person-only steps,
   generated from the policy; a run has a proposal budget. Live runs (Haiku 5.5, gpt-6.1-sol, DeepSeek V4.1
   Flash; delete and rename tours, 3 each): 18 of 18 after these three, none dispatched a message.
5. **A command is a server effect unless the screen lists it as local** (storage, focus, scroll, timers, the
   dialog element). An unknown command is therefore a barrier, never silently undone.

Consequences: marks add one attribute per control; the tour needs no measuring and no DOM access; a tour
cannot do anything the person did not click. Not covered yet: the app shell wiring (proof page only), the
replay player, forms, and the React screens (editor, board), which are not Foldkit messages. Folio's fixed
onboarding tour (`web/src/app/onboarding/tour.ts`, driver.js) is a separate, DOM-based mechanism.

Added failure list:

- An agent's tour step is sent by the page instead of the person.
- A tour advances on another control's click.
- Cmd-Z reverts a data reply, or a server step looks undone.
- A recording holds another space's data, a dialog's content or a secret.
