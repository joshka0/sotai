# Failure list: one tour and the Tours page (JOS-40, second layer)

For an independent test author of another model family. Each item is a way the work can be wrong. A test fails
when the failure is present. Written before the code on 2026-11-17 by wren-effectfolio-tour, the implementer.

Operator decisions (2026-11-17, relayed by rowan): one tour on the agent tour machinery, no flag needed, plans
may cross screens, Driver.js removed on `main`; a Tours page opened from the user menu and the quick switcher;
the welcome tour offered once on a first space visit; six tours first: welcome, find your way, make it yours,
stay in touch, work offline, bring content in.

Ground truth: this list, `docs/adr/0050-guided-tours.md`, the doc comments of `tour.pure.ts` and the new
`tours.pure.ts`, and the first-layer list `failure-list.md` (F1 to F29, still in force).

## One tour across screens

G1. A tour does not run with the agent surface flag off: a fresh account cannot start a tour from the Tours page.
G2. With the flag off, the agent surface appears: `window.sotaiAgent` exists, the agent panel shows, or Cmd-Z
changes owner (gate A1 must still pass).
G3. A plan whose steps are on two screens (sidebar, then header) is refused, or its second-screen step is never
ringed.
G4. A person's message on one screen completes the current step of another screen (a sidebar click finishes a
header step).
G5. An agent call, a host restore (`system`) or a data reply moves the tour, with the flag on.
G6. The plan check passes a step whose screen is not shown; it must refuse that step (`unavailable`).
G7. The dry run checks a later step on a screen against that screen's model before an earlier step on the same
screen (steps must run in order per screen, and a step on another screen must not change this screen's model).
G8. A route change during a tour ends the tour or throws; the tour must stay, and the step shows as away until its
control is back.
G9. A tour survives a sign-out or a change of session, or shows for the next person on the same browser.
G10. Ending the tour from its panel leaves a ring, a dim or a panel; or `window.sotaiAgent.host().tour` (flag on)
disagrees with the panel.
G11. Starting a tour while one runs leaves two panels or two rings, or the new tour starts at the old step.
G12. The live region announces a start, a step or the finish more than once, or not at all.

## Built-in tours and the Tours page

T1. The Tours page is missing from the user menu or the quick switcher, or opens without the sidebar and header.
T2. On `main`, any part of the Driver.js tour is left: the `driver.js` package, `web/src/app/onboarding/tour.ts`,
its CSS, its i18n keys, or a menu or switcher entry that starts it.
T3. The Tours page lists other tours than the six, or in another order than the operator's list.
T4. A built-in tour names fixed ids: it must use what the person's space has (its first folder, its first page).
T5. A tour that the space cannot carry (no folder, no page, the person may not use a step's control) can be
started and then fails; it must show as not available, with the reason, and its start control must be off.
T6. A built-in tour fails its own plan check on a fresh space that has one folder with one page.
T7. "Bring content in" submits the import, or anything other than the person fills or submits a field.
T8. The welcome offer is missing on a person's first visit to a space.
T9. The welcome offer shows again after the person chose "Not now", started it, or finished it; or shows again
on another browser of the same person.
T10. The welcome offer starts the tour by itself.
T11. The welcome offer or the Tours page shows on a public site, a share page or to an anonymous caller.
T12. Text on the Tours page, in the offer or in a built-in tour sentence is not in the i18n bundles.
T13. Migration 083 rewrites an earlier migration, drops a stored hint, or rejects a value that 058 allowed.
T14. A step sentence or tour title is cut or wraps badly at phone width (390px), or the Tours page adds horizontal
scroll.
