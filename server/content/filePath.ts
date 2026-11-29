export function normalizeFilePath(raw: string): string | undefined {
  if (raw.includes('\0') || raw.includes('\\')) return undefined;
  const segments = raw.split('/').filter((segment) => segment !== '');

  if (segments.length === 0) return undefined;

  if (segments.some((segment) => segment.startsWith('.'))) return undefined;

  if (segments[segments.length - 1].toLowerCase().endsWith('.folio')) return undefined;

  return segments.join('/');
}
