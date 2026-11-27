export function interceptNativeLink(event: Event): void {
  if (!(event instanceof MouseEvent)) return;
  const element = event.currentTarget;
  const link = event.target instanceof Element ? event.target.closest('a') : null;

  if (!(element instanceof Element) || !link || !element.contains(link)) return;
  let url: URL;

  try {
    url = new URL(link.href);
  } catch {
    event.stopPropagation();

    return;
  }

  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    (link.target && link.target !== '_self') ||
    link.hasAttribute('download') ||
    url.origin !== window.location.origin
  ) {
    event.stopPropagation();

    return;
  }

  event.preventDefault();
}
