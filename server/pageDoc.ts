/**
 * The ONE place that turns an indexed page into the `PageDoc` the read routes
 * send: `GET /api/pages/:id` (session), `GET /api/share/:token` (share link)
 * and `GET /api/public/spaces/:slug/pages/:id` (public site) all call this, so
 * the three can never drift apart. Authorization is the caller's job; this
 * only reads content.
 */
import type { PageDoc } from '../shared/contracts.js';
import * as storage from './storage.js';
import type { PageIndexEntry } from './storage.js';
import * as collab from './collab.js';
import * as tables from './tables/service.js';
import { buildFormChoices } from './forms/service.js';
import type { PageReader } from './pageReader.js';
import { htmlArtifactsEnabled, artifactLastEditor } from './htmlArtifactSettings.js';

/** An unnamed reader has no member identity for form choices. */
const NOBODY: PageReader = { kind: 'share', pageIds: new Set() };

/** `reader` limits form choices to the caller's visible data. */
export async function buildPageDoc(entry: PageIndexEntry, reader: PageReader = NOBODY): Promise<PageDoc> {
  const meta = storage.toPageMeta(entry);

  if (entry.kind === 'artifact') {
    if (reader.kind !== 'user') return meta;

    return { ...meta, artifact: { enabled: await htmlArtifactsEnabled(), lastEditor: await artifactLastEditor(entry.id) } };
  }

  if (entry.kind === 'doc') {
    // A live collaboration room is ahead of the committed row (the debounced write may be behind).
    const markdown = collab.isDocLive(entry.id) ? (collab.getLiveText(entry.id) ?? entry.body ?? '') : await storage.readFreshDocBody(entry.id);

    return { ...meta, markdown };
  }

  // Round 26: a table's content rides these routes as `markdown` (the whole
  // .table.md, schema included) — PageDoc is deliberately NOT extended for tables.
  if (entry.kind === 'table') return { ...meta, markdown: await tables.readTableMarkdown(entry.id) };

  // Round FORMS: same "rides as `markdown`" shape as a table; a form has no
  // collab room, so this is always the committed body.
  // The field choices (select options, members) are resolved for THIS reader: members only for a signed-in user.
  if (entry.kind === 'form') {
    const [markdown, formChoices] = await Promise.all([storage.readFreshFormRaw(entry.id), buildFormChoices(entry, reader)]);

    return { ...meta, markdown, formChoices };
  }

  // A pdf/office page's bytes ride GET /api/pages/:id/file instead — plain
  // metadata here (no markdown/svg field).
  if (entry.kind === 'pdf' || entry.kind === 'office') return { ...meta };

  // A base's YAML rides GET /api/pages/:id/base/source, its rows GET /api/pages/:id/base.
  if (entry.kind === 'base') return { ...meta };

  return { ...meta, svg: await storage.readBoardSvg(entry.id) };
}
