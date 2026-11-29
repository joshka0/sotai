// The oracle of "the index of page P matches its content" (FAILURES.md, Terms). It derives the expected
// title, headings, blocks, tags and front matter from the committed body, read with psql, with its own
// small parser. Fixture bodies use plain headings, `#tag` words and `^id` block ids only.

import { isDeepStrictEqual } from 'node:util';
import * as yamlNS from 'js-yaml';

const yaml = ((yamlNS as unknown as { default?: typeof yamlNS }).default ?? yamlNS) as typeof yamlNS;

export interface Hit { id: string; title: string; path: string; space: string }

export interface ExpectedLink { linkPath: string; fragmentKind?: 'heading' | 'block' | null; kind: string; targetPageId?: string | null; targetPath?: string; fragmentResolved?: boolean | null }

export interface Expect {
  /** Read through another viewer or replica. */
  viewer?: { cookie?: string; token?: string; base?: string };
  base?: string;
  /** The search word only the latest body holds (default: the first `zq...` word of the stored body). */
  word?: string;
  /** Words an earlier body held: a search for them must not find the page. */
  absentWords?: string[];
  /** The exact outgoing links of the latest body. */
  links?: ExpectedLink[];
  /** Also require "clean" and `updatedAt` equal to `page_content.updated_at`. */
  clean?: boolean;
}

export function parseStored(text: string) {
  const m = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  const frontMatter = m ? ((yaml.load(m[1], { schema: yaml.CORE_SCHEMA }) as Record<string, unknown>) ?? {}) : {};
  const lines = (m ? text.slice(m[0].length) : text).split(/\r?\n/);
  const headings: Array<[number, string]> = [];
  const blocks: string[] = [];
  const tags = new Set<string>();

  for (const line of lines) {
    const h = /^(#{1,6})[ \t]+(.+?)[ \t]*$/.exec(line);

    if (h) { headings.push([h[1].length, h[2]]); continue; }

    const b = /\s\^([A-Za-z0-9-]+)\s*$/.exec(line);

    if (b) blocks.push(b[1]);

    for (const t of line.matchAll(/(?:^|\s)#([A-Za-z][\w/-]*)/g)) tags.add(t[1].toLowerCase());
  }

  const fmTags = ([] as unknown[]).concat((frontMatter.tags as unknown) ?? []).map((t) => String(t).replace(/^#/, '').toLowerCase());

  for (const t of fmTags) tags.add(t);
  const title = headings.find(([level]) => level === 1)?.[1] ?? (typeof frontMatter.title === 'string' ? frontMatter.title : undefined);

  return { frontMatter, headings, blocks, tags: [...tags].sort(), title };
}

interface Input {
  id: string; stored: string; updatedAt: Date; meta: any; treeNode?: any; hits?: Hit[];
  staleHits: Array<[string, Hit[]]>; docUpdatedAt?: string; clean?: boolean; expect: Expect;
}

export function compareMeta(i: Input): string[] {
  const exp = parseStored(i.stored);
  const out: string[] = [];
  const m = i.meta;

  if (exp.title !== undefined && m.title !== exp.title) out.push(`meta title "${m.title}" != body title "${exp.title}"`);

  if (exp.title !== undefined && i.treeNode && i.treeNode.title !== exp.title) out.push(`tree title "${i.treeNode.title}" != "${exp.title}"`);

  if (!i.treeNode) out.push('page missing from the tree');
  const headings = (m.headings as any[]).map((h) => [h.level, h.text]);

  if (!isDeepStrictEqual(headings, exp.headings)) out.push(`headings ${JSON.stringify(headings)} != ${JSON.stringify(exp.headings)}`);
  const blocks = (m.blocks as any[]).map((b) => String(b.blockId)).sort();

  if (!isDeepStrictEqual(blocks, [...exp.blocks].sort())) out.push(`blocks ${JSON.stringify(blocks)} != ${JSON.stringify(exp.blocks)}`);
  const tags = [...new Set((m.tags as any[]).map((t) => String(t.tag)))].sort();

  if (!isDeepStrictEqual(tags, exp.tags)) out.push(`tags ${JSON.stringify(tags)} != ${JSON.stringify(exp.tags)}`);

  if (!isDeepStrictEqual(JSON.parse(JSON.stringify(m.properties ?? {})), JSON.parse(JSON.stringify(exp.frontMatter)))) out.push(`properties ${JSON.stringify(m.properties)} != front matter ${JSON.stringify(exp.frontMatter)}`);

  if (i.hits) {
    const hit = i.hits.find((h) => h.id === i.id);

    if (!hit) out.push(`search for "${i.expect.word ?? 'latest word'}" does not find the page`);
    else if (exp.title !== undefined && hit.title !== exp.title) out.push(`search title "${hit.title}" != "${exp.title}"`);
  }

  for (const [word, hits] of i.staleHits) if (hits.some((h) => h.id === i.id)) out.push(`search for earlier word "${word}" still finds the page`);

  if (i.expect.links) out.push(...compareLinks(m.links as any[], i.expect.links));

  if (i.expect.clean) {
    if (i.clean !== true) out.push('page is not clean (indexed_rev < rev or a stale link row)');

    if (i.docUpdatedAt !== undefined && new Date(i.docUpdatedAt).getTime() !== i.updatedAt.getTime()) out.push(`updatedAt ${i.docUpdatedAt} != page_content.updated_at ${i.updatedAt.toISOString()}`);
  }

  return out;
}

function compareLinks(actual: any[], expected: ExpectedLink[]): string[] {
  const out: string[] = [];

  if (actual.length !== expected.length) out.push(`${actual.length} outgoing links, expected ${expected.length}: ${JSON.stringify(actual.map((l) => [l.linkPath, l.fragmentKind, l.kind]))}`);

  for (const e of expected) {
    const a = actual.find((l) => l.linkPath === e.linkPath && (l.fragmentKind ?? null) === (e.fragmentKind ?? null));
    const where = `link ${e.linkPath}${e.fragmentKind ? `#(${e.fragmentKind})` : ''}`;

    if (!a) { out.push(`no ${where}`); continue; }

    if (a.kind !== e.kind) out.push(`${where} kind ${a.kind} != ${e.kind}`);

    if (e.targetPageId !== undefined && (a.targetPageId ?? null) !== e.targetPageId) out.push(`${where} targetPageId ${a.targetPageId} != ${e.targetPageId}`);

    if (e.targetPath !== undefined && a.targetPath !== e.targetPath) out.push(`${where} targetPath ${a.targetPath} != ${e.targetPath}`);

    if (e.fragmentResolved !== undefined && (a.fragmentResolved ?? null) !== e.fragmentResolved) out.push(`${where} fragmentResolved ${a.fragmentResolved} != ${e.fragmentResolved}`);
  }

  return out;
}

/** The wikilinks written in a stored body, in order: `[[path#fragment|alias]]`. */
export function wikilinksOf(stored: string): Array<{ linkPath: string; fragment: string | null; fragmentKind: 'heading' | 'block' | null }> {
  return [...stored.matchAll(/(?<!!)\[\[([^\]#|]+)(?:#([^\]|]+))?(?:\|[^\]]*)?\]\]/g)].map((m) => ({
    linkPath: m[1].trim(), fragment: m[2] ?? null, fragmentKind: m[2] === undefined ? null : m[2].startsWith('^') ? 'block' : 'heading',
  }));
}
