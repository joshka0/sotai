import matter from "gray-matter";
import { normalizeTag } from "../indexV2/parse.js";
import { renamedNormalized } from './body.js';

export { matter };


// ---------------------------------------------------------------------------
// Rename: the front matter
// ---------------------------------------------------------------------------

export const FM_KEYS = ['tags', 'labels'] as const;


export interface FmBlock {
  eol: string;
  open: string;
  close: string;
  lines: string[];
  /** Offset in the raw text right after the closing line's eol. */
  end: number;
}


/** The leading `---` block of `raw`, or undefined when there is none or it is never closed. */
export function locateFrontmatter(raw: string): FmBlock | undefined {
  const first = /^(---[ \t]*)(\r?\n)/.exec(raw);

  if (!first) return undefined;
  const lines: string[] = [];
  let pos = first[0].length;

  while (pos <= raw.length) {
    const nl = raw.indexOf('\n', pos);
    const lineEnd = nl === -1 ? raw.length : nl;
    const line = raw.slice(pos, lineEnd).replace(/\r$/, '');
    const next = nl === -1 ? raw.length : nl + 1;

    if (/^---[ \t]*$/.test(line)) return { eol: first[2], open: first[1], close: line, lines, end: next };
    lines.push(line);

    if (nl === -1) break;
    pos = next;
  }

  return undefined;
}


/** [start, end) line range of the top-level entry `key:` (its indented / `- ` continuation lines included), or undefined unless there is exactly one. */
export function entryRange(lines: string[], key: string): [number, number] | undefined {
  const keyRe = new RegExp(`^${key}[ \\t]*:(?:[ \\t]|$)`);
  const found: Array<[number, number]> = [];

  for (let i = 0; i < lines.length; i++) {
    if (!keyRe.test(lines[i])) continue;
    const inline = lines[i].slice(lines[i].indexOf(':') + 1).trim();
    let end = i + 1;

    for (let j = i + 1; j < lines.length; j++) {
      const line = lines[j];

      if (/^[ \t]+\S/.test(line) || (inline === '' && /^-(?:[ \t]|$)/.test(line))) {
        end = j + 1;
        continue;
      }

      if (line.trim() === '') continue;
      break;
    }

    found.push([i, end]);
    i = end - 1;
  }

  return found.length === 1 ? found[0] : undefined;
}


/** A YAML scalar for a tag item: plain when it surely reads back as the same string, double-quoted otherwise. */
export function yamlScalar(value: unknown): string {
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  const s = String(value);

  return /^\p{L}[\p{L}\p{N}_\-/]*$/u.test(s) && !/^(?:true|false|null)$/i.test(s) ? s : JSON.stringify(s);
}


/** `a: v` -> the parsed `v` (undefined when it does not parse). */
export function parseScalar(text: string): unknown {
  try {
    return (matter(`---\nv: ${text}\n---\n`, {}).data as { v?: unknown }).v;
  } catch {
    return undefined;
  }
}


/** One tag item (a string or a number) renamed, keeping a leading `#` it was written with; undefined when it is not under `from`. */
export function renamedItem(item: unknown, from: string, to: string): string | undefined {
  if (typeof item !== 'string' && typeof item !== 'number') return undefined;
  const text = String(item);
  const normalized = normalizeTag(text);

  if (!normalized) return undefined;
  const renamed = renamedNormalized(normalized, from, to);

  if (renamed === undefined) return undefined;
  const plain = text.replace(/^#+/, '');
  const hashes = text.slice(0, text.length - plain.length);
  // Keep the written case after the prefix when the item is plain; otherwise the normalized form.
  const tail = plain.toLowerCase() === normalized && plain.length === normalized.length ? plain.slice(from.length) : normalized.slice(from.length);

  return `${hashes}${to}${tail}`;
}


/** The new value of a `tags:`/`labels:` value, or undefined when nothing in it is under `from`. */
export function renamedValue(value: unknown, from: string, to: string): unknown {
  if (Array.isArray(value)) {
    let changed = false;

    const next = value.map((item) => {
      const r = renamedItem(item, from, to);

      if (r === undefined) return item;
      changed = true;

      return r;
    });

    return changed ? next : undefined;
  }

  if (typeof value === 'string') {
    let changed = false;

    const next = value.replace(/[^\s,]+/g, (token) => {
      const r = renamedItem(token, from, to);

      if (r === undefined) return token;
      changed = true;

      return r;
    });

    return changed ? next : undefined;
  }

  return undefined;
}


/** Splits `text` into the value part and a trailing ` # comment` (YAML needs the space before `#`). */
export function splitComment(text: string): { value: string; comment: string } {
  const m = /^(.*?)(\s+#.*)$/.exec(text);

  return m ? { value: m[1], comment: m[2] } : { value: text, comment: '' };
}


export function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => {
    if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) {
      return Object.fromEntries(Object.keys(v as Record<string, unknown>).sort().map((k) => [k, (v as Record<string, unknown>)[k]]));
    }

    return v;
  });
}


