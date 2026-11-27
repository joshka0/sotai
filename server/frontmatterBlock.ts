/**
 * The leading front matter block of a file, found by its `---` lines alone:
 * no YAML is parsed, so a block that is not YAML is found the same way.
 * frontmatter.ts edits blocks through it, and splitStoredFile splits a stored
 * file for every transform and copy, which keep such a block byte for byte.
 */

export interface Block {
  eol: string;
  /** The opening `---` line, verbatim (without eol). */
  open: string;
  /** The closing `---` line, verbatim (without eol). */
  close: string;
  lines: string[];
  /** Offset in the raw text right after the opening line's eol. */
  openEnd: number;
  /** Offset in the raw text where the closing line starts. */
  closeStart: number;
  /** Offset in the raw text right after the closing line's eol. */
  end: number;
}

/** The leading `---` block of `raw`, or undefined when there is none (or it is never closed). */
export function locateBlock(raw: string): Block | undefined | 'unterminated' {
  const first = /^(---[ \t]*)(\r?\n)/.exec(raw);

  if (!first) return undefined;
  const eol = first[2];
  const lines: string[] = [];
  let pos = first[0].length;

  while (pos <= raw.length) {
    const nl = raw.indexOf('\n', pos);
    const lineEnd = nl === -1 ? raw.length : nl;
    const line = raw.slice(pos, lineEnd).replace(/\r$/, '');
    const next = nl === -1 ? raw.length : nl + 1;

    if (/^---[ \t]*$/.test(line)) return { eol, open: first[1], close: line, lines, openEnd: first[0].length, closeStart: pos, end: next };
    lines.push(line);

    if (nl === -1) break;
    pos = next;
  }

  return 'unterminated';
}

/**
 * A stored file split without parsing YAML: its leading block, delimiters included ('' when there is none or it is
 * never closed), and the body after it. A block that is not YAML splits the same way.
 */
export function splitStoredFile(raw: string): { block: string; body: string } {
  const block = locateBlock(raw);

  if (block === undefined || block === 'unterminated') return { block: '', body: raw };

  return { block: raw.slice(0, block.end), body: raw.slice(block.end) };
}
