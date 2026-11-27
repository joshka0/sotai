/**
 * The derived index of one committed content row (ADR 0025 R1, step 1): pure,
 * synchronous, in-memory work with no database and no server module behind it.
 * The index derivation worker (deriveWorker.ts) runs it for derive.ts.
 */
import matter from 'gray-matter';
import type { PageKind, PageStatus } from '../../shared/contracts.js';
import { isFormParseError, parseFormFile } from '../../shared/forms/index.js';
import { isTableParseError, parseTableFile } from '../../shared/tables/index.js';
import { splitBoardHeader } from '../content/boardFile.js';
import { extractH1, numericOrder, validStatus, validStringField } from '../content/pageFields.js';
import { titleFallback } from '../content/pageTitle.js';
import { docIndexTextFromTree } from '../indexText.js';
import { parseMarkdownAst } from '../markdownAst.js';
import { formDocToPlainText, tableDocToPlainText } from '../pagePlainText.js';
import { ownProperties } from '../reservedPropertyKeys.js';
import { parseSidecar } from '../sidecarText.js';
import { parsePageMeta, parsePageMetaFromTree, type ParsedPageMeta } from './parse.js';

/** The body cannot be indexed at this revision: the run ends and counts a parse failure (R4). */
export class IndexParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IndexParseError';
  }
}

export interface ContentInput {
  kind: PageKind;
  relPath: string;
  body: string;
  /** The YAML properties of a sidecar kind (board, PDF, Office, base). */
  properties: string;
}

/** The fields the body decides. `presentation` is absent for base, PDF and Office pages: their setters own order and icon. */
export interface Derived {
  title: string;
  /** Search text (weight B); null when the kind has none (a PDF's OCR text is read inside the index transaction). */
  plainText: string | null;
  presentation?: { order: number | null; status: PageStatus | null; icon: string | null; cover: string | null };
  frontmatter: Record<string, unknown>;
  meta: ParsedPageMeta;
}

function splitFrontmatter(raw: string): { data: Record<string, unknown>; content: string } {
  try {
    const parsed = matter(raw, {});

    return { data: parsed.data as Record<string, unknown>, content: parsed.content };
  } catch (err) {
    throw new IndexParseError(`front matter: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export function deriveIndex(input: ContentInput): Derived {
  const { kind, relPath, body } = input;

  if (kind === 'doc') {
    const { data, content } = splitFrontmatter(body);
    const tree = parseMarkdownAst(content);

    return {
      title: extractH1(content) ?? validStringField(data.title) ?? titleFallback(relPath, 'doc'),
      plainText: docIndexTextFromTree(content, tree),
      presentation: {
        order: numericOrder(data.order) ?? null,
        status: validStatus(data.status) ?? null,
        icon: validStringField(data.icon) ?? null,
        cover: validStringField(data.cover) ?? null,
      },
      frontmatter: data,
      meta: parsePageMetaFromTree(content, data, tree),
    };
  }

  if (kind === 'table' || kind === 'form') {
    const { data } = splitFrontmatter(body);
    const own = ownProperties(kind, structuredClone(data));
    const presentation = { order: numericOrder(data.order) ?? null, status: null, icon: validStringField(data.icon) ?? null, cover: null };
    let title: string;
    let plainText: string;

    if (kind === 'table') {
      const parsed = parseTableFile(body);

      if (isTableParseError(parsed)) throw new IndexParseError(`table: ${parsed.message}`);
      title = extractH1(parsed.head) ?? titleFallback(relPath, 'table');
      plainText = tableDocToPlainText(parsed);
    } else {
      const parsed = parseFormFile(body);

      if (isFormParseError(parsed)) throw new IndexParseError(`form: ${parsed.message}`);
      title = parsed.title || titleFallback(relPath, 'form');
      plainText = formDocToPlainText(parsed);
    }

    return { title, plainText, presentation, frontmatter: own, meta: parsePageMeta('', own) };
  }

  const sidecar = parseSidecar(input.properties || null).data;
  const meta = parsePageMeta('', sidecar);

  if (kind === 'board') {
    const header = splitBoardHeader(body);

    return {
      title: header.title ?? titleFallback(relPath, 'board'),
      plainText: '',
      presentation: { order: header.order ?? null, status: null, icon: header.icon ?? null, cover: null },
      frontmatter: sidecar,
      meta,
    };
  }

  // base, pdf, office: the title is the file name; order and icon belong to their setters.
  return { title: titleFallback(relPath, kind), plainText: kind === 'base' ? '' : null, frontmatter: sidecar, meta };
}
