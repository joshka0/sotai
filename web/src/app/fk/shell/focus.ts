import type { Model } from '../root/model';
import { shellSpace } from './route';

export function focusBeforeSidebarHides(before: Model | null, next: Model): void {
  if (!before?.session || !shellSpace(before.route)) return;
  const active = document.activeElement;
  const shell = document.querySelector('[data-sotai-shell]');

  const sameShell = !!next.session && before.session.reporter === next.session.reporter &&
    before.shell.lifetime === next.shell.lifetime && !!shellSpace(next.route);

  if (!sameShell) {
    const root = document.querySelector('[data-sotai-application]');

    if (shell?.contains(active) && root instanceof HTMLElement) root.focus({ preventScroll: true });

    return;
  }

  const main = document.querySelector('[data-sotai-main]');

  if (before.routeLifetime !== next.routeLifetime && active instanceof Element &&
      (main?.contains(active) || !!active.closest('[data-sotai-route-control]')) && main instanceof HTMLElement) {
    main.focus({ preventScroll: true });
  }

  const desktop = typeof window.matchMedia === 'function'
    ? window.matchMedia('(min-width: 48rem)').matches : window.innerWidth >= 768;

  const hiding = desktop ? !before.shell.collapsed && next.shell.collapsed : before.shell.mobileOpen && !next.shell.mobileOpen;

  if (!hiding) return;
  const sidebar = document.querySelector('[data-sotai-sidebar]');
  const toggle = document.querySelector('[data-sotai-sidebar-toggle]');

  if (sidebar?.contains(document.activeElement) && toggle instanceof HTMLElement) toggle.focus({ preventScroll: true });
}
