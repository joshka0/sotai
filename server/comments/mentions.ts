/**
 * The `@handle` tokens of a comment body. The rules are the same as for page
 * text (web/src/markdown/mentions.ts): the handle is 2-32 characters of
 * `[a-z0-9][a-z0-9._-]*`, matched without case, and an `@` after a letter, digit
 * or e-mail character is not a mention. Code is not skipped here: a body is short
 * and a handle that names nobody notifies nobody.
 */
const MIN_HANDLE = 2;

const MAX_HANDLE = 32;

const BLOCKED_BEFORE = /[\p{L}\p{N}_@.+-]/u;

const HANDLE_IN_TEXT = /@([A-Za-z0-9][A-Za-z0-9._-]*)/g;

const TRAILING_PUNCTUATION = /[._-]+$/;

/** The distinct handles of `text`, lower-cased and without `@`. */
export function mentionedHandles(text: string): string[] {
  const handles = new Set<string>();

  for (const match of text.matchAll(HANDLE_IN_TEXT)) {
    const at = match.index;

    if (at > 0 && BLOCKED_BEFORE.test(text[at - 1])) continue;
    const handle = match[1].replace(TRAILING_PUNCTUATION, '');

    if (handle.length >= MIN_HANDLE && handle.length <= MAX_HANDLE) handles.add(handle.toLowerCase());
  }

  return [...handles];
}
