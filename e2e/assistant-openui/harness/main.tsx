// Serves the real frame module and the real AssistantMessageContent, unchanged, to the
// browser. The specs drive them through `window.harness` and observe the result in
// the application document and inside the frame.
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import '../../../web/src/app/i18n/register';
import { mountAnswerFrame, type AnswerFrameHandle } from '../../../web/src/app/ui/openui/answerFrame';
import { AssistantMessageContent } from '../../../web/src/app/assistant/AssistantMessageContent';

interface SeenMessage { method: unknown; fromAnswerFrame: boolean; origin: string; size: number }

const state = {
  /** Every iframe element ever added to the application document (MutationObserver). */
  frameAdds: 0,
  pings: 0,
  openLink: [] as Array<{ url: string; allowed: boolean }>,
  failed: [] as string[],
  /** Every message event the application window received, seen first (capture phase). */
  messages: [] as SeenMessage[],
};

const answerFrames = () => Array.from(document.querySelectorAll<HTMLIFrameElement>('iframe[data-testid="assistant-openui-frame"]'));

new MutationObserver(records => {
  for (const record of records) for (const node of Array.from(record.addedNodes)) {
    if (!(node instanceof Element)) continue;

    if (node.tagName === 'IFRAME') state.frameAdds++;
    state.frameAdds += node.querySelectorAll('iframe').length;
  }
}).observe(document.documentElement, { childList: true, subtree: true });

window.addEventListener('message', event => {
  let size = 0;

  try { size = JSON.stringify(event.data)?.length ?? 0; } catch { size = -1; }

  const fromAnswerFrame = answerFrames().some(f => f.contentWindow !== null && f.contentWindow === event.source);
  state.messages.push({ method: (event.data as { method?: unknown } | null)?.method, fromAnswerFrame, origin: event.origin, size });
}, { capture: true });

const ping = document.getElementById('ping')!;

ping.addEventListener('click', () => {
  state.pings++;
  document.getElementById('pings')!.textContent = String(state.pings);
});

let moduleHandle: AnswerFrameHandle | null = null;

let reactRoot: Root | null = null;

const harness = {
  state,
  answerFrames,
  /** Mounts one frame through the framework-free module and records its callbacks. */
  mount(program: string, theme: 'light' | 'dark' = 'light') {
    moduleHandle?.destroy();
    const host = document.getElementById('module-host')!;
    moduleHandle = mountAnswerFrame(host, {
      program,
      theme,
      onOpenLink: request => { state.openLink.push({ url: request.url, allowed: request.allowed }); },
      onFailed: reason => { state.failed.push(reason); },
    });
  },
  destroy() { moduleHandle?.destroy(); moduleHandle = null; },
  /** Renders an assistant answer through AssistantMessageContent, synchronously. */
  render(text: string, interactive?: boolean) {
    reactRoot ??= createRoot(document.getElementById('react-host')!);
    const props = interactive === undefined ? { text } : { text, interactive };
    flushSync(() => reactRoot!.render(<AssistantMessageContent {...props} />));
  },
  /** The same, without waiting for React to commit (a case measures the panel meanwhile). */
  renderAsync(text: string, interactive: boolean) {
    reactRoot ??= createRoot(document.getElementById('react-host')!);
    reactRoot.render(<AssistantMessageContent text={text} interactive={interactive} />);
  },
  /** Longest gap between timer ticks over `ms`: a frozen main thread shows a long gap. */
  async maxTimerGap(ms: number): Promise<number> {
    let last = performance.now();
    let worst = 0;
    const end = last + ms;

    while (performance.now() < end) {
      await new Promise(resolve => setTimeout(resolve, 10));
      const now = performance.now();
      worst = Math.max(worst, now - last);
      last = now;
    }

    return Math.round(worst);
  },
  /** Posts `message` to this window from a frame or window that is not the answer frame. */
  postFromForeign(kind: 'sandboxed-frame' | 'same-origin-frame' | 'other-window', message: unknown) {
    const script = `<script>(${kind === 'other-window' ? 'opener' : 'parent'}).postMessage(${JSON.stringify(message)}, '*')<\/script>`;

    if (kind === 'other-window') {
      const w = window.open('', '_blank');

      if (!w) throw new Error('the harness could not open a second window');
      w.document.write(script);
      w.document.close();
      setTimeout(() => w.close(), 1000);

      return;
    }

    const frame = document.createElement('iframe');
    frame.dataset.foreign = kind;

    if (kind === 'sandboxed-frame') frame.setAttribute('sandbox', 'allow-scripts');
    frame.srcdoc = script;
    document.body.append(frame);
  },
};

(window as unknown as { harness: typeof harness }).harness = harness;
