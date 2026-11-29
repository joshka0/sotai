# Interactive Ask AI answers gate

This gate checks the cases in [FAILURE-LIST.md](FAILURE-LIST.md) (ADR 0048)
through the surfaces in [CONTRACT.md](CONTRACT.md). It was written from the
contract alone, before and apart from the implementation.

Run from the repository root:

```sh
npm run gate:assistant-openui
npm run gate:assistant-openui -- --grep G08   # one case
```

You need the installed dependencies (`@playwright/test` and its Chromium
headless shell). Free ports: 8741 (Vite harness) and 8742 (request sink).

## What runs

| Part | File | Cases |
|---|---|---|
| Playwright, Chromium headless | [answers.pw.ts](answers.pw.ts) | G01 to G15, and an entry for G16 |
| Vitest | `server/assistant/openuiPrompt.gate.test.ts` | G16 |

- [harness/](harness/) serves the real `web/src/app/ui/openui/answerFrame.ts`
  and the real `AssistantMessageContent` through Vite, with React, the `@shared`
  alias and `openuiFramePlugin()` from `web/vite-plugins/openuiFrame.ts`. The
  specs drive it through `window.harness`: `mount` (the framework-free module,
  callbacks recorded), `render` (AssistantMessageContent with or without
  `interactive`), an iframe counter (MutationObserver), a log of every message
  the application window receives, and a Ping button for responsiveness.
- [sink.mjs](sink.mjs) records every request it receives. "The server sees no
  request" means its list stays empty; each case first proves it is reachable.
- Code "in the frame" runs through Playwright frame handles (DevTools
  protocol), so the frame's CSP applies to what the code does, not to the probe.

## Not covered here

- Copy and export paths of G15 (no surface in the contract); the public panel
  is checked by source, not in a browser.
- A frame navigating itself (`location.href = ...`): a CSP cannot block it, and
  the failure list does not name it.
- The image and CI setting `OPENUI_TELEMETRY_DISABLED=1` and the single pinned
  `@openuidev/lang-core` version (checked by the implementer).

## Evidence

- `report.md`: counts and the first failure of each case.
- `artifacts/results.json`, `artifacts/vitest.json`, `artifacts/run.json`.
- `artifacts/test-results/<case>/trace.zip` and screenshots (not committed).

## G17 mutation check

`harness/index.html` declares `color-scheme` the way `web/src/styles.css` does;
without it the embedder's scheme never differs from the frame's, and a frame
that ignores the theme looks fine. To confirm G17 goes red for such a frame:

```sh
G17_MUTANT_STRIP_COLOR_SCHEME=1 npx playwright test --config e2e/assistant-openui/playwright.config.ts --grep 'G17 the frame'
```

The init script strips every `color-scheme` declaration from the frame's
`srcdoc`. The gate also runs a harness-only mutant frame on every run.
