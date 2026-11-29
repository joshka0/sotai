import i18next from 'i18next';
import type { FitViewport } from '../boardFit';
import { abortable } from './abortable';
import type { Model } from './model';
import type { CanvasResult } from './port';
import { loadBoardTextFonts } from './textFonts';

type Point = { x: number; y: number };

type Draft = {
  token: number;
  model: Model;
  point: Point;
  wrapper: HTMLDivElement;
  input: HTMLTextAreaElement;
  status: HTMLSpanElement;
  button: HTMLButtonElement;
  phase: 'editing' | 'loading' | 'saving' | 'failed';
  composing: boolean;
  finishAfterComposition: boolean;
  compositionTimer: ReturnType<typeof setTimeout> | null;
  controller: AbortController | null;
};

export function createBoardTextInput(canvas: HTMLCanvasElement, signal: AbortSignal, callbacks: {
  viewport: () => FitViewport | null;
  stage: (token: number, model: Model, point: Point, value: string) => number | null;
  started: (token: number) => void;
  ready: (token: number) => boolean;
  cancelled: (token: number) => void;
  failed: (token: number) => void;
  completed: (token: number) => void;
}) {
  const doc = canvas.ownerDocument;
  let sequence = 0;
  let active: Draft | null = null;
  let closed = false;
  const text = (key: string) => String(i18next.t(`routes.nativeBoard.textEditor.${key}`, { ns: 'app' }));

  const labels = () => {
    if (!active) return;
    active.input.setAttribute('aria-label', text('label'));
    active.button.textContent = text(active.phase === 'failed' ? 'retry' : 'done');
    active.status.textContent = active.phase === 'failed' ? text(active.composing ? 'composition' : 'failed') : '';
  };

  i18next.on('languageChanged', labels);

  const position = () => {
    if (!active) return;
    const viewport = callbacks.viewport();

    if (!viewport) return;
    const rect = canvas.getBoundingClientRect();
    const x = rect.left + (active.point.x + viewport.scrollX) * viewport.zoom;
    const y = rect.top + (active.point.y + viewport.scrollY) * viewport.zoom;
    const visual = doc.defaultView?.visualViewport;
    const left = Math.max(rect.left, visual?.offsetLeft ?? rect.left);
    const top = Math.max(rect.top, visual?.offsetTop ?? rect.top);
    const right = Math.min(rect.right, visual ? visual.offsetLeft + visual.width : rect.right);
    const bottom = Math.min(rect.bottom, visual ? visual.offsetTop + visual.height : rect.bottom);
    const anchoredX = Math.max(left, Math.min(x, right - 80));
    const anchoredY = Math.max(top, Math.min(y, bottom - 60));
    active.wrapper.style.left = `${anchoredX}px`;
    active.wrapper.style.top = `${anchoredY}px`;
    active.input.style.fontSize = `${Math.max(10, 20 * viewport.zoom)}px`;
    active.input.style.height = 'auto';
    active.input.style.height = `${Math.max(48, Math.min(active.input.scrollHeight + 4, Math.max(48, bottom - anchoredY - 36)))}px`;
  };

  const win = doc.defaultView;
  win?.addEventListener('scroll', position, true);
  win?.addEventListener('resize', position);
  win?.visualViewport?.addEventListener('scroll', position);
  win?.visualViewport?.addEventListener('resize', position);
  const stage = (draft: Draft) => callbacks.stage(draft.token, draft.model, draft.point, draft.input.value);

  const remove = (draft: Draft) => {
    if (active !== draft) return;
    active = null;

    if (draft.compositionTimer !== null) clearTimeout(draft.compositionTimer);
    draft.controller?.abort();
    const ownsFocus = draft.wrapper.contains(doc.activeElement);
    draft.wrapper.remove();

    if (ownsFocus && !closed && !signal.aborted) canvas.focus({ preventScroll: true });
  };

  const failure = (draft: Draft) => {
    if (active !== draft || closed || signal.aborted) return;
    draft.phase = 'failed';
    draft.button.disabled = false;
    labels();
    callbacks.failed(draft.token);
  };

  const finish = () => {
    const draft = active;

    if (!draft || closed || signal.aborted || draft.phase === 'loading' || draft.phase === 'saving') return;

    if (draft.composing) {
      draft.finishAfterComposition = true;

      if (draft.compositionTimer === null) draft.compositionTimer = setTimeout(() => {
        draft.compositionTimer = null;

        if (active === draft && draft.composing) failure(draft);
      }, 5_000);

      return;
    }

    if (draft.compositionTimer !== null) { clearTimeout(draft.compositionTimer); draft.compositionTimer = null; }

    const accepted = stage(draft);

    if (accepted === null && !draft.input.value) {
      remove(draft);
      callbacks.cancelled(draft.token);

      return;
    }

    draft.phase = 'loading';
    draft.input.readOnly = true;
    draft.button.disabled = true;
    labels();
    const controller = new AbortController();
    draft.controller = controller;
    const abort = () => controller.abort();
    signal.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, 30_000);
    void abortable(loadBoardTextFonts(draft.input.value, doc, controller.signal), controller.signal).then(() => {
      if (active !== draft || closed || signal.aborted) return;
      draft.phase = 'saving';

      if (!callbacks.ready(draft.token)) failure(draft);
    }, () => failure(draft)).finally(() => {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);

      if (draft.controller === controller) draft.controller = null;
    });
  };

  return {
    start(model: Model, point: Point) {
      if (closed || signal.aborted || active || !callbacks.viewport()) return;
      const wrapper = doc.createElement('div');
      const input = doc.createElement('textarea');
      const status = doc.createElement('span');
      const button = doc.createElement('button');
      wrapper.style.cssText = 'position:fixed;z-index:40;display:flex;flex-direction:column;gap:4px;max-width:80vw;background:var(--background, white);padding:4px;box-shadow:0 1px 8px #0003';
      input.style.cssText = 'width:240px;max-width:75vw;min-height:48px;resize:both;color:inherit;background:transparent';
      input.setAttribute('dir', 'auto');
      status.setAttribute('role', 'status');
      button.type = 'button';
      wrapper.append(input, status, button);
      doc.body.append(wrapper);

      const draft: Draft = { token: ++sequence, model, point, wrapper, input, status, button,
        phase: 'editing', composing: false, finishAfterComposition: false, compositionTimer: null, controller: null };

      active = draft;
      input.addEventListener('input', () => { if (active === draft) { stage(draft); position(); } });
      input.addEventListener('compositionstart', () => { draft.composing = true; });
      input.addEventListener('compositionend', () => {
        draft.composing = false;

        if (active !== draft) return;
        stage(draft);

        if (draft.finishAfterComposition) {
          draft.finishAfterComposition = false;
          setTimeout(() => { if (active === draft) finish(); }, 0);
        }
      });
      input.addEventListener('keydown', event => {
        if (event.isComposing || draft.composing) return;

        if (event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey))) {
          event.preventDefault(); finish();
        }
      });
      input.addEventListener('blur', event => {
        if (!(event.relatedTarget instanceof Node) || !wrapper.contains(event.relatedTarget)) finish();
      });
      button.addEventListener('click', finish);
      labels();
      position();
      callbacks.started(draft.token);
      input.focus({ preventScroll: true });
    },
    finish,
    position,
    active: () => active !== null,
    result(token: number, result: CanvasResult) {
      const draft = active;

      if (!draft || draft.token !== token || result.type === 'waiting') return;

      if (result.type === 'history' && !result.skipped) { callbacks.completed(token); remove(draft); }
      else failure(draft);
    },
    close() {
      if (closed) return;
      closed = true;

      if (active) { const draft = active; stage(draft); remove(draft); }

      win?.removeEventListener('scroll', position, true);
      win?.removeEventListener('resize', position);
      win?.visualViewport?.removeEventListener('scroll', position);
      win?.visualViewport?.removeEventListener('resize', position);
      i18next.off('languageChanged', labels);
    },
  };
}
