import type { PageIndexEntry } from '../storage.js';
import type { PageSource, PageSourceOptions } from './markdown.js';

/** Appends `share=<token>` to a `/files/...` URL so a guest holding the link can actually fetch the asset. */
export function withShare(url: string, shareToken: string | undefined): string {
  if (!shareToken) return url;
  const hashIdx = url.indexOf('#');
  const frag = hashIdx === -1 ? '' : url.slice(hashIdx);
  const bare = hashIdx === -1 ? url : url.slice(0, hashIdx);
  const sep = bare.includes('?') ? '&' : '?';

  return `${bare}${sep}share=${encodeURIComponent(shareToken)}${frag}`;
}

/** ADR 0045: an artifact export holds only its title and normal page link. */
export function artifactSourceMarkdown(entry: PageIndexEntry, opts: PageSourceOptions): PageSource {
  const title = entry.title.replace(/[\[\]<>`*_\\]/g, '\\$&');

  return { markdown: `# ${title}\n\n[${title}](${opts.baseUrl}/s/${encodeURIComponent(entry.space)}/p/${encodeURIComponent(entry.id)})`, truncation: null };
}
