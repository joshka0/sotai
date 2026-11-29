// jsdom lacks four browser APIs that HeroUI (React Aria) calls while it mounts dialogs, popovers, tabs and toasts.
// Without them those components throw on render. Each stub is the smallest "feature absent" answer.
// Node-environment test files have no window, so the stubs apply only when one exists.
if (typeof window !== 'undefined') {
  // Toast and Table observe their size with ResizeObserver.
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  }

  // Popover, Tabs and Dialog read media queries (reduced motion, viewport size); "no query matches" is the desktop default.
  if (typeof window.matchMedia !== 'function') {
    window.matchMedia = ((query: string) => ({ matches: false, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia;
  }

  // React Aria builds selectors with CSS.escape; jsdom has no CSS namespace.
  if (typeof (globalThis as { CSS?: unknown }).CSS === 'undefined') {
    (globalThis as { CSS?: unknown }).CSS = { escape: (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, (c) => `\\${c}`), supports: () => false };
  }

  // Modal and popover exit transitions wait on element animations; "none running" lets them finish at once.
  if (typeof Element.prototype.getAnimations !== 'function') {
    Element.prototype.getAnimations = () => [];
  }

  // HeroUI Pro's ChatConversation scrolls to the bottom with Element.scrollTo in an animation frame; jsdom has none.
  if (typeof Element.prototype.scrollTo !== 'function') {
    Element.prototype.scrollTo = () => {};
  }
}
