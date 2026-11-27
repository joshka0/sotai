/**
 * The own rows of one page's index (headings, blocks, tags, links) and its
 * front matter, written by the index writer on its transaction's client
 * (ADR 0025 R1 step 2.6). The caller holds the content row lock, the own
 * `pages_index` row FOR NO KEY UPDATE and the link targets FOR KEY SHARE.
 */
import { INDEX_META_VERSION } from '../../shared/contracts.js';
import type { Db } from '../db/pool.js';
import type { ParsedPageMeta } from './parse.js';
import type { ResolvedLink } from './store.js';

/** The folder of a space path; '' for a root path. */
export function posixParent(p: string): string {
  const i = p.lastIndexOf('/');

  return i === -1 ? '' : p.slice(0, i);
}

/** Postgres text cannot hold NUL. */
function clean(s: string): string;
function clean(s: string | null): string | null;
function clean(s: string | null): string | null {
  return s === null || !s.includes('\u0000') ? s : s.replace(/\u0000/g, '');
}

/** The front matter as jsonb text: JSON-safe (dates become ISO strings), never failing the index over an odd value. */
function frontmatterJson(frontmatter: Record<string, unknown> | null | undefined): string {
  if (!frontmatter) return '{}';

  try {
    return JSON.stringify(frontmatter).replace(/\\u0000/g, '');
  } catch {
    return '{}';
  }
}

/** Replaces the own rows of `pageId` and sets its front matter and meta version. */
export async function writePageRows(db: Db, pageId: string, meta: ParsedPageMeta, links: readonly ResolvedLink[], frontmatter: Record<string, unknown>): Promise<void> {
  await db.query('DELETE FROM page_headings WHERE page_id = $1', [pageId]);
  await db.query('DELETE FROM page_blocks WHERE page_id = $1', [pageId]);
  await db.query('DELETE FROM page_tags WHERE page_id = $1', [pageId]);
  await db.query('DELETE FROM page_links WHERE source_page_id = $1', [pageId]);

  if (meta.headings.length > 0) {
    await db.query(
      `INSERT INTO page_headings (page_id, position, level, text, slug, line)
       SELECT $1, * FROM unnest($2::int[], $3::smallint[], $4::text[], $5::text[], $6::int[])`,
      [
        pageId,
        meta.headings.map((h) => h.position),
        meta.headings.map((h) => h.level),
        meta.headings.map((h) => clean(h.text)),
        meta.headings.map((h) => clean(h.slug)),
        meta.headings.map((h) => h.line),
      ],
    );
  }

  if (meta.blocks.length > 0) {
    await db.query(
      `INSERT INTO page_blocks (page_id, block_id, line)
       SELECT $1, * FROM unnest($2::text[], $3::int[]) ON CONFLICT (page_id, block_id) DO NOTHING`,
      [pageId, meta.blocks.map((b) => b.blockId), meta.blocks.map((b) => b.line)],
    );
  }

  if (meta.tags.length > 0) {
    await db.query(
      `INSERT INTO page_tags (page_id, tag, source, line)
       SELECT $1, * FROM unnest($2::text[], $3::text[], $4::int[])`,
      [pageId, meta.tags.map((t) => clean(t.tag)), meta.tags.map((t) => t.source), meta.tags.map((t) => t.line)],
    );
  }

  if (links.length > 0) {
    await db.query(
      `INSERT INTO page_links (source_page_id, target_path, link_path, target_page_id, syntax, kind, fragment, fragment_kind, fragment_key,
                               display_text, line, context, resolved_space, resolved_gen)
       SELECT $1, * FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[],
                                $10::text[], $11::int[], $12::text[], $13::text[], $14::bigint[])`,
      [
        pageId,
        links.map((l) => clean(l.targetPath)),
        links.map((l) => clean(l.linkPath)),
        links.map((l) => l.targetPageId),
        links.map((l) => l.syntax),
        links.map((l) => l.kind),
        links.map((l) => clean(l.fragment)),
        links.map((l) => l.fragmentKind),
        links.map((l) => clean(l.fragmentKey)),
        links.map((l) => clean(l.displayText)),
        links.map((l) => l.line),
        links.map((l) => clean(l.context)),
        links.map((l) => l.resolvedSpace),
        links.map((l) => l.resolvedGen),
      ],
    );
  }

  await db.query('UPDATE pages_index SET frontmatter = $2::jsonb, meta_version = $3 WHERE id = $1', [pageId, frontmatterJson(frontmatter), INDEX_META_VERSION]);
}
