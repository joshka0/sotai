/**
 * The small pure helpers the Confluence import shares across its job paths.
 */
import * as path from 'node:path';

export function safeDecodeUriComponent(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text; // a stray % that isn't an escape — the raw text is still a usable filename
  }
}

export function relLink(fromRelPath: string, toRelPath: string): string {
  let r = path.posix.relative(path.posix.dirname('/' + fromRelPath), '/' + toRelPath);

  if (!r.startsWith('.')) r = './' + r;

  return r;
}

export function sanitizeFilenameTail(name: string): string {
  return name.replace(/[^A-Za-z0-9._-]/g, '_');
}

export function guessImageMime(filename: string): string {
  const ext = filename.toLowerCase().split('.').pop() ?? '';
  const map: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp' };

  return map[ext] ?? 'application/octet-stream';
}
