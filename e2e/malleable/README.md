# Agent host browser gate

Run from the repository root:

```sh
node e2e/malleable/run.mjs
```

Set `MALLEABLE_EVIDENCE` to keep a separate run. Its default is
`/share/effect-folio/malleable/gate-browser`. For one case, append `--grep 'A1 '`.
Focused runs omit A15. Set `CHROMIUM` to use another installed Chromium binary.

The runner starts the real source server and Vite. It uses shared Postgres and
Redis. It creates `effect_sotai_malleable_gate` and applies the Redis prefix
`effect-folio:malleable-gate:` through ioredis's supported URL option. It refuses
an existing database or keys under that prefix. It stops its children, drops
its database and removes its prefixed keys when the run ends. It installs
nothing and does not create `.env`. The app must have its real dependencies,
including the completed HeroUI Pro postinstall.

Fixtures use invented data: **Acme Handbook**, **Acme Reference**, two folders,
two child pages, editor **Ada Example**, and editor **Grace Example**. The admin
creates these through HTTP. Tests use real cookies, the production app entry,
browser keyboard events and controls. Worker restarts reuse fixture IDs and
sign in again. The fixture file contains no cookies, tokens or passwords.

## Contract and detection

The contract is `/share/effect-folio/malleable/failure-list-m2.md`, A1–A15.
The operator chose local UI undo and person-driven tours. Recordings stay in
the browser. The test author did not read app-shell wiring to choose checks.
The host readout and panel selectors came from the implementer's API note.

No product fault was planted: other agents edit this checkout. Each row states
why the named failure cannot satisfy its assertion. This is assertion-based
detection evidence, not a mutation score.

| Item | Observable assertion | Failure that makes it red |
|---|---|---|
| A1 | No surface or panels; row stays expanded; Cmd-Z is not prevented. | Opt-out still installs the surface, draws a panel or captures the key. |
| A2 | A click records `person`; a later call records `agent`; tree data records `system`. | Any origin differs. Entry indices separate the two row changes. |
| A3 | A person expansion collapses on undo and opens on redo. | Undo or redo fails to restore the visible row state. |
| A4 | Native undo changes typed text; the host undo stacks stay equal. | The host captures undo in the rename or import field. |
| A5 | Cmd-Z removes the person's space star with a polite "sent" notice; Cmd-Shift-Z stars it again (server inverse, MR !155). | Undo keeps the star, gives no notice, or redo does not star again. |
| A6 | The person's folder stays open; the agent's folder closes. | Undo by origin changes the person state or leaves the agent state. |
| A7 | Refused plan stays hidden; accepted plan rings the right row; only clicks advance it. | Missing tour, wrong ring, agent advancement or a visible refused plan. |
| A8 | Five filled fields are visible and staged; submit tools are hidden; no import starts. | Values or count differ, or an agent submit is admitted or recorded. |
| A9 | Revert restores initial text values and empties the token. | Any checked agent value remains, or the stage survives. |
| A10 | Keep removes the stage and preserves all filled values. | Keep clears a value or leaves the stage. |
| A11 | All read paths exclude the token; host readout excludes URL and email too; filled field messages have `kept: false`. | A token leaks, a host recording exposes field values, or a field message keeps its body. |
| A12 | Two undo actions each cause a live-region content mutation with the same notice. | The second notice updates no live-region content. Unrelated DOM mutations do not count. |
| A13 | Space switching clears undo; browser route change clears an active stage. | Previous scope undo or stage survives. |
| A14 | Sign-out and Grace sign-in clear Ada's log, undo and active stage in the same document. | Old entries or stage survive. A page reload cannot supply a false pass. |
| A15 | Existing drivers report 10 refusals, 30 checks, no errors or cross-space view data. | Either driver exits nonzero or a required result differs. |

The import form starts in the existing space. The person selects **New space**
before the agent fills its visible fields. Submit stays untouched. A live region
may first appear with a notice, so the observer watches for its creation and
subsequent content changes.

## Evidence and limits

Each run writes `browser.json`, screenshots, traces, browser error attachments,
source-server and Vite logs, exit codes and `cleanup.json`. Full runs also write
both existing proof drivers' outputs and `A15.json`. Check the JSON reports;
the old surface driver alone does not fail its process on every failed check.

A11 checks the public host readout. That readout exposes message metadata,
not the retained message bodies or keyframes. This gate cannot prove that
inaccessible internal recordings contain no secret. The independent pure
recording gate owns that invariant. It also does not prove screen-reader
speech quality, WebMCP host behavior or stage persistence after a reload.

W6 was corrected on 2026-11-14. The read view and tool replies may show the
page URL and email so the agent can check its work. They must exclude the
token. Recordings must exclude all three values and keep value-bearing field
messages by tag only. A11 checks that the public read view retains URL and
email. Its four value-bearing agent field messages have `kept: false` in the
host readout. The token's `filled` boolean marker is recorded as `agent`;
that marker has no token value.

The tests run Chromium on Linux with Control shortcuts. They do not prove
Command shortcuts on macOS. A13 uses browser history events to switch routes
while a modal stage is open. A14 calls the real sign-out HTTP endpoint while
the stage is open, then uses the normal sign-in screen without reloading.

Type-check the gate:

```sh
node_modules/.bin/tsrs -p e2e/malleable/tsconfig.json --noEmit
```

## Header, settings and shared undo order

`screens.browser.ts` owns J13a–J13e from
`/share/effect-folio/malleable/failure-list-m6.md`. It shares the existing Acme
fixture seed and signs in as its admin for space settings. It reads tool names,
views and host records through `window.sotaiAgent`.

```sh
MALLEABLE_EVIDENCE=/share/effect-folio/malleable/gate-m6-browser node e2e/malleable/run.mjs --grep 'J13[a-e] '
```

| Item | Check |
| --- | --- |
| J13a | The agent's icon persists after reload. Cmd-Z closes the picker the agent opened. |
| J13b | Agent fields stage and Revert restores them. Keep preserves them. The person clicks Save. |
| J13c | Cmd-Z consumes the settings save barrier, then restores the header and sidebar in time order. |
| J13d | Cmd-Alt-Z restores agent changes on all three screens and preserves the person's values. |
| J13e | With the flag off, the public agent stays absent on page and settings routes. |

The owner requires J13d to include staged settings fields. Undo by origin
restores those fields through the same form policy as Revert. J13c and J13d
use Notifications on the settings route; that route has no page timer or page
icon. J13c gives each run a fresh invented title, so each Save changes the
shared fixture. It activates Save with the keyboard to order its undo steps.
J13b retains an ordinary pointer click on Save.

J13 faults live in `screens-plants.mjs`. The existing plant runner selects them
with `--screens`. `--check` validates source fragments, substituted TypeScript
syntax and assertion locations without starting a server or browser:

```sh
node e2e/malleable/run-plants.mjs --screens --check
MALLEABLE_EVIDENCE=/share/effect-folio/malleable/gate-m6-browser/plants node e2e/malleable/run-plants.mjs --screens
```

A plant requires a passing control for its item. The runner restores the exact
original bytes and refuses to overwrite concurrent edits. Its closing control
runs only selected items. Each of J13a–J13e has a planted fault and an expected
assertion location. The current results and run limits are recorded in
`/share/effect-folio/malleable/gate-m6-browser-report.md`.

R15 compares the relay's page tools with every tool the direct page API lists.
The relay owns only `read_view`, `read_host`, `tour.check`, and `tour.propose`.
The helper excludes those exact names, so new page tool prefixes stay covered.
