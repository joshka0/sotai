import { FONT_FAMILY } from '@excalidraw/common';
import { getFrameLikeTitle } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import type { BoardFontText } from '../boardFontSelection';
import { abortable } from './abortable';

const FONT_WAIT_MS = 30_000;

interface FontRequest { key: string; texts: BoardFontText[]; controller: AbortController; timer: ReturnType<typeof setTimeout> }

export function createBoardFontGate(doc: Document, signal: AbortSignal, callbacks: {
  onPending: (pending: boolean) => void;
  onReady: () => void;
  onFailed: () => void;
}) {
  let closed = false;
  let readyKey = JSON.stringify([]);
  let pending: FontRequest | null = null;

  const cancel = () => {
    if (!pending) return false;
    const request = pending;
    pending = null;
    clearTimeout(request.timer);
    request.key = '';
    request.texts = [];
    request.controller.abort();

    return true;
  };

  const load = async (request: FontRequest) => {
    try {
      const { loadBoardFonts } = await abortable(import('./fonts'), request.controller.signal);

      if (closed || signal.aborted || pending !== request) return;
      const loading = loadBoardFonts(request.texts, doc, request.controller.signal);
      request.texts = [];
      await loading;

      if (closed || signal.aborted || pending !== request) return;
      clearTimeout(request.timer);
      pending = null;
      readyKey = request.key;
      request.key = '';
      callbacks.onPending(false);
      callbacks.onReady();
    } catch {
      if (closed || signal.aborted || pending !== request) return;
      clearTimeout(request.timer);
      pending = null;
      request.key = '';
      request.texts = [];
      callbacks.onFailed();
    }
  };

  return {
    ensure(elements: readonly ExcalidrawElement[]): boolean {
      if (closed || signal.aborted) return false;

      const texts = elements.flatMap(element => {
        if (element.isDeleted) return [];

        if (element.type === 'text') return [{ fontFamily: element.fontFamily, text: element.text }];

        if (element.type === 'frame' || element.type === 'magicframe') {
          return [{ fontFamily: FONT_FAMILY.Assistant, text: getFrameLikeTitle(element) }];
        }

        return [];
      });

      const key = JSON.stringify(texts);

      if (key === readyKey) {
        if (cancel()) callbacks.onPending(false);

        return true;
      }

      if (pending?.key === key) return false;
      cancel();

      if (!texts.length) {
        readyKey = key;
        callbacks.onPending(false);

        return true;
      }

      const controller = new AbortController();

      const timer = setTimeout(() => {
        if (closed || signal.aborted || pending?.controller !== controller) return;
        const request = pending;
        pending = null;
        request.key = '';
        request.texts = [];
        controller.abort();
        callbacks.onFailed();
      }, FONT_WAIT_MS);

      const request = { key, texts, controller, timer };
      pending = request;
      callbacks.onPending(true);
      void load(request);

      return false;
    },
    isPending: () => pending !== null,
    close() {
      if (closed) return;
      closed = true;
      cancel();
      readyKey = '';
    },
  };
}
