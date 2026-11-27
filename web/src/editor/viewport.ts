import { pickAnchor } from './viewportAnchor.pure';

/**
 * The reading position across a mode switch: the inner scroller's offset and
 * the text block at the top of the viewport, restored after the remount.
 */
export interface ViewportSnapshot {
  root: HTMLElement;
  top: number;
  left: number;
  progress: number;
  anchor?: { text: string; offset: number };
}

function editorScroller(root: HTMLElement | null): HTMLElement | null {
  // Both modes have their OWN inner scroller. The old code searched only among
  // the ancestors of `.sotai-editor`, so it remembered the shell, not the place
  // in the document; after a Reading/CodeMirror remount the old node was gone too.
  // In the share view the height of the editor is set by the outer
  // `overflow-auto`: the inner `.sotai-editor__reading` / `.cm-scroller` exist
  // there but do not actually scroll (clientHeight === scrollHeight). So the
  // mere presence of the class is not enough — otherwise we remember their
  // eternal scrollTop=0.
  const isScrollable = (node: HTMLElement): boolean => {
    const overflow = getComputedStyle(node).overflowY;

    return /(auto|scroll)/.test(overflow) && node.scrollHeight > node.clientHeight + 1;
  };

  const own = Array.from(root?.querySelectorAll<HTMLElement>('.sotai-editor__reading, .cm-scroller') ?? []).find(
    isScrollable,
  );

  if (own) return own;

  for (let node = root?.parentElement ?? null; node; node = node.parentElement) {
    if (isScrollable(node)) return node;
  }

  return null;
}

const VIEWPORT_ANCHORS = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,td,th,.cm-line,.cm-md-cell-line';

function normalizeAnchor(text: string | null | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim().slice(0, 96);
}

function captureAnchor(scroller: HTMLElement): ViewportSnapshot['anchor'] {
  const viewport = scroller.getBoundingClientRect();

  const candidates = Array.from(scroller.querySelectorAll<HTMLElement>(VIEWPORT_ANCHORS))
    .map((node) => ({ node, box: node.getBoundingClientRect(), text: normalizeAnchor(node.textContent) }))
    .filter(({ box, text }) => text.length >= 8 && box.bottom > viewport.top + 8 && box.top < viewport.bottom);

  candidates.sort((a, b) => Math.abs(a.box.top - viewport.top - 24) - Math.abs(b.box.top - viewport.top - 24));
  const picked = candidates[0];

  return picked ? { text: picked.text, offset: picked.box.top - viewport.top } : undefined;
}

export function captureViewport(root: HTMLElement | null): ViewportSnapshot | null {
  const scroller = editorScroller(root);

  if (!scroller) return null;
  const range = Math.max(0, scroller.scrollHeight - scroller.clientHeight);

  return {
    root: root!,
    top: scroller.scrollTop,
    left: scroller.scrollLeft,
    progress: range > 0 ? scroller.scrollTop / range : 0,
    anchor: captureAnchor(scroller),
  };
}

export function restoreViewport({ root, top, left, progress, anchor }: ViewportSnapshot): void {
  if (!root.isConnected) return;
  const scroller = editorScroller(root);

  if (!scroller) return;
  const range = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
  // The absolute place is saved first — it is more stable than a percentage
  // when Live and Reading have different heights of images/tables.
  scroller.scrollTop = Math.min(range, top);
  scroller.scrollLeft = left;

  if (anchor) {
    const target = pickAnchor(Array.from(scroller.querySelectorAll<HTMLElement>(VIEWPORT_ANCHORS))
      .map((node) => ({ node, text: normalizeAnchor(node.textContent) })), anchor.text)?.node;

    if (target) {
      const delta = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top - anchor.offset;
      scroller.scrollTop = Math.max(0, Math.min(range, scroller.scrollTop + delta));

      return;
    }
  }

  // If the matching text node does not exist yet (the first layout phase), the
  // absolute top stays; progress is only a fallback for a much shorter document.
  if (top > range && range > 0) scroller.scrollTop = Math.round(progress * range);
}
