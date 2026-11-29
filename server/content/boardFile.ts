/**
 * A board file's leading `<!-- sotai-*: … -->` metadata block. A
 * `.excalidraw.svg` has no frontmatter, so its id, order, title and icon ride
 * in comment lines above the SVG element; `rest` (the SVG itself) is held
 * verbatim, never re-serialized.
 *
 * Moved out of storage.ts so a change to this format stays in a small module.
 */
import { decodeScenePayload, extractScenePayload } from '../confluenceWhiteboard.js';
import { rewriteLegacyMarkers } from '../../shared/legacyMarkers.pure.js';

const FOLIO_ID_RE = /^<!--\s*sotai-id:\s*([A-Za-z0-9]+)\s*-->\s*$/;

const FOLIO_ORDER_RE = /^<!--\s*sotai-order:\s*(-?\d+)\s*-->\s*$/;

// title/icon values ride base64-encoded (see encode/decodeBoardHeaderValue below), so the
// captured group is deliberately the base64 alphabet only — never raw user text.
const FOLIO_TITLE_RE = /^<!--\s*sotai-title:\s*([A-Za-z0-9+/=]*)\s*-->\s*$/;

const FOLIO_ICON_RE = /^<!--\s*sotai-icon:\s*([A-Za-z0-9+/=]*)\s*-->\s*$/;

/**
 * A board's title/icon are free-form user text (a title can contain quotes,
 * `-->`, angle brackets, newlines, emoji, Cyrillic — anything) but have to
 * live inside a single-line XML/SVG comment, which cannot contain a literal
 * newline or the two-character sequence `--` anywhere in it (not just as
 * `-->`) without corrupting the file. Rather than rejecting or stripping
 * characters (which would silently mangle a title the user actually typed),
 * the value is base64-encoded: the base64 alphabet (A-Za-z0-9+/=) contains
 * neither `-` nor `>` nor a newline, so ANY UTF-8 string round-trips exactly
 * and can never break out of the comment or the SVG.
 */
function encodeBoardHeaderValue(v: string): string {
  return Buffer.from(v, 'utf8').toString('base64');
}

function decodeBoardHeaderValue(v: string): string {
  return Buffer.from(v, 'base64').toString('utf8');
}


interface BoardHeader {
  id: string | null;
  order: number | undefined;
  title: string | undefined;
  icon: string | undefined;
  rest: string;
}

export function splitBoardHeader(svg: string): BoardHeader {
  const lines = rewriteLegacyMarkers(svg).split('\n');
  let id: string | null = null;
  let order: number | undefined;
  let title: string | undefined;
  let icon: string | undefined;
  let i = 0;

  for (; i < lines.length; i++) {
    const line = lines[i].trim();
    const idMatch = FOLIO_ID_RE.exec(line);

    if (idMatch) {
      if (id === null) id = idMatch[1];
      continue;
    }

    const orderMatch = FOLIO_ORDER_RE.exec(line);

    if (orderMatch) {
      if (order === undefined) order = Number(orderMatch[1]);
      continue;
    }

    const titleMatch = FOLIO_TITLE_RE.exec(line);

    if (titleMatch) {
      if (title === undefined) title = decodeBoardHeaderValue(titleMatch[1]);
      continue;
    }

    const iconMatch = FOLIO_ICON_RE.exec(line);

    if (iconMatch) {
      if (icon === undefined) icon = decodeBoardHeaderValue(iconMatch[1]);
      continue;
    }

    break; // first non-sotai line — the SVG itself starts here
  }

  return { id, order, title, icon, rest: lines.slice(i).join('\n') };
}


export function extractBoardId(svg: string): string | null {
  return splitBoardHeader(svg).id;
}

function renderBoardHeader(id: string, order: number | undefined, title: string | undefined, icon: string | undefined): string {
  const lines = [`<!-- sotai-id: ${id} -->`];

  if (order !== undefined) lines.push(`<!-- sotai-order: ${order} -->`);

  if (title !== undefined) lines.push(`<!-- sotai-title: ${encodeBoardHeaderValue(title)} -->`);

  if (icon !== undefined) lines.push(`<!-- sotai-icon: ${encodeBoardHeaderValue(icon)} -->`);

  return `${lines.join('\n')}\n`;
}


export function withBoardId(svg: string, id: string): string {
  const { order, title, icon, rest } = splitBoardHeader(svg);

  return renderBoardHeader(id, order, title, icon) + rest;
}


export function withBoardHeader(svg: string, id: string, order: number | undefined, title: string | undefined, icon: string | undefined): string {
  return renderBoardHeader(id, order, title, icon) + splitBoardHeader(svg).rest;
}


export function hasExcalidrawScenePayload(svg: string): boolean {
  const start = svg.indexOf('<!-- payload-start -->');
  const end = svg.indexOf('<!-- payload-end -->');

  if (start === -1 || end === -1 || end <= start) return false;

  return svg.slice(start + '<!-- payload-start -->'.length, end).trim().length > 0;
}

/** Number of live elements in an embedded scene; null means absent/corrupt. */
export function excalidrawLiveElementCount(svg: string): number | null {
  const payload = extractScenePayload(svg)?.trim();

  if (!payload) return null;

  try {
    const scene = decodeScenePayload(payload);

    return Array.isArray(scene.elements) ? scene.elements.filter((element) => !element.isDeleted).length : null;
  } catch {
    // Older Excalidraw exports may store a plain base64 JSON scene.
    try {
      const parsed = JSON.parse(Buffer.from(payload, 'base64').toString('utf8')) as {
        encoded?: string;
        elements?: Array<{ isDeleted?: boolean }>;
      };

      const scene = Array.isArray(parsed.elements)
        ? parsed
        : typeof parsed.encoded === 'string'
          ? (JSON.parse(parsed.encoded) as { elements?: Array<{ isDeleted?: boolean }> })
          : null;

      return Array.isArray(scene?.elements) ? scene.elements.filter((element) => !element.isDeleted).length : null;
    } catch {
      return null;
    }
  }
}
