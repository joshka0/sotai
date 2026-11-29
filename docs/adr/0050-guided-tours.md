# 0050: Guided tours: one tour for people and agents, a Tours page, and one motion scale

Date: 2026-11-17. Status: **accepted by the owner** (decisions relayed by the orchestrator on 2026-11-17).
Topic: `effect-folio-guided-tour`. Builds on ADR 0049 (malleable screens) and ADR 0015 (onboarding).

## Context

Two tours existed. The onboarding tour (Driver.js, ADR 0015) pointed at three controls from the user menu and the
quick switcher. The agent tour (ADR 0049 spike) let an agent propose a plan of a screen's Messages: the page rings
each step's control, and only the person's own action moves it on. The agent tour ran inside each screen's agent
host, so it needed the `sotai:agent-surface` flag, and one plan stayed on one screen.

The owner asked for a tour that "feels alive": motion that shows what changes and where, with a highlight that
travels from one step to the next. The owner then asked for a tutorial section that anyone opens at any time, with
one tour per feature area, the welcome tour being one of them.

## Options

**A. Keep both tours, add motion to each.** Pro: smallest change. Con: two owners of one concept, two motion
implementations, and the Driver.js tour cannot use the Message checks that keep a tour honest.

**B. One tour on the agent tour machinery (chosen).** The tour leaves the agent hosts and becomes a root feature.
A plan may cross screens: each step belongs to the screen its tool names, and the plan check runs every step on its
own screen's policy and dry-run model, in order. Built-in tours are plans built from the person's space at the
moment they start. Agents propose plans through the same check. Driver.js is removed on `main`.

**C. Built-in tours behind the agent surface flag.** Con: a fresh account would never see them.

## Choice

Option B, with these parts:

- `web/src/app/fk/agentSurface/tours.pure.ts` owns the cross-screen tour: check, advance, the current step's
  screen and selector. A step moves only on a `person` message of its own screen (`tour.pure.ts` `advance`).
- The root model holds the running tour (`Model.tour`), with or without the flag. The tour panel draws from it.
- A Tours page at `/s/<space>/tours` lists the six first tours: welcome, find your way, make it yours, stay in
  touch, work offline, bring content in. The user menu and the quick switcher open it.
- The welcome tour is offered once, on a person's first visit to a space. "Not now", start and finish each dismiss
  the offer through the existing hint preference (`welcome-tour`, migration 083). The offer never starts a tour.
- Motion: one scale in `web/src/theme/motion.css`. The ring is one spotlight element that travels between controls
  and dims the page around the current one (focus mode, owner's choice among three recorded directions). With
  `prefers-reduced-motion: reduce` every duration is 0.

## Consequences

- Gate tests H7 and H8 (`host.pure.gate.test.ts`) test the tour inside a host; they move to the new contract,
  written by an independent author.
- The legacy React line keeps Driver.js (React UI). Migration 083 lands on both lines, byte-identical.
- Feature areas whose screens have no tour tools yet (editor, history, access and sharing, tables, forms, Sotai AI)
  get tours later, as a separate task, once their screens offer tour tools.
