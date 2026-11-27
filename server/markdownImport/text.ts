/**
 * The text of one imported Markdown file: UTF-8 with an optional BOM, LF line
 * endings, and a bounded YAML front matter block parsed with a safe schema.
 * Front matter can never set identity, grants, visibility or a path: an
 * imported `id` is removed, and other keys stay inert data.
 */
import yaml from 'js-yaml';
import { MARKDOWN_IMPORT_LIMITS } from '../../shared/contracts.js';

export class PageFailure extends Error {
  constructor(readonly reasonCode: 'invalid_text' | 'invalid_front_matter' | 'limit_exceeded' | 'attachment_missing' | 'attachment_failed' | 'invalid_name', message: string) { super(message); }
}

const FRONT_MATTER_MAX_BYTES = 65536;

const FRONT_MATTER_MAX_DEPTH = 20;

const FRONT_MATTER_MAX_ALIASES = 64;

/** Keys that look like authority; they are kept as data and reported, never applied. */
const AUTHORITY_KEYS = ['owner', 'owners', 'grants', 'permissions', 'public', 'visibility', 'access', 'acl', 'restricted', 'path', 'space'];

export interface PageText {
  /** The front matter block with its delimiters, the imported `id` removed; undefined when there is none. */
  frontMatter?: string;
  data: Record<string, unknown>;
  body: string;
  /** Remarks about this page, without its title. */
  warnings: string[];
}

function depth(value: unknown, seen: Set<object>, level: number): number {
  if (value === null || typeof value !== 'object' || seen.has(value)) return level;
  seen.add(value);
  let deepest = level;

  for (const child of Object.values(value)) deepest = Math.max(deepest, depth(child, seen, level + 1));

  return deepest;
}

/** Decodes and splits one Markdown file, or throws a PageFailure that fails only this page. */
export function readPageText(bytes: Buffer): PageText {
  if (bytes.length > MARKDOWN_IMPORT_LIMITS.markdownBytes) throw new PageFailure('limit_exceeded', `the file is larger than ${MARKDOWN_IMPORT_LIMITS.markdownBytes} bytes`);
  let text: string;

  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes);
  } catch {
    throw new PageFailure('invalid_text', 'the file is not valid UTF-8');
  }

  if (text.includes('\u0000')) throw new PageFailure('invalid_text', 'the file contains binary data');
  text = text.replace(/\r\n?/g, '\n');
  const warnings: string[] = [];

  if (!text.startsWith('---\n')) return { data: {}, body: text, warnings };
  const close = /\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(text.slice(3));

  if (!close) throw new PageFailure('invalid_front_matter', 'the front matter block is not closed');
  const end = 3 + close.index + close[0].length;
  const source = text.slice(4, 3 + close.index);

  if (Buffer.byteLength(source) > FRONT_MATTER_MAX_BYTES) throw new PageFailure('invalid_front_matter', 'the front matter is too large');

  if ((source.match(/(?:^|[\s[{,:-])\*[^\s,\]}]+/g) ?? []).length > FRONT_MATTER_MAX_ALIASES) throw new PageFailure('invalid_front_matter', 'the front matter has too many aliases');
  let data: unknown;

  try {
    data = yaml.load(source, { schema: yaml.CORE_SCHEMA, json: false });
  } catch {
    throw new PageFailure('invalid_front_matter', 'the front matter is not valid YAML');
  }

  if (data === null || data === undefined) data = {};

  if (typeof data !== 'object' || Array.isArray(data)) throw new PageFailure('invalid_front_matter', 'the front matter is not a mapping');

  if (depth(data, new Set(), 0) > FRONT_MATTER_MAX_DEPTH) throw new PageFailure('invalid_front_matter', 'the front matter is nested too deeply');
  const record = data as Record<string, unknown>;
  let block = text.slice(0, end);

  if ('id' in record) {
    // Sotai allocates a fresh id; the imported one is removed from the text with its continuation lines.
    block = block.replace(/^id[ \t]*:.*(?:\n[ \t]+.*)*\n?/m, '');
    const left = yaml.load(block.slice(4, block.lastIndexOf('\n---') + 1), { schema: yaml.CORE_SCHEMA }) as Record<string, unknown> | null;

    if (left && 'id' in left) throw new PageFailure('invalid_front_matter', 'the imported id could not be removed');
    delete record.id;
    warnings.push('its imported id was removed; the page has a new id');
  }

  const inert = AUTHORITY_KEYS.filter((key) => key in record);

  if (inert.length) warnings.push(`front matter ${inert.join(', ')} has no effect on access or location`);

  return { frontMatter: block.endsWith('\n') ? block : `${block}\n`, data: record, body: text.slice(end), warnings };
}
