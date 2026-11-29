// Bodies for the gate. Every part of a body (title, heading, block id, tag, search word) carries one
// token, so a response that mixes two bodies shows two tokens.

/** A document body whose title, heading, block id, tag and search word all carry the token `t`. */
export function docBody(t: string, o: { links?: string[]; headings?: number } = {}) {
  const lines = [`# Title ${t}`, '', `## Heading ${t}`, '', `Paragraph with the word zq${t} in it. ^blk${t}`, '', `#tag${t}`, ''];

  for (const l of o.links ?? []) lines.push(l, '');

  for (let i = 0; i < (o.headings ?? 0); i++) lines.push(`### Section ${t} ${i}`, '', `Filler line ${i} of ${t}.`, '');

  return lines.join('\n');
}

/** The parts of a body, as the metadata response shows them: the tokens it finds are the bodies it mixes. */
export function tokensOf(meta: any): Set<string> {
  const found = new Set<string>();

  const add = (text: unknown, re: RegExp) => {
    const m = re.exec(String(text));

    if (m) found.add(m[1]);
  };

  add(meta.title, /^Title (\S+)$/);

  for (const h of meta.headings as any[]) {
    add(h.text, /^Title (\S+)$/);
    add(h.text, /^Heading (\S+)$/);
    add(h.text, /^Section (\S+) \d+$/);
  }

  for (const b of meta.blocks as any[]) add(b.blockId, /^blk(\S+)$/);

  for (const t of meta.tags as any[]) add(t.tag, /^tag(\S+)$/);

  return found;
}
