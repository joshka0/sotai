import { activeTheme, productName } from '../theme/index.js';
import { printThemeCss } from '../theme/css.js';
import { readStoredFile } from '../content/storedFiles.js';
import { normalizeFilePath } from '../content/filePath.js';
/**
 * Round 23 (EXPORT), Stage 2 — the print document chromium is asked to
 * print, plus the short-lived ticket that lets it be fetched over HTTP.
 *
 * DESIGN DECISION, resolving the spec's own "or": DEV-PLAN offers "access by
 * a short-lived token OR by an internal request" for the print route. The
 * PDF path takes the INTERNAL option — `buildPrintHtml` produces a fully
 * self-contained document (every local image and every board SVG inlined
 * from disk) which pdf.ts feeds to the browser via `page.setContent`. That
 * choice buys three things at once:
 *   - no auth problem: the browser never has to prove it may read the page;
 *   - no SSRF surface: the print page makes NO network requests at all, so
 *     the export stylesheet's sanitizer (css.ts) is a second line of defence
 *     rather than the only one;
 *   - deterministic output: nothing can half-load.
 * The ticket-based HTTP route still exists (routes.ts) so the exact document
 * can be inspected and so a preview UI has something to point at.
 *
 * The one cost of the self-contained approach is that images hosted on
 * OTHER hosts do not render. `EXPORT_ALLOW_REMOTE_ASSETS=1` lifts the block
 * for deployments that want it; it is off by default deliberately, because
 * "our headless browser will fetch any URL a page author writes" is exactly
 * the primitive the CSS rules above exist to deny.
 */
import path from 'node:path';
import rehypeRaw from 'rehype-raw';
import rehypeStringify from 'rehype-stringify';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import * as storage from '../storage.js';
import type { PageIndexEntry } from '../storage.js';
import { rehypeHighlight } from '../../shared/highlight.js';
import { rehypeLegacyMarkerClasses } from '../../shared/legacyMarkerClasses.js';
import { remarkOfm } from '../../shared/ofm/remark.js';
import { remarkUnderline } from '../../shared/underline.js';
import { remarkImageSize } from './imageSize.js';
import { rehypePele } from './pele.js';
import { STATUS_COLORS, STATUS_PALETTE, remarkStatusInText } from '../../shared/status.js';
import { escapeHtml, readSpaceExportAssets, renderHeaderFooterTemplate } from './css.js';
import { sanitizePrintHtml } from './printSanitize.js';

// ---------------------------------------------------------------------------
// markdown -> HTML
// ---------------------------------------------------------------------------

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  // `++underline++` -> <ins> (shared/underline.ts).
  .use(remarkUnderline)
  // Obsidian-flavoured markdown (shared/ofm/remark.ts, export mode): `[[wikilink]]` -> its text, `![[Note]]` ->
  // "[embedded: Note]", a callout -> a quote headed by its title, `%%comments%%` and `^block-ids` gone,
  // `$tex$` -> the TeX in code. Plain mdast out, so nothing below needs to know Obsidian.
  .use(remarkOfm, { mode: 'export' })
  // shared/status.ts: `:status[Text]{color=…}` -> a coloured `<span class="sotai-status …">`
  // (this pipeline has no remark-directive, so the tag is still plain text here).
  .use(remarkStatusInText)
  // `![alt|200](url)` / `|200x100` (Obsidian image size) -> an inline width/height on the <img>.
  .use(remarkImageSize)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeRaw)
  .use(rehypeLegacyMarkerClasses)
  // shared/highlight.ts: `==text==`/`==text=={.token}` -> `<mark
  // class="sotai-hl sotai-hl-<token>">`; after rehype-raw (so legacy
  // `<mark>` HTML is already a real element and is left untouched — see
  // rehypeHighlight's own doc comment) and before stringify.
  .use(rehypeHighlight)
  .use(rehypePele)
  .use(rehypeStringify, { allowDangerousHtml: true });

export async function markdownToHtml(markdown: string): Promise<string> {
  const file = await processor.process(markdown);

  return String(file);
}

// ---------------------------------------------------------------------------
// asset inlining
// ---------------------------------------------------------------------------

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
};

/** Keeps a crafted `../../..` path in a page's markdown from reading outside the space. */
function insideSpace(spaceDir: string, candidate: string): boolean {
  const rel = path.relative(spaceDir, candidate);

  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

const IMG_RE = /<img\b([^>]*?)\ssrc="([^"]*)"([^>]*)>/gi;

/**
 * Replaces every `<img>` pointing into this space's own files with inline
 * bytes. A board's `.excalidraw.svg` is inlined as REAL SVG markup, not as a
 * data URI — R23 addendum 3: "the board's SVG is put into the flow as it is
 * (chromium renders SVG natively) ... it is not split between pages".
 */
