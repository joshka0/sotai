/** The slug that follows a page's title while it is still the one derived from the old title. */
import * as storage from '../storage.js';
import { translitSlug } from '../translit.js';
import { renamePageSlug } from '../collab.js';

/**
 * Auto-rename the slug when the title changes and the slug was still the one
 * derived from the OLD title (06.09.2026, owner: "the slug is not renamed
 * after a rename"). A page created as "New page" lives in
 * `new-page.md`; once the user types a real title the file should follow —
 * exactly what the slug dialog would do, backlinks rewritten and all. A slug
 * the user customised (no longer matching the old title) is left alone, as is
 * a space root. Best-effort: a conflict (target exists) or any other failure
 * just keeps the old slug.
 */
export async function maybeAutoRenameSlug(id: string, oldTitle: string | null, newTitle: string | null): Promise<void> {
  if (!oldTitle || !newTitle || oldTitle === newTitle) return;
  const entry = await storage.getEntry(id);

  if (!entry || entry.kind !== 'doc' || entry.isIndex) return;
  const currentSlug = entry.relPath.replace(/^.*\//, '').replace(/\.md$/i, '');
  const oldSlug = translitSlug(oldTitle);
  const newSlug = translitSlug(newTitle);
  // «new-page», «new-page-2», … — every uniqueRelPath variant of the old title counts as auto-derived.
  const derivedFromOld = currentSlug === oldSlug || new RegExp(`^${oldSlug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-\\d+$`).test(currentSlug);

  if (!oldSlug || !newSlug || !derivedFromOld || newSlug === currentSlug) return;

  try {
    storage.validateSlug(newSlug);
    await renamePageSlug(id, newSlug);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(`[collab] auto slug rename skipped for ${id} (${oldSlug} -> ${newSlug}):`, err instanceof Error ? err.message : err);
  }
}
