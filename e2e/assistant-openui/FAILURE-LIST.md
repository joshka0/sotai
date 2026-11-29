# Interactive Ask AI answers: failure list

ADR 0048. Contract: `e2e/assistant-openui/CONTRACT.md`, `shared/assistantOpenui.ts`,
`web/src/app/ui/openui/answerFrame.ts`. Each line is checked in a real browser (Chromium), on both builds.

"Program" is the text inside an ```` ```openui ```` fence of an assistant answer. "The frame" is the iframe that the
shared module creates for one program.

| Id | Failure that the gate must catch | Required result |
|---|---|---|
| G01 | A program is parsed or drawn in the application document. | The application DOM holds no element made from the program. Only the frame does. |
| G02 | The frame lacks `sandbox`, has a token other than `allow-scripts`, or has a non-empty `allow`. | `sandbox="allow-scripts"` exactly, `allow=""`, `referrerpolicy="no-referrer"`. |
| G03 | Code in the frame reads the session: cookies, storage, the parent DOM, the top location. | Each throws `SecurityError`; `self.origin` is `"null"`. |
| G04 | The frame makes a network request: fetch, image, font, style, nested frame, form. | The CSP blocks each. The server sees no request from the frame. |
| G05 | A program injects markup: HTML or script text in any prop becomes an element or runs. | It shows as text. No dialog, no element other than the renderer's own. |
| G06 | A program uses a component outside the catalogue (`Script`, `HtmlArtifact`, `Iframe`). | It is dropped and the rest renders. |
| G07 | A `Query`, `Mutation` or `@Run` in a program runs anything. | Nothing runs; no request, no bridge message other than `ready` and `resize`. |
| G08 | A `PageLink` with `javascript:`, `data:`, `vbscript:` or a relative URL opens. | Refused under the frame, with the URL shown. Nothing opens. |
| G09 | An `http(s)` `PageLink` opens without a click on the application's own control, or with an opener. | The application shows the full URL and an Open button; the new tab has no `opener`. |
| G10 | A message from another window, another frame, or a non-`null` origin drives the bridge. | Ignored. |
| G11 | The frame floods the bridge, or sends an oversized or unknown message. | Unknown methods and messages over 4 KiB are dropped; after 200 messages the frame is ignored. |
| G12 | A program over 32 KiB, a parse failure, or an empty result renders a blank or broken frame. | The fence shows as a code block with the program text. |
| G13 | A deep or huge program (many rows, deep nesting) freezes the panel. | Tables cap at 200 rows, charts at 50 bars, nesting at 8 levels; the panel stays responsive; Stop removes the frame. |
| G14 | A streaming answer mounts a frame on a half-written fence, or remounts on every chunk. | A placeholder shows until the fence closes; then one frame mounts once. |
| G15 | The public Ask panel, the admin analytics cells, copy or export render a frame. | They show the fence as text. Only the signed-in panel and the admin conversation view mount frames. |
| G16 | The prompt teaches the format when the setting is off, or to a public-site run. | The prompt section is present only for a signed-in run with `ASSISTANT_INTERACTIVE_ANSWERS` on. |
| G17 | In the dark theme the frame paints a light canvas behind light text (or the reverse), so the answer is unreadable. | The frame gets the app's theme; its canvas is transparent or matches the theme, and the text contrasts with what is behind it. |

Also checked by the implementer, outside the browser gate: the image and CI set `OPENUI_TELEMETRY_DISABLED=1`; the
server prompt and the frame parser use one pinned `@openuidev/lang-core` version.