/**
 * The new lines of one entry (`tags:`), keeping its style; undefined when it cannot be rendered.
 * `newValue` is the whole new value (flow lists and strings are written from it); `extras` are the
 * items a block list gets appended after its last item (they are already part of `newValue`).
 */
export function renderEntry(entry: string[], newValue: unknown, from: string, to: string, extras: readonly unknown[] = []): string[] | undefined {
  const firstColon = entry[0].indexOf(':');
  const head = entry[0].slice(0, firstColon + 1);
  const inlineRaw = entry[0].slice(firstColon + 1);
  const inline = splitComment(inlineRaw.trim());

  if (inline.value === '') {
    // Block list: rewrite only the `- item` lines whose item changes; comments and everything else stay.
    let prefix = '  - ';

    const out = entry.map((line, i) => {
      if (i === 0) return line;
      const m = /^(\s*-\s+)(.*)$/.exec(line);

      if (!m) return line;
      prefix = m[1];
      const { value, comment } = splitComment(m[2].trim());
      const item = parseScalar(value);
      const renamed = renamedItem(item, from, to);

      return renamed === undefined ? line : `${m[1]}${yamlScalar(renamed)}${comment}`;
    });

    return [...out, ...extras.map((item) => `${prefix}${yamlScalar(item)}`)];
  }

  if (Array.isArray(newValue)) {
    // Flow list (possibly wrapped over several lines): one line again.
    const comment = entry.length === 1 ? inline.comment : '';

    return [`${head} [${newValue.map(yamlScalar).join(', ')}]${comment}`];
  }

  if (typeof newValue === 'string' && entry.length === 1) {
    // A string of tags: keep the quoting it was written with; a plain one stays plain when that reads back the same.
    const rendered = inline.value.startsWith('"')
      ? JSON.stringify(newValue)
      : inline.value.startsWith("'")
        ? `'${newValue.replace(/'/g, "''")}'`
        : /^\p{L}[\p{L}\p{N}_\-/, ]*$/u.test(newValue) && !/^(?:true|false|null)$/i.test(newValue)
          ? newValue
          : JSON.stringify(newValue);

    return [`${head} ${rendered}${inline.comment}`];
  }

  return undefined;
}


/**
 * The file text with the tag renamed in its `tags:` / `labels:` front matter, or
 * undefined when the front matter has nothing under `from` or cannot be edited
 * safely (unparseable block, an entry in a shape this does not handle, or a
 * result that does not parse back to the expected data).
 *
 * `labels:` is a synonym of `tags:` that Sotai reads; a rename edits each key
 * that holds the tag IN PLACE, under the key that holds it, with its own style
 * (owner's rule: Sotai never deletes or migrates an existing `labels:` key, and
 * never touches a key the rename does not change). The renamed items of an
 * entry are edited one by one.
 */
export function renameTagInFrontmatter(raw: string, from: string, to: string): string | undefined {
  const block = locateFrontmatter(raw);

  if (!block) return undefined;
  let original: Record<string, unknown>;

  try {
    original = structuredClone(matter(raw, {}).data) as Record<string, unknown>;
  } catch {
    return undefined;
  }

  const has = (key: string): boolean => Object.prototype.hasOwnProperty.call(original, key);
  const expected: Record<string, unknown> = { ...original };
  const lines = [...block.lines];
  const edits: Array<{ range: [number, number]; replacement: string[] }> = [];

  for (const key of ['tags', 'labels'] as const) {
    if (!has(key)) continue;
    const next = renamedValue(original[key], from, to);

    if (next === undefined) continue;
    const range = entryRange(lines, key);

    if (!range) return undefined;
    const replacement = renderEntry(lines.slice(range[0], range[1]), next, from, to);

    if (!replacement) return undefined;
    expected[key] = next;
    edits.push({ range, replacement });
  }

  if (edits.length === 0) return undefined;

  edits.sort((a, b) => b.range[0] - a.range[0]);

  for (const { range, replacement } of edits) lines.splice(range[0], range[1] - range[0], ...replacement);
  const candidate = `${block.open}${block.eol}${lines.map((l) => `${l}${block.eol}`).join('')}${block.close}${block.eol}${raw.slice(block.end)}`;

  try {
    const check = matter(candidate, {});

    if (canonical(check.data) !== canonical(expected)) return undefined;
  } catch {
    return undefined;
  }

  return candidate;
}

