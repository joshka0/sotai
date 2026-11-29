# 0048: Interactive Ask AI answers in a sandboxed frame

Date: 2026-11-12. Status: accepted (first version). Topic: `effect-folio-assistant-generative-ui`.
Builds on ADR 0030 (agent runtime), 0045 (HTML artifacts), 0046.

## Context

The owner wants Ask AI to answer with interactive UI (a table, a bar chart, a choice) where that reads better than
Markdown. A spike on 2026-11-12 (branch `lfs/openui-spike`) compared the projects named "OpenUI" and chose OpenUI
Lang (`@openuidev/lang-core`, MIT). The model writes a short line-based language: `name = Component(args)`. A parser
checks it against components that the host registers, and the host draws the tree. The output holds no script.

Facts from the code and the browser, 2026-11-12:

- A saved answer is one Markdown string (`AssistantMessage.content`). The panel renders it through unified,
  remark-gfm and `rehype-sanitize` with the default schema (`web/src/app/assistant/chatMarkdown.ts`). It has no
  structured blocks. The same component draws the admin conversation view.
- On `main` the signed-in panel and the public panel are React islands inside the Foldkit shell. Both builds draw
  answers with the same React code.
- The ADR 0045 artifact origin does not exist yet: no hostname, no shim, no viewer.
- The session cookie is `SameSite=Lax` (better-auth default; Folio does not override it).
- In Chromium, a frame with `sandbox="allow-scripts"` and without `allow-same-origin` has the origin `null`.
  `document.cookie`, `localStorage`, `parent.document` and `top.location` throw `SecurityError`. Its credentialed
  fetch to the application leaves as `Sec-Fetch-Site: cross-site`, `Origin: null`, **without** the Lax cookie. A
  `<meta>` CSP with `connect-src 'none'` blocks the fetch and an image load outright. (Spike measurements.)
- `@openuidev/lang-core` sends install telemetry from its postinstall script unless `OPENUI_TELEMETRY_DISABLED` or
  `DO_NOT_TRACK` is set. Runtime telemetry is opt-in. A `Query()` in a program calls the host's `toolProvider` when
  the UI renders, without the model; the docs describe no allowlist.

## Options

**Where the generated UI runs.**

1. Our own renderer inside a sandboxed `srcdoc` frame (`allow-scripts` only) on the application page, with a
   `<meta>` CSP. Chosen for the first version.
2. Wait for the ADR 0045 shim on the artifact origin. Rejected for now: the owner wants the feature before the
   artifact hostname exists.
3. Our renderer directly in the application DOM, as React components. Rejected: the parser and renderer then process
   untrusted model output on the docs origin, with the session.

**How the model returns UI.** 1. An `openui` fenced block inside the normal Markdown answer, in the same model call.
Chosen. 2. A `show_ui` tool. 3. A second model call. Both rejected: more calls and latency for the same result.

**Interactivity.** 1. Display and local state (`$variables`) only. No `Query`, no `Mutation`, no `toolProvider`.
Chosen. 2. Read-only queries through the bridge. Later; it needs the ADR 0045 data rule.

## Choice

Owner decisions, 2026-11-12.

- **Why the first version is safe without the separate domain.** ADR 0045 rejected a `srcdoc` frame on the application
  origin because author script would run there. Here no generated code runs at all. The model's output is data:
  our renderer, bundled from our source, parses it and draws it with DOM calls and `textContent`. The sandbox and the
  CSP are the second and third layers, not the only one. What the first version gives up against ADR 0045 is process
  isolation (a busy frame shares the tab's process) and a header CSP. Both matter for author script, not for our
  renderer with size and depth caps.
- **The frame.** One shared module, `web/src/app/ui/openui/`, creates the frame; no other code puts an answer program
  into a frame. The frame has `sandbox="allow-scripts"` and no other token, an empty `allow`, and
  `referrerpolicy="no-referrer"`. Its `srcdoc` holds a `<meta>` CSP: `default-src 'none'`; `script-src
  'unsafe-inline'`; `style-src 'unsafe-inline'`; `img-src data:`; `connect-src 'none'`; `form-action 'none'`;
  `base-uri 'none'`; `frame-src 'none'`. The inline script is our renderer bundle; the program arrives by
  `postMessage` as a string.
- **The catalogue.** `shared/assistantOpenui.ts` defines the components: Answer, Heading, Text, Table, BarChart,
  Choice, PageLink. No prop takes HTML, style, script, or a URL that the frame loads. The server builds the prompt
  section from the same catalogue, and the frame's parser checks against it.
- **The bridge.** Messages from the frame: `ready`, `resize`, `openLink`, and `failed` (the program could not be drawn; the panel shows the fence as code). The application accepts a message only when
  its source is its own frame's window and its origin is `null`, drops unknown methods and messages over 4 KiB,
  and limits each frame to 200 messages. No method returns data. `openLink` shows the full URL under the frame and
  opens only `http:` and `https:` with `noopener`, after a click. Messages to the frame: `render` with the program
  and the theme.
- **Limits.** A program over 32 KiB, or one that the parser rejects, shows as a code block. Tables show at most 200
  rows and charts 50 bars. The frame mounts only when its fence is complete; while an answer streams, the panel
  shows a placeholder. A Stop control removes the frame.
- **Where it renders.** The signed-in Ask AI panel and the admin conversation view. The public Ask panel, the admin
  analytics cells and every other path (copy, export, search) show the fence as text.
- **The prompt.** An instance setting, the environment variable `ASSISTANT_INTERACTIVE_ANSWERS` (default off), adds
  the catalogue section to the system prompt for signed-in runs. A public-site run never gets it.
- **The package.** `@openuidev/lang-core` is pinned to an exact version; the server prompt and the frame parser use
  the same one. CI and the image set `OPENUI_TELEMETRY_DISABLED=1`. The `@openuidev/lang-core/cloud` entry point is
  not imported.
- **Moving to the artifact origin.** When the ADR 0045 shim ships, the shared module posts the program to the shim
  instead of building a `srcdoc` frame. The catalogue, the bridge methods and the failure list stay.
- **Builds.** The legacy React build first, then `main`. On `main` the frame mount lives inside the existing Ask AI React
  island; it adds no new React screen.

## Consequences

- No kernel change, no migration, no new API route. A stored answer keeps its text; an `openui` fence in it is the
  only new format.
- Phishing inside the frame cannot be prevented, only labelled: the panel draws "Interactive answer" outside the
  frame.
- A frame that the renderer cannot finish (a parser bug) can at worst freeze the tab, not read the session.
- AGENTS.md gains an invariant when this ships: an assistant answer program runs only in the shared sandboxed frame,
  and no catalogue component takes HTML, script or a loaded URL.
- Gates: an independent author writes the cases of `e2e/assistant-openui/FAILURE-LIST.md` first, in a real browser.

## Failure list

The list lives in `e2e/assistant-openui/FAILURE-LIST.md` (G01 to G17).
