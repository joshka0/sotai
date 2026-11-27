/**
 * The line endings of a file Sotai rewrites: a CRLF file stays CRLF, and a
 * file that mixes CRLF and LF keeps each line's own ending (frontmatter.ts).
 */

/** The line ending of the file being replaced, by its first line break. */
export function eolOf(raw: string | undefined): '\n' | '\r\n' {
  const nl = raw ? raw.indexOf('\n') : -1;

  return nl > 0 && raw![nl - 1] === '\r' ? '\r\n' : '\n';
}

export const toCrlf = (text: string): string => text.replace(/\r?\n/g, '\r\n');

/** Whether `raw` mixes CRLF and bare LF line breaks (LF front matter over a CRLF body, say). */
export function hasMixedEol(raw: string | undefined): boolean {
  if (!raw) return false;
  const lf = (raw.match(/\n/g) ?? []).length;
  const crlf = (raw.match(/\r\n/g) ?? []).length;

  return crlf > 0 && crlf < lf;
}

/** Lines without their breaks (a `\r` before `\n` is part of the break), and each line's break ('' for a last line without one). */
function splitLinesWithEol(text: string): { lines: string[]; eols: string[] } {
  const lines: string[] = [];
  const eols: string[] = [];
  const re = /\r?\n/g;
  let pos = 0;

  for (let m = re.exec(text); m; m = re.exec(text)) {
    lines.push(text.slice(pos, m.index));
    eols.push(m[0]);
    pos = m.index + m[0].length;
  }

  if (pos < text.length) {
    lines.push(text.slice(pos));
    eols.push('');
  }

  return { lines, eols };
}

/** Above this many line pairs in the changed middle of a file, lines are paired by position instead of by an LCS. */
const MAX_EOL_LCS_CELLS = 2_000_000;

/**
 * `out` with every line break taken from the line of `baseRaw` it came from:
 * an unchanged line keeps its own `\n` or `\r\n`, a changed or new line takes
 * the break of the line it replaces (else of the line before it). So an edit of
 * one line of a file with mixed line endings is a one-line diff. A last line
 * without a break stays without one.
 */
export function keepLineEndings(baseRaw: string, out: string): string {
  const a = splitLinesWithEol(baseRaw);
  const b = splitLinesWithEol(out);
  const lfCount = a.eols.filter((e) => e === '\n').length;
  const crlfCount = a.eols.filter((e) => e === '\r\n').length;
  const dominant = crlfCount > lfCount ? '\r\n' : '\n';
  const na = a.lines.length;
  const nb = b.lines.length;

  // b line -> a line it is unchanged from (-1: changed or new)
  const match = new Int32Array(nb).fill(-1);
  let pre = 0;

  while (pre < na && pre < nb && a.lines[pre] === b.lines[pre]) {
    match[pre] = pre;
    pre++;
  }

  let suf = 0;

  while (suf < na - pre && suf < nb - pre && a.lines[na - 1 - suf] === b.lines[nb - 1 - suf]) {
    match[nb - 1 - suf] = na - 1 - suf;
    suf++;
  }

  const ma = na - pre - suf;
  const mb = nb - pre - suf;

  if (ma > 0 && mb > 0 && ma * mb <= MAX_EOL_LCS_CELLS) {
    // LCS of the changed middle.
    const w = mb + 1;
    const dp = new Uint32Array((ma + 1) * w);

    for (let i = ma - 1; i >= 0; i--) {
      for (let j = mb - 1; j >= 0; j--) {
        dp[i * w + j] = a.lines[pre + i] === b.lines[pre + j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
      }
    }

    let i = 0;
    let j = 0;

    while (i < ma && j < mb) {
      if (a.lines[pre + i] === b.lines[pre + j]) {
        match[pre + j] = pre + i;
        i++;
        j++;
      } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) i++;
      else j++;
    }
  }

  const aMatched = new Uint8Array(na);

  for (let j = 0; j < nb; j++) if (match[j] >= 0) aMatched[match[j]] = 1;
  let result = '';
  let nextA = 0; // the base line a changed line replaces

  for (let j = 0; j < nb; j++) {
    let eol: string;

    if (b.eols[j] === '') eol = '';
    else if (match[j] >= 0) {
      nextA = match[j] + 1;
      eol = a.eols[match[j]] || (nextA - 2 >= 0 ? a.eols[nextA - 2] || dominant : dominant);
    } else {
      const replaced = nextA < na && !aMatched[nextA] ? nextA : -1;
      eol = (replaced >= 0 ? a.eols[replaced] : '') || (nextA > 0 ? a.eols[nextA - 1] : '') || dominant;

      if (replaced >= 0) nextA++;
    }

    result += b.lines[j] + eol;
  }

  return result;
}
