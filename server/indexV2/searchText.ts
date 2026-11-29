/** The search text a page's tsvector is built from, cut to what Postgres accepts. */
const TSVECTOR_INPUT_BYTE_BUDGET = 600_000;

export function capForTsvector(text: string): string {
  if (Buffer.byteLength(text, 'utf8') <= TSVECTOR_INPUT_BYTE_BUDGET) return text;
  let bytes = 0;
  let end = 0;

  for (const ch of text) {
    const size = Buffer.byteLength(ch, 'utf8');

    if (bytes + size > TSVECTOR_INPUT_BYTE_BUDGET) break;
    bytes += size;
    end += ch.length;
  }

  return text.slice(0, end);
}
