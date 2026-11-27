import type { Nodes, Root, Text } from "mdast";
import { normalizeTag } from "../indexV2/parse.js";
import { parseMarkdownAstChunked } from "../markdownAst.js";


// ---------------------------------------------------------------------------
// Rename: the rule
// ---------------------------------------------------------------------------

/** `from` itself or a child of it. */
export const isUnder = (tag: string, from: string): boolean => tag === from || tag.startsWith(`${from}/`);


/**
 * The tag text after the rename for a tag as indexed (`normalized`): `to` plus
 * what followed `from`. Undefined when it is not `from` or one of its children.
 */
export function renamedNormalized(normalized: string, from: string, to: string): string | undefined {
  return isUnder(normalized, from) ? to + normalized.slice(from.length) : undefined;
}


// ---------------------------------------------------------------------------
// Rename: the body
// ---------------------------------------------------------------------------

// The text rule of server/indexV2/parse.ts (TAG_RE and the whitespace boundary) — a guard test keeps the two in step.
export const TAG_RE = /#([\p{L}\p{N}\p{M}_\-/]+)/gu;


export interface BodyTagToken {
  /** Offset of the `#`. */
  start: number;
  /** Offset just after the last character of the tag. */
  end: number;
  /** The tag as written, without the `#`. */
  raw: string;
  /** The tag as indexed. */
  tag: string;
}


/** Every `#tag` the page parser would index from `body`, with its source offsets, in order. */
export function findBodyTagTokens(body: string): BodyTagToken[] {
  if (!body.includes('#')) return [];
  // The index's own parse (indexV2/parse.ts): the same tags, in linear time for a big body.
  const tree: Root = parseMarkdownAstChunked(body);
  const tokens: BodyTagToken[] = [];

  const textTokens = (node: Text): void => {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;

    if (start === undefined || end === undefined) return;
    // The SOURCE of the text node (escapes and character references included), so `\#x` and `&#35;x` are not tags.
    const source = body.slice(start, end);

    if (!source.includes('#')) return;
    const re = new RegExp(TAG_RE);
    let m: RegExpExecArray | null;

    while ((m = re.exec(source)) !== null) {
      const before = m.index === 0 ? body[start - 1] : source[m.index - 1];

      if (before !== undefined && !/\s/.test(before)) continue;
      const tag = normalizeTag(m[1]);

      if (!tag) continue;
      tokens.push({ start: start + m.index, end: start + m.index + 1 + m[1].length, raw: m[1], tag });
    }
  };

  const walk = (node: Nodes, inLink: boolean): void => {
    switch (node.type) {
      case 'code':
      case 'inlineCode':
      case 'definition':
      case 'html':
      case 'image':
      case 'imageReference':
        return;
      case 'text':
        if (!inLink) textTokens(node);

        return;
      case 'link':
      case 'linkReference':
        for (const child of node.children) walk(child, true);

        return;
      default:
        break;
    }

    if ('children' in node) for (const child of node.children as Nodes[]) walk(child, inLink);
  };

  walk(tree, false);

  return tokens;
}


/** The token's new text (with the `#`), or undefined when it is not under `from`. */
export function renamedToken(token: BodyTagToken, from: string, to: string): string | undefined {
  const renamed = renamedNormalized(token.tag, from, to);

  if (renamed === undefined) return undefined;

  // A token written plainly (lowercase already, no stray slashes): keep the case of whatever follows the prefix.
  if (token.raw.toLowerCase() === token.tag && token.raw.length === token.tag.length) return `#${to}${token.raw.slice(from.length)}`;
  const lead = /^\/+/.exec(token.raw)?.[0] ?? '';
  const trail = /\/+$/.exec(token.raw)?.[0] ?? '';

  return `#${lead}${renamed}${trail}`;
}


/** `body` with every tag under `from` renamed to `to`; byte-for-byte equal outside those tokens. */
export function renameTagInBody(body: string, from: string, to: string): { body: string; renamed: number } {
  const edits: Array<{ start: number; end: number; text: string }> = [];

  for (const token of findBodyTagTokens(body)) {
    const text = renamedToken(token, from, to);

    if (text !== undefined) edits.push({ start: token.start, end: token.end, text });
  }

  if (edits.length === 0) return { body, renamed: 0 };
  let out = body;

  for (const edit of edits.reverse()) out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);

  return { body: out, renamed: edits.length };
}

