/**
 * Does the clipboard's text/plain already read as markdown? Browsers, editors
 * and chat apps put a text/html twin next to copied markdown; converting THAT
 * twin through turndown escapes every `#`, `*`, `_`, `[` — the owner saw a
 * pasted document turn into `\#` / `\*` soup. When the plain text carries
 * markdown structure, it is the better source and must be pasted verbatim.
 */
export function looksLikeMarkdown(text: string): boolean {
  const value = text.trim();

  if (!value) return false;
  const lines = value.split('\n');
  let hits = 0;

  for (const line of lines) {
    if (/^#{1,6}\s+\S/.test(line)) return true;

    if (/^```/.test(line)) return true;

    if (/^\s*([-*+]|\d+\.)\s+\S/.test(line)) hits += 1;
    else if (/^\s*\|.*\|\s*$/.test(line)) hits += 1;
    else if (/^>\s?\S/.test(line)) hits += 1;
    else if (/\[[^\]]+\]\([^)]+\)/.test(line)) hits += 1;
    else if (/(\*\*|__)[^*_]+(\*\*|__)/.test(line)) hits += 1;
    else if (/`[^`]+`/.test(line)) hits += 1;
  }

  return hits >= 2;
}
