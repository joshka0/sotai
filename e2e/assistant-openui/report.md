# Interactive Ask AI answers gate

Run: 2026-11-12T16:46:27.093Z

Source under test: `1b9d3fec64041e81a9410060e301dde6e319f74d` (clean web, server and shared).

Reproduce: `npm run gate:assistant-openui`

Exit code: 0 (Playwright 0, Vitest 0). Cases: 33. Passed: 33. Failed: 0.

Traces and screenshots: `artifacts/test-results/`. Open a trace with `npx playwright show-trace <path>/trace.zip`.

| Id | Case | Result | First failure |
|---|---|---|---|
| G01 | G01 a program is drawn only inside the frame, never in the application document | PASS |  |
| G02 | G02 the frame has sandbox="allow-scripts" exactly, an empty allow and referrerpolicy="no-referrer" | PASS |  |
| G03 | G03 code in the frame cannot read cookies, storage, the parent DOM or the top location | PASS |  |
| G04 | G04 the frame cannot make a network request: fetch, image, font, style, nested frame, form | PASS |  |
| G05 | G05 HTML or script text in any prop shows as text and never becomes an element or runs | PASS |  |
| G06 | G06 a component outside the catalogue (Script, HtmlArtifact, Iframe) is dropped and the rest renders | PASS |  |
| G07 | G07 Query, Mutation and @Run run nothing: no request, no bridge message but ready and resize | PASS |  |
| G08 | G08 a javascript:, data:, vbscript: or relative PageLink is refused under the frame, with the URL shown | PASS |  |
| G09 | G09 an http(s) PageLink opens only from the application Open button, in a tab without opener | PASS |  |
| G10 | G10 a message from another window, another frame, or a non-null origin does not drive the bridge | PASS |  |
| G11 | G11 unknown methods and messages over 4 KiB are dropped; after 200 messages the frame is ignored | PASS |  |
| G12 | G12 a program over 32 KiB, a parse failure or an empty result shows as a code block with the program text | PASS |  |
| G12 | G12 a truncated program (unterminated string, unresolved references) shows as a code block, not a blank frame | PASS |  |
| G13 | G13 a huge or deep program is capped (200 rows, 50 bars, 8 levels), the panel stays responsive, Stop removes the frame | PASS |  |
| G14 | G14 a streaming answer shows a placeholder until the fence closes, then mounts one frame once | PASS |  |
| G15 | G15 without interactive, AssistantMessageContent shows the fence as a code block and mounts no frame | PASS |  |
| G15 | G15 only the signed-in panel and the admin conversation view pass interactive (source check) | PASS |  |
| G16 | G16 the prompt section is checked by Vitest (server/assistant/openuiPrompt.gate.test.ts) | PASS |  |
| G17 | G17 the frame follows the app theme: what it paints behind its text matches the theme and the text contrasts | PASS |  |
| G17 | G17 control: the theme check is red for a frame that does not follow the theme (harness-only frame) | PASS |  |
| G16 | G16 is present once for a signed-in ask run with ASSISTANT_INTERACTIVE_ANSWERS=1, and lists the catalogue | PASS |  |
| G16 | G16 is absent for a public-site ask run even with ASSISTANT_INTERACTIVE_ANSWERS=1 | PASS |  |
| G16 | G16 is present once for a signed-in ask run with ASSISTANT_INTERACTIVE_ANSWERS=true, and lists the catalogue | PASS |  |
| G16 | G16 is absent for a public-site ask run even with ASSISTANT_INTERACTIVE_ANSWERS=true | PASS |  |
| G16 | G16 is absent for a signed-in ask run when ASSISTANT_INTERACTIVE_ANSWERS is unset | PASS |  |
| G16 | G16 is absent for a signed-in ask run when ASSISTANT_INTERACTIVE_ANSWERS is empty | PASS |  |
| G16 | G16 is present once for a signed-in agent run with ASSISTANT_INTERACTIVE_ANSWERS=1, and lists the catalogue | PASS |  |
| G16 | G16 is absent for a public-site agent run even with ASSISTANT_INTERACTIVE_ANSWERS=1 | PASS |  |
| G16 | G16 is present once for a signed-in agent run with ASSISTANT_INTERACTIVE_ANSWERS=true, and lists the catalogue | PASS |  |
| G16 | G16 is absent for a public-site agent run even with ASSISTANT_INTERACTIVE_ANSWERS=true | PASS |  |
| G16 | G16 is absent for a signed-in agent run when ASSISTANT_INTERACTIVE_ANSWERS is unset | PASS |  |
| G16 | G16 is absent for a signed-in agent run when ASSISTANT_INTERACTIVE_ANSWERS is empty | PASS |  |
| G16 | G16 no section of any other heading teaches the format when the setting is off | PASS |  |