export async function inlineLocalAssets(html: string, space: string, baseUrl: string): Promise<string> {
  const prefixes = [`${baseUrl}/files/${space}/`, `/files/${space}/`];

  const matches = [...html.matchAll(IMG_RE)];
  const replacements = new Map<string, string>();

  for (const m of matches) {
    const [whole, before, src, after] = m;

    if (replacements.has(whole)) continue;

    const prefix = prefixes.find((p) => src.startsWith(p));

    if (!prefix) continue;

    const withoutPrefix = src.slice(prefix.length).split('#')[0].split('?')[0];
    let relPath: string;

    try {
      relPath = decodeURIComponent(withoutPrefix);
    } catch {
      continue;
    }

    if (!normalizeFilePath(relPath)) continue;
    const ext = path.posix.extname(relPath).toLowerCase();

    try {
      if (relPath.endsWith('.excalidraw.svg')) {
        const svg = (await readStoredFile(space, relPath)).toString('utf8');
        const altMatch = /\salt="([^"]*)"/i.exec(`${before} ${after}`);
        const caption = altMatch ? altMatch[1] : '';
        // Drop the leading `<!-- sotai-id: … -->` / `<!-- sotai-order: … -->`
        // bookkeeping comments; keep the rest verbatim.
        const inlineSvg = svg.replace(/^(?:\s*<!--\s*sotai-[a-z-]+:[^>]*-->)+\s*/i, '').trim();
        replacements.set(
          whole,
          `<figure class="sotai-board">${inlineSvg}${caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ''}</figure>`,
        );
        continue;
      }

      const mime = MIME_BY_EXT[ext];

      if (!mime) continue;
      const data = await readStoredFile(space, relPath);
      replacements.set(whole, `<img${before} src="data:${mime};base64,${data.toString('base64')}"${after}>`);
    } catch {
      // Missing/unreadable file: leave the original tag. A broken image is a
      // far better outcome than a failed export.
    }
  }

  let out = html;

  for (const [from, to] of replacements) out = out.split(from).join(to);

  return out;
}

// ---------------------------------------------------------------------------
// the print document
// ---------------------------------------------------------------------------

/**
 * Base print stylesheet. Two spec-mandated bits live here:
 *
 *  - `thead { display: table-header-group }` — R23 addendum 4: a data table's
 *    header row must repeat on every printed page.
 *  - WIDE TABLE STRATEGY, chosen and recorded as the spec asks: shrink and
 *    wrap, never clip. `table-layout: fixed` + `word-break: break-word` makes
 *    every column share the measure, and `.sotai-wide` (set when a table has
 *    many columns) drops the font a further step. Rotating the page to
 *    landscape automatically was rejected — it would make one wide table
 *    silently reorient a whole document — so landscape is an explicit
 *    `?landscape=1` on the export request instead.
 */
const BASE_PRINT_CSS = `
:root { color-scheme: light; }
* { box-sizing: border-box; }
body {
  font-family: var(--theme-font);
  font-size: 11pt; line-height: 1.55; color: var(--theme-foreground); background: var(--theme-background); margin: 0;
}
h1, h2, h3, h4, h5, h6 { line-height: 1.25; margin: 1.2em 0 0.5em; break-after: avoid; page-break-after: avoid; }
h1 { font-size: 20pt; } h2 { font-size: 16pt; } h3 { font-size: 13pt; } h4 { font-size: 11.5pt; }
p, ul, ol, blockquote { margin: 0 0 0.75em; }
li { margin: 0.15em 0; }
a { color: var(--theme-accent); text-decoration: none; word-break: break-word; }
code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.9em; background: var(--theme-surface-muted); padding: 0.1em 0.3em; border-radius: 3px; }
mark { background-color: #fff3bf; color: inherit; padding: 0 0.15em; border-radius: 2px; }
mark.sotai-hl-yellow { background-color: #fff3bf; }
mark.sotai-hl-green { background-color: #d3f9d8; }
mark.sotai-hl-teal { background-color: #c5f6fa; }
mark.sotai-hl-blue { background-color: #d0ebff; }
mark.sotai-hl-purple { background-color: #e5dbff; }
mark.sotai-hl-red { background-color: #ffdeeb; }
mark.sotai-hl-orange { background-color: #ffe8cc; }
mark.sotai-hl-gray { background-color: #e9ecef; }
.sotai-status { display: inline-block; padding: 0 0.4em; border-radius: 3px; font-size: 0.75em; font-weight: 700; line-height: 1.5; text-transform: uppercase; white-space: nowrap; }
${STATUS_COLORS.map((c) => `.sotai-status--${c} { background-color: ${STATUS_PALETTE[c].bg}; color: ${STATUS_PALETTE[c].fg}; }`).join('\n')}
pre { background: var(--theme-surface-muted); padding: 0.7em 0.9em; border-radius: 5px; overflow: hidden; white-space: pre-wrap; word-break: break-word; break-inside: avoid; }
pre code { background: none; padding: 0; }
blockquote { border-left: 3px solid var(--theme-border); padding-left: 0.9em; color: var(--theme-muted); }
hr { border: 0; border-top: 1px solid var(--theme-border); margin: 1.6em 0; break-after: page; page-break-after: always; }
img { max-width: 100%; height: auto; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 9pt; margin: 0 0 1em; }
th, td { border: 1px solid var(--theme-border); padding: 4px 6px; text-align: left; vertical-align: top; word-break: break-word; overflow-wrap: anywhere; }
th { background: var(--theme-surface-muted); font-weight: 600; }
thead { display: table-header-group; }
tfoot { display: table-footer-group; }
tr { break-inside: avoid; page-break-inside: avoid; }
table.sotai-wide { font-size: 7.5pt; }
table.sotai-wide th, table.sotai-wide td { padding: 2px 4px; }
figure.sotai-board { margin: 1em 0; text-align: center; break-inside: avoid; page-break-inside: avoid; }
figure.sotai-board svg { max-width: 100%; height: auto; }
figure.sotai-board figcaption { font-size: 9pt; color: var(--theme-muted); margin-top: 0.4em; }
.sotai-diagram { margin: 1em 0; break-inside: avoid; page-break-inside: avoid; }
.sotai-diagram > svg { display: block; max-width: 100%; height: auto; margin: 0 auto; }
.sotai-diagram-error { margin: 1em 0; border: 1px solid var(--theme-danger); border-radius: 5px; padding: 0.7em; color: var(--theme-danger); }
.sotai-diagram-error > p { white-space: pre-wrap; font-family: ui-monospace, monospace; font-size: 9pt; overflow-wrap: anywhere; }
@page { size: A4; margin: 18mm 16mm; }
`;

