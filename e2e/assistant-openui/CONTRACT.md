# Interactive Ask AI answers: contract for the gate

ADR 0048. Failure list: `FAILURE-LIST.md`. The gate tests behaviour through these surfaces only.

## Shared (`shared/assistantOpenui.ts`, exists)

- `splitAnswer(text): AnswerSegment[]` — Markdown and `openui` program segments; `complete: false` for an unclosed fence.
- `openuiCatalogue`, `OPENUI_COMPONENTS`, `OPENUI_LIMITS`, `OPENUI_LANG_CORE_VERSION`, `isOpenableAnswerUrl(url)`.
- Bridge schemas: `openuiRenderMessageSchema` (app → frame), `openuiFrameMessageSchema` (frame → app:
  `ready`, `resize`, `openLink`, `failed`).

## Frame module (`web/src/app/ui/openui/answerFrame.ts`, framework-free)

```ts
export interface AnswerFrameOptions {
  program: string;
  theme: 'light' | 'dark';
  /** Called once an http(s) or refused link request arrives; the caller draws the confirmation. */
  onOpenLink(request: { url: string; allowed: boolean }): void;
  /** Called when the program cannot be drawn (too large, parse failure, empty); the caller shows the code. */
  onFailed(reason: string): void;
}
export interface AnswerFrameHandle { readonly iframe: HTMLIFrameElement; destroy(): void }
/** Appends one sandboxed frame to `container` and renders `program` in it. */
export function mountAnswerFrame(container: HTMLElement, options: AnswerFrameOptions): AnswerFrameHandle;
```

- The iframe has `data-testid="assistant-openui-frame"`, `title="Interactive answer"`.
- Inside the frame, the renderer's root element is `#answer`; it sets `data-state="rendered"` on `<body>` when it
  has drawn, or `data-state="failed"`.

## React (the legacy React build and the `main` island)

- `AssistantMessageContent` gains `interactive?: boolean` (default false). With `interactive`, each complete
  `openui` segment renders `AssistantAnswerUi`; without it, the fence renders as a Markdown code block, as today.
- `AssistantAnswerUi` (`web/src/app/assistant/AssistantAnswerUi.tsx`) draws:
  - `data-testid="assistant-openui"`: the wrapper, with the label "Interactive answer" outside the frame;
  - `data-testid="assistant-openui-stop"`: a button that removes the frame;
  - `data-testid="assistant-openui-placeholder"`: shown for an incomplete (streaming) fence;
  - `data-testid="assistant-openui-fallback"`: a `<pre>` with the program text, after `onFailed`;
  - `data-testid="assistant-openui-link"`: the link confirmation with the full URL as text, and either
    `data-testid="assistant-openui-link-open"` (allowed) or the text "Refused" (not allowed).
- Callers: the signed-in panel (`AssistantMessages.tsx`) and the admin conversation view (`ConversationView.tsx`)
  pass `interactive`. The public panel and the admin analytics cells do not.

## Server

- `assistantPromptSections(context, runMode)` in `server/assistant/context.ts` includes a section that starts with
  `## Interactive answers` only when `ASSISTANT_INTERACTIVE_ANSWERS` is truthy and the run is not a public-site run.

## Harness

Follow `e2e/offline-open-blocked/`: a Vite harness under `e2e/assistant-openui/harness/` with the `@shared` alias
and the frame plugin from `web/vite.config.ts` (`openuiFramePlugin`, exported from `web/vite-plugins/openuiFrame.ts`).
Playwright in Chromium; `npm run gate:assistant-openui` runs it.
