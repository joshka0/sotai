const MD_LINK = /^\[([^\]]*)\]\((\S+)\)$/;

/** `[label](url)` or a bare URL → the two fields spec §3 asks the editor to show. */
export function parseLink(raw: string): { label: string; url: string } {
  const match = MD_LINK.exec(raw.trim());

  if (match) return { label: match[1] ?? '', url: match[2] ?? '' };

  return { label: '', url: raw.trim() };
}

/** Inverse: a labelless link stays a bare URL, so the file keeps its plain form (spec §2.4). */
export function serializeLink(label: string, url: string): string | null {
  const trimmedUrl = url.trim();
  const trimmedLabel = label.trim();

  if (trimmedUrl === '' && trimmedLabel === '') return null;

  if (trimmedLabel === '') return trimmedUrl;

  return `[${trimmedLabel}](${trimmedUrl})`;
}
