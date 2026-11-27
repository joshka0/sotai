export function boardLink(value: string | null | undefined, base: string): string | null {
  if (!value) return null;

  try {
    const url = new URL(value, base);

    return url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'mailto:' ? url.href : null;
  } catch { return null; }
}

export function boardLinkCurrent(element: unknown, href: string, base: string): boolean {
  if (!element || typeof element !== 'object' || Reflect.get(element, 'isDeleted') === true) return false;
  const link = Reflect.get(element, 'link');

  return typeof link === 'string' && boardLink(link, base) === href;
}
