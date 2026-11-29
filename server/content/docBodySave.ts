/**
 * The save boundary of a whole document (REST PUT, MCP sotai_create_page and
 * sotai_update_page): the submitted text may start with a front matter block (the
 * whole file, as Source mode sends it). That block is split off and checked
 * here, once: one that is not YAML answers 400. Its icon and cover apply unless
 * the caller sends explicit ones (a string sets, null clears, absent keeps).
 * Its other keys replace a stored block only when that block is not YAML
 * (storage.writeDocBodyIfChanged). The body goes through storage.writeDocBody
 * under the content row lock, and a live room's text that the save replaces
 * is kept as a backup first.
 */
import type { SavedPageMeta } from '../../shared/contracts.js';
import { getLiveText } from '../collab.js';
import * as storage from '../storage.js';
import { backupRoomText } from './backups.js';
import { normalizeEol } from './roomText.js';

export async function editDocBody(id: string, submitted: string, overrideIcon?: string | null, overrideCover?: string | null): Promise<SavedPageMeta> {
  const sent = storage.splitLeadingFrontmatter(submitted);
  const icon = overrideIcon !== undefined ? overrideIcon : sent.icon;
  const cover = overrideCover !== undefined ? overrideCover : sent.cover;
  const markdown = normalizeEol(sent.body);
  const before = getLiveText(id);
  const meta = await storage.writeDocBody(id, markdown, icon, cover, sent.block);

  if (before !== undefined && before !== markdown) await backupRoomText(id, 'body replaced through the API', before);

  return meta;
}
