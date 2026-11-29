/**
 * Rewrites the stored markers of the old product name to their current form. Stored pages,
 * old exports and offline clients hold these markers, so the data migration and the
 * parsers both use this function. Every replacement keeps the length of the text.
 *
 * It reads structure: a page may quote a marker in code or prose, and that text stays.
 */
const FRONTMATTER_KEY = /^folio(:[ \t]*["']?(?:table|form)["']?[ \t]*(?:#.*)?)$/;

const COMMENT = /^([ \t]*<!--[ \t]*)folio((?::table:(?:begin|end)|-(?:id|order|title|icon):[^>]*?)[ \t]*-->[ \t]*)$/;

const TABLE_ATTRIBUTE = /^([ \t]*\[\/\/\]:[ \t]*#[ \t]*\([ \t]*)folio(-table:[^)]*\)[ \t]*)$/;

const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

const HTML_TAG = /<[a-zA-Z](?:[^<>"']|"[^"]*"|'[^']*')*>/g;

const ATTRIBUTE = /(\s+)([^\s=/>]+)(\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/g;

function rewriteTags(text: string): string {
  return text.replace(HTML_TAG, (tag) =>
    tag.replace(ATTRIBUTE, (_all, space: string, name: string, assignment: string | undefined) =>
      space + name.replace(/^data-folio-/, 'data-sotai-') +
      (name === 'class'
        ? (assignment ?? '').replace(/(^|[\s"'])folio-/g, '$1sotai-')
        : assignment ?? ''),
    ),
  );
}

/** Rewrites selector tokens only. Declaration values, strings and comments stay data. */
export function rewriteLegacyCss(text: string): string {
  const tokens = /\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|[{};]|\.folio-[\w-]+|\[data-folio-[\w-]+/g;
  const edits: Array<{ at: number; token: string }> = [];
  let selectors: Array<{ at: number; token: string }> = [];

  for (const match of text.matchAll(tokens)) {
    const token = match[0];

    if (token === '{') {
      edits.push(...selectors);
      selectors = [];
    } else if (token === '}' || token === ';') {
      selectors = [];
    } else if (token.startsWith('.folio-') || token.startsWith('[data-folio-')) {
      selectors.push({ at: match.index, token });
    }
  }

  let result = text;

  for (let index = edits.length - 1; index >= 0; index -= 1) {
    const { at, token } = edits[index];
    result = result.slice(0, at) + token.replace('folio', 'sotai') + result.slice(at + token.length);
  }

  return result;
}

/** Rewrites the tags of a line and leaves its inline code spans as they are. */
function rewriteOutsideInlineCode(line: string): string {
  if (!line.includes('<')) return line;
  let result = '';
  let at = 0;

  while (at < line.length) {
    const open = line.indexOf('`', at);

    if (open < 0) break;
    let width = 1;

    while (line[open + width] === '`') width += 1;
    const ticks = '`'.repeat(width);
    let close = line.indexOf(ticks, open + width);

    while (close >= 0 && (line[close + width] === '`' || line[close - 1] === '`')) {
      close = line.indexOf(ticks, close + 1);
    }

    if (close < 0) break;
    result += rewriteTags(line.slice(at, open)) + line.slice(open, close + width);
    at = close + width;
  }

  return result + rewriteTags(line.slice(at));
}

/** The width of a backtick run that the line opens and does not close, or 0. */
function danglingTicks(line: string): number {
  const runs = [...line.matchAll(/`+/g)].map((run) => run[0].length);

  for (let i = 0; i < runs.length; i += 1) {
    const close = runs.indexOf(runs[i], i + 1);

    if (close < 0) return runs[i];
    i = close;
  }

  return 0;
}

/** The index of the line that closes an inline code span, within its paragraph, or -1. */
function spanEnd(parts: string[], from: number, width: number): number {
  for (let j = from + 2; j < parts.length; j += 2) {
    if (parts[j].trim() === '' || FENCE.test(parts[j])) return -1;

    if ([...parts[j].matchAll(/`+/g)].some((run) => run[0].length === width)) return j;
  }

  return -1;
}

function rewriteLine(line: string): string {
  const comment = COMMENT.exec(line);

  if (comment) return `${comment[1]}sotai${comment[2]}`;
  const attribute = TABLE_ATTRIBUTE.exec(line);

  if (attribute) return `${attribute[1]}sotai${attribute[2]}`;

  return rewriteOutsideInlineCode(line);
}

export const LEGACY_KIND_KEY = 'folio';

/**
 * True when `folio: table` or `folio: form` is this file's kind marker, in its old form. With a `sotai` key beside it,
 * a `folio` key is a property of the page like any other.
 */
export function hasLegacyKindMarker(kind: string, data: { folio?: unknown; sotai?: unknown }): boolean {
  return data.folio === kind && !Object.hasOwn(data, 'sotai');
}

/** True when the leading block, which starts at `parts[2]`, has a top-level `sotai` key. */
function hasCurrentKey(parts: string[]): boolean {
  for (let i = 2; i < parts.length && parts[i] !== '---'; i += 2) {
    if (/^(?:sotai|"sotai"|'sotai')[ \t]*:(?:[ \t]|$)/.test(parts[i])) return true;
  }

  return false;
}

export function rewriteLegacyMarkers(text: string): string {
  if (!text.includes('folio')) return text;
  const parts = text.split(/(\r?\n)/);
  let fence: { mark: string; width: number } | null = null;
  let inFrontmatter = parts[0] === '---';
  // A block that already has the current key keeps any `folio` line: that one is a property of the page.
  let rewriteKey = inFrontmatter && !hasCurrentKey(parts);
  let spanUntil = -1;

  for (let i = inFrontmatter ? 2 : 0; i < parts.length; i += 2) {
    const line = parts[i];

    if (inFrontmatter) {
      if (line === '---') {
        inFrontmatter = false;
        continue;
      }

      const key = rewriteKey ? FRONTMATTER_KEY.exec(line) : null;

      if (key) {
        parts[i] = `sotai${key[1]}`;
        rewriteKey = false;
      }

      continue;
    }

    const opened = FENCE.exec(line);

    if (fence) {
      const closes =
        opened !== null &&
        opened[1][0] === fence.mark &&
        opened[1].length >= fence.width &&
        opened[2].trim() === '';

      if (closes) fence = null;
      continue;
    }

    if (opened) {
      fence = { mark: opened[1][0], width: opened[1].length };
      continue;
    }

    if (i <= spanUntil) continue;
    const width = danglingTicks(line);
    const end = width > 0 ? spanEnd(parts, i, width) : -1;

    if (end >= 0) {
      spanUntil = end;
      continue;
    }

    parts[i] = rewriteLine(line);
  }

  return parts.join('');
}
