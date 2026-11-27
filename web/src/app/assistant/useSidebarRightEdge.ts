import { useState, useEffect } from 'react';

/**
 * Where the visible sidebar ends (viewport px), or 0 when it's hidden
 * (collapsed on desktop, or the <md drawer). The panel docks just right of
 * it so the page tree stays clickable while the chat is open — the owner
 * navigates page-to-page with the panel up. Measured from the DOM
 * (Sidebar's own width/collapse state lives there) via ResizeObserver, so it
 * follows drag-resize and collapse without prop plumbing across the app.
 */
export function useSidebarRightEdge(): number {
  const [edge, setEdge] = useState(0);
  useEffect(() => {
    let observer: ResizeObserver | null = null;
    let observed: Element | null = null;

    const measure = () => {
      const el = document.querySelector('[data-sotai-sidebar]');

      if (el !== observed) {
        observer?.disconnect();
        observed = el;

        if (el && typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(measure);
          observer.observe(el);
        }
      }

      if (!el) {
        setEdge(0);

        return;
      }

      const rect = el.getBoundingClientRect();
      // md+ only: the mobile drawer is position:fixed and overlays content.
      const desktop = window.matchMedia('(min-width: 768px)').matches;
      const visible = desktop && rect.width > 0 && getComputedStyle(el).position !== 'fixed';
      setEdge(visible ? Math.round(rect.right) : 0);
    };

    measure();
    window.addEventListener('resize', measure);
    // Sidebar mounts/unmounts with the space route — re-find it after route changes.
    const mo = new MutationObserver(measure);
    mo.observe(document.body, { childList: true, subtree: false });

    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
      mo.disconnect();
    };
  }, []);

  return edge;
}
