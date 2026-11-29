// ADR 0048: the ONLY code that puts an assistant answer program into a frame.
// Framework-free, shared by both builds; React (and later Foldkit) wrap it.
//
// The frame: sandbox="allow-scripts" and nothing else (opaque origin, no
// cookies, storage or parent DOM), an empty `allow`, no referrer, and a meta
// CSP that blocks every request. Its only script is our renderer bundle. The
// program arrives as a string by postMessage and is never put in the srcdoc.
import frameScript from 'virtual:sotai-openui-frame';
import { OPENUI_LIMITS, isOpenableAnswerUrl, openuiFrameMessageSchema, type OpenuiRenderMessage } from '@shared/assistantOpenui';
import { FRAME_CSS } from './frameStyles';

export interface AnswerFrameOptions {
  program: string;
  theme: 'light' | 'dark';
  /** A link request from the program; `allowed` is false for anything but an absolute http(s) URL. */
  onOpenLink(request: { url: string; allowed: boolean }): void;
  /** The program cannot be drawn (too large, parse failure, empty); the caller shows the code. */
  onFailed(reason: string): void;
}

export interface AnswerFrameHandle {
  readonly iframe: HTMLIFrameElement;
  destroy(): void;
}

export const ANSWER_FRAME_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data:',
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "frame-src 'none'",
].join('; ');

export const ANSWER_FRAME_SANDBOX = 'allow-scripts';

function srcdoc(): string {
  return (
    '<!doctype html><html><head><meta charset="utf-8">' +
    `<meta http-equiv="Content-Security-Policy" content="${ANSWER_FRAME_CSP}">` +
    `<style>${FRAME_CSS}</style></head><body><main id="answer"></main>` +
    `<script>${frameScript}</script></body></html>`
  );
}

const byteLength = (s: string) => new TextEncoder().encode(s).length;

export function mountAnswerFrame(container: HTMLElement, options: AnswerFrameOptions): AnswerFrameHandle {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', ANSWER_FRAME_SANDBOX);
  iframe.setAttribute('allow', '');
  iframe.setAttribute('referrerpolicy', 'no-referrer');
  iframe.setAttribute('title', 'Interactive answer');
  iframe.dataset.testid = 'assistant-openui-frame';
  iframe.style.cssText = 'display:block;width:100%;height:48px;border:0';

  let destroyed = false;
  let messages = 0;
  let sentRender = false;

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    window.removeEventListener('message', onMessage);
    iframe.remove();
  };

  const failed = (reason: string) => {
    destroy();
    options.onFailed(reason);
  };

  if (byteLength(options.program) > OPENUI_LIMITS.maxProgramBytes) {
    queueMicrotask(() => options.onFailed('too-large'));

    return { iframe, destroy };
  }

  function onMessage(event: MessageEvent) {
    // Only our own frame, whose origin is opaque, may drive the bridge (G10).
    if (destroyed || event.source !== iframe.contentWindow || event.origin !== 'null') return;

    if (++messages > OPENUI_LIMITS.maxMessagesPerFrame) return; // G11
    let size = Infinity;

    try {
      size = byteLength(JSON.stringify(event.data));
    } catch {
      return;
    }

    if (size > OPENUI_LIMITS.maxMessageBytes) return;
    const parsed = openuiFrameMessageSchema.safeParse(event.data);

    if (!parsed.success) return;
    const message = parsed.data;

    switch (message.method) {
      case 'ready': {
        if (sentRender) return;
        sentRender = true;
        const render: OpenuiRenderMessage = { method: 'render', program: options.program, theme: options.theme };
        // An opaque-origin frame can only be addressed with "*"; the source check above pins the window.
        iframe.contentWindow?.postMessage(render, '*');

        return;
      }

      case 'resize':
        iframe.style.height = `${Math.min(OPENUI_LIMITS.maxFrameHeight, Math.max(24, Math.ceil(message.params.height)))}px`;

        return;
      case 'openLink':
        options.onOpenLink({ url: message.params.url, allowed: isOpenableAnswerUrl(message.params.url) });

        return;
      case 'failed':
        failed(message.params.reason);

        return;
    }
  }

  window.addEventListener('message', onMessage);
  iframe.srcdoc = srcdoc();
  container.append(iframe);

  return { iframe, destroy };
}

/** Opens a confirmed answer link in a new tab without an opener. */
export function openAnswerLink(url: string): void {
  if (!isOpenableAnswerUrl(url)) return;
  window.open(url, '_blank', 'noopener,noreferrer');
}