/** Tags a table as "wide" so the stylesheet above can shrink it. Threshold picked at the point A4 stops fitting comfortably. */
const WIDE_TABLE_COLUMNS = 6;

function markWideTables(html: string): string {
  return html.replace(/<table>([\s\S]*?)<\/table>/gi, (whole, inner: string) => {
    const firstRow = /<tr>([\s\S]*?)<\/tr>/i.exec(inner);
    const columns = firstRow ? (firstRow[1].match(/<t[hd]\b/gi) ?? []).length : 0;

    return columns >= WIDE_TABLE_COLUMNS ? whole.replace('<table>', '<table class="sotai-wide">') : whole;
  });
}

export interface PrintDocumentOptions {
  markdown: string;
  entry: PageIndexEntry;
  baseUrl: string;
}

export interface PrintDocument {
  html: string;
  headerTemplate: string;
  footerTemplate: string;
}

const headerFooterWrapper = () =>
  `font-size:8pt;width:100%;padding:0 16mm;color:${activeTheme().theme.light.muted};-webkit-print-color-adjust:exact;display:flex;justify-content:space-between;align-items:center;`;

/** A document with no configured header/footer still gets page numbers — the whole point of choosing CDP printing. */
const DEFAULT_FOOTER = '<span></span><span>{{page}} / {{pages}}</span>';

export async function buildPrintDocument(opts: PrintDocumentOptions): Promise<PrintDocument> {
  const { css, headerHtml, footerHtml, templateMaxBytes } = await readSpaceExportAssets(opts.entry.space);
  const spaceInfo = await storage.getSpaceInfo(opts.entry.space);

  const ctx = {
    title: opts.entry.title,
    space: spaceInfo?.name ?? opts.entry.space,
    date: new Date().toISOString().slice(0, 10),
  };

  // AF21: the allowlist runs on the body with the space's images and board
  // SVGs already inlined, so a stored SVG is cleaned like the page text.
  // pdf.ts additionally turns JavaScript off; the print routes send PRINT_CSP.
  const inlined = await inlineLocalAssets(await markdownToHtml(opts.markdown), opts.entry.space, opts.baseUrl);
  const body = markWideTables(await sanitizePrintHtml(inlined));

  const html = [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    `<title>${escapeHtml(opts.entry.title)}</title>`,
    `<style>${printThemeCss()}${BASE_PRINT_CSS}</style>`,
    css ? `<style>${css}</style>` : '',
    '</head><body class="sotai-export">',
    `<div class="instance-brand" style="font-size:9pt;color:var(--theme-muted)">${escapeHtml(productName())}</div>`,
    body,
    '</body></html>',
  ].join('');

  const wrap = (inner: string): string => `<div style="${headerFooterWrapper()}">${inner}</div>`;

  return {
    html,
    headerTemplate: wrap(headerHtml ? renderHeaderFooterTemplate(headerHtml, ctx, templateMaxBytes) : ''),
    footerTemplate: wrap(renderHeaderFooterTemplate(footerHtml ?? DEFAULT_FOOTER, ctx, templateMaxBytes)),
  };
}

export async function buildPrintHtml(opts: PrintDocumentOptions): Promise<string> {
  return (await buildPrintDocument(opts)).html;
}

// ---------------------------------------------------------------------------
// short-lived print tickets
// ---------------------------------------------------------------------------
