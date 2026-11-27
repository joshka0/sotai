# Failure list: tour motion (JOS-40, first layer)

For an independent test author of another model family. Each item is a way the work can be wrong. A test
fails when the failure is present. Written before the code on 2026-11-17 by wren-effectsotai-tour, the
implementer.

Scope of this layer: the guided tour that already exists (`web/src/app/fk/agentSurface/tour.pure.ts`,
`tourView.ts`, shown through `hostView.ts`), with an agent plan proposed through `window.sotaiAgent.proposeTour`
and the `sotai:agent-surface` flag on. The welcome-tour plan and where it lives are parked with the operator (Q2).
This layer adds:

- a shared motion scale (`web/src/theme/motion.css`),
- a highlight that travels from one step's control to the next (the custom element `sotai-tour-spotlight`
  in `web/src/app/fk/agentSurface/spotlight.ts`),
- a step text that enters when the step changes, and a progress bar.

Ground truth: this list, Linear JOS-40 (acceptance check), the doc comments in `tour.pure.ts` and `tourView.ts`,
and gate A7 in `e2e/malleable/malleable.browser.ts`.

## Tour behavior must not change

F1. A step advances without the person: the agent's call of the same tool, a `system` message, a timer, or the
end of an animation moves `tour.at`. (The tour moves only on a person's action, `advance` in `tour.pure.ts`.)
F2. A step advances only after the animation ends, so a quick second click (inside the move time) is lost or
counted for the wrong step.
F3. The highlight element takes the click: a click on the ringed control hits the spotlight instead, and the
step does not advance (the spotlight must not take pointer events).
F4. Gate A7 breaks: the `<style>` that names the current control no longer exists, no longer contains
`sotai-tour-pulse`, or no longer starts with the step's selector.
F5. Ending the tour (`End tour`, Escape path if any, cancel) leaves the spotlight on screen.
F6. When the tour is done, the spotlight stays on the last control.

## The highlight

F7. The spotlight does not cover the current step's control: its box differs from the control's
`getBoundingClientRect()` by more than the ring offset (a few pixels) once motion has settled.
F8. The spotlight jumps instead of travelling when motion is allowed: between two steps, no frame shows it
between the old and the new control.
F9. The spotlight stays at the old place when the control moves without a step change (a row is added above
it, the sidebar scrolls, the window is resized, the phone drawer opens).
F10. The control is not on screen (scrolled out, hidden in a closed menu, the step is "away"): the spotlight
still draws a ring at a stale or zero box (for example at the top left corner, size 0).
F11. The spotlight covers a menu or dialog that opens above the page (its stacking is too high), or it is
hidden under the header (too low).
F12. The spotlight is announced or focusable: screen readers read it, or Tab stops on it.
F13. The page keeps measuring after the tour ends (a frame loop or observer keeps running with no tour);
or two tours one after another leave two loops.
F14. A selector with quotes, backslashes or newlines in a `data-msg` value (see `highlightSelector`) breaks
the spotlight: an exception, or it rings the wrong element.

## The panel

F15. The step text does not change with the step, or the old and the new text are both visible after the
move has ended.
F16. The progress bar does not reach the end when the tour is done, or shows a step that is not the current one.
F17. Live-region announcements of the tour change (count, wording, timing) because of the panel motion.

## One shared scale

F18. A motion in the tour uses a duration or easing of its own: a literal `ms`, `s`, `cubic-bezier(`, or
keyword easing in the tour files (`tourView.ts`, `spotlight.ts`) instead of the tokens in `motion.css`.
F19. The tokens are defined in more than one place, or two tokens of the scale have the same name with
different values.

## Reduced motion

F20. With `prefers-reduced-motion: reduce`, anything in the tour still travels or fades: the spotlight moves
in more than one frame, the step text animates, the progress bar transitions, an infinite pulse runs.
F21. With reduced motion, the tour does not work: a step does not advance on the person's click, the ring is
not on the control, the text does not change, or the tour does not end.
F22. Reduced motion is read once at load only, so a change of the system setting during a tour has no effect.

## Themes and sizes

F23. The ring has too little contrast against the ground in dark theme or a custom instance theme (it
uses a fixed colour, not the accent token).
F24. At phone width (390px), the spotlight is off the control, or adds horizontal scroll.

## Focus dim (operator chose Focus on 2026-11-17; added before the dim code)

F25. The dim covers the current control (the control is not shown at full brightness inside the ring), or the
dim covers the tour panel, so the step text is dimmed.
F26. The dim takes clicks: a click on any undimmed control, or on the dimmed page, is blocked or lands on the dim.
F27. The dim stays after the tour ends, is done, or the control goes away (the step is "away"); or the dim
flashes off and on at each step (it must fade in once, when the tour starts).
F28. The dim uses a fixed colour instead of the theme's scrim token, so it is wrong in dark theme or an
instance theme.
F29. With reduced motion, the dim fades in instead of showing at once.
