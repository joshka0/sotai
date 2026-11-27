import i18next from 'i18next';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import { boardLinkAnchor } from '../boardLinkAnchor';
import { boardLink } from '../boardLink';
import type { FitViewport } from '../boardFit';
import type { Model } from './model';

export function createBoardCanvasLinks(
  canvas: HTMLCanvasElement,
  options: {
    schedule: () => void;
    openLink: (id: string, href: string) => void;
  },
) {
  const doc = canvas.ownerDocument;
  const root = doc.createElement('div');
  root.dataset.boardLinksLayer = '';
  root.className = 'pointer-events-none fixed z-[3] overflow-hidden';
  root.hidden = true;
  canvas.parentElement?.append(root);
  const buttons = new Map<string, HTMLButtonElement>();
  let closed = false;

  const clear = () => {
    root.replaceChildren();
    buttons.clear();
    root.hidden = true;
  };

  const schedule = () => options.schedule();
  doc.defaultView?.addEventListener('scroll', schedule, true);
  doc.defaultView?.addEventListener('resize', schedule);
  i18next.on('languageChanged', schedule);
  i18next.on('initialized', schedule);

  return {
    render(elements: readonly ExcalidrawElement[], viewport: FitViewport, model: Model | null, live: boolean) {
      if (closed || !live || model?.status !== 'ready' || !i18next.isInitialized) {
        clear();

        return;
      }

      const rect = canvas.getBoundingClientRect();

      if (rect.width <= 0 || rect.height <= 0) {
        clear();

        return;
      }

      Object.assign(root.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
      root.hidden = false;
      const wanted = new Set<string>();
      const byId = new Map(elements.map((element) => [element.id, element]));

      for (const element of elements) {
        if (element.isDeleted) continue;
        const href = boardLink(element.link, doc.baseURI);

        if (!href) continue;
        let anchor: { x: number; y: number } | null;

        try {
          anchor = boardLinkAnchor(element, byId, viewport, rect);
        } catch {
          continue;
        }

        if (!anchor) continue;
        const x = (anchor.x + viewport.scrollX) * viewport.zoom;
        const y = (anchor.y + viewport.scrollY) * viewport.zoom;
        wanted.add(element.id);
        let button = buttons.get(element.id);

        if (!button) {
          button = doc.createElement('button');
          button.type = 'button';
          button.dataset.boardCanvasLink = element.id;
          button.textContent = '↗';
          button.className =
            'pointer-events-auto absolute flex h-6 w-6 items-center justify-center rounded border border-border bg-surface text-foreground shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus';
          const current = button;
          button.addEventListener('click', () => {
            const target = current.dataset.href;

            if (target) options.openLink(element.id, target);
          });
          root.append(button);
          buttons.set(element.id, button);
        }

        const kind = String(
          i18next.t(`routes.nativeBoard.elements.kinds.${element.type}`, {
            ns: 'app',
            defaultValue: i18next.t('routes.nativeBoard.elements.kinds.other', { ns: 'app' }),
          }),
        );

        const text = element.type === 'text' ? element.text : element.type === 'frame' || element.type === 'magicframe' ? element.name : null;
        const name = text ? `${kind}: ${text.slice(0, 80)}` : kind;
        const label = String(i18next.t('routes.nativeBoard.elements.openLink', { ns: 'app', name }));
        button.dataset.href = href;
        button.setAttribute('aria-label', label);
        button.title = label;
        button.style.left = `${Math.max(0, Math.min(x, rect.width - 24))}px`;
        button.style.top = `${Math.max(0, Math.min(y, rect.height - 24))}px`;
      }

      let restoreFocus = false;

      for (const [id, button] of buttons)
        if (!wanted.has(id)) {
          if (doc.activeElement === button) restoreFocus = true;
          button.remove();
          buttons.delete(id);
        }

      if (restoreFocus && canvas.isConnected) canvas.focus({ preventScroll: true });
    },
    withdraw: clear,
    close() {
      if (closed) return;
      closed = true;
      clear();
      doc.defaultView?.removeEventListener('scroll', schedule, true);
      doc.defaultView?.removeEventListener('resize', schedule);
      i18next.off('languageChanged', schedule);
      i18next.off('initialized', schedule);
      root.remove();
    },
  };
}
