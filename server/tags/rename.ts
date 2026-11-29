/**
 * Tags of a space (Obsidian brief, wave 3): the pages that carry a tag, and the
 * space-wide rename `#from` -> `#to`.
 *
 * LISTING (GET /api/spaces/:space/tags/:tag/pages): `page_tags` rows of the tag
 * and of its children (`a` also lists `a/b`), filtered in SQL by accessSql.ts
 * like every list-shaped read, so a page the caller may not read is never
 * listed or counted; `_templates/` are left out (the tag list does the same).
 *
 * RENAME (POST /api/spaces/:space/tags/rename). Every page that carries
 * `from` (or a child `from/…`) in the page index is looked at — a data table's
 * or form's own `tags:` and a board's / file's sidecar (`.folio/<path>.props.yaml`)
 * too, since 15.10.2026, and in the same commit; in a document the tag is
 * rewritten in two places and nowhere else:
 *  - the BODY: each `#from…` token the page parser indexes as a tag (the same
 *    text nodes of the same mdast, the same boundary rule — after whitespace or
 *    at a line start, never in code, links, HTML or after a backslash), replaced
 *    in place at its source offsets. Everything outside the tokens stays as it
 *    is: the case of the rest of a hierarchical tag (`#Work/Alpha` -> `#to/Alpha`),
 *    a trailing slash, the surrounding text. Written through collab.editDocBody
 *    (live-room aware, like every other body edit) and flushed to disk.
 *  - the FRONT MATTER `tags:` / `labels:`: only the entry that holds the tag
 *    changes, in place under its own key and in its own style (flow list, block
 *    list with its comments, or a comma/space separated string); every other
 *    line of the block is untouched. `labels:` (a synonym of `tags:`) is never
 *    moved into `tags:` or removed.
 *    The edited block is parsed back and must equal "the original data with the
 *    tag renamed" or the page's front matter is left as it was.
 *    This is deliberately not frontmatter.ts writeFrontmatterKeys: that writer
 *    re-renders a changed key as a block list and, when its own line edit cannot
 *    be verified, re-serializes the whole block (comments lost). A rename keeps
 *    the entry's style and otherwise leaves the front matter alone.
 * The whole rename is ONE commit, `docs: rename tag #from -> #to`, of exactly the
 * changed files (git.commitPaths — other people's unsaved edits are not swept
 * in), under the space lock; the index of each changed page is rebuilt.
 *
 * Who is touched: pages the caller can edit (effective page role, page access
 * included). A page they can open but not edit is skipped and counted in
 * `pagesSkipped`. A page that page access hides from them, and `.agent/**` pages
 * for a non-admin, are never touched and never counted (they do not exist for
 * that caller, and a count would tell them how many there are).
 */
import * as path from "node:path";
import type { RenameTagResult, User } from "../../shared/contracts.js";
import { isAgentPath } from "../agentPath.js";
import * as session from "../auth/session.js";
import * as collab from "../collab.js";
import * as content from "../content/pageContent.js";
import { query } from "../db/pool.js";
import { withSpaceLock } from "../db/redis.js";
import { badRequest, notFound } from "../errors.js";
import { normalizeTag } from "../indexV2/parse.js";
import { parseSidecar, updateSidecarText, readSidecarText, sidecarRelPath, unwrapSidecar, usesSidecar, wrapSidecar } from "../propsSidecar.js";
import * as storage from "../storage.js";
import { escapeLike } from './list.js';
import { matter, renameTagInFrontmatter } from './frontmatter.js';
import { renameTagInBody } from './body.js';


// ---------------------------------------------------------------------------
// Rename: the operation
// ---------------------------------------------------------------------------

export interface RenameTagOptions {
  space: string;
  from: string;
  to: string;
  /** The signed-in caller (cookie or PAT user). */
  user: User;
  /** Who the commit is attributed to. */
  actor: Pick<import('../../shared/contracts.js').User, 'name' | 'email'>;
}


/** The normalized `from`/`to` of a request, or a 400. */
export function normalizeRenameTags(fromRaw: string, toRaw: string): { from: string; to: string } {
  const from = normalizeTag(fromRaw);
  const to = normalizeTag(toRaw);
  if (!from) throw badRequest('invalid tag');
  if (!to) throw badRequest('the new tag must contain a letter and must not look like a colour');
  if (from === to) throw badRequest('the new tag is the same as the old one');
  return { from, to };
}


export async function renameTag(options: RenameTagOptions): Promise<RenameTagResult> {
  const { space, user, actor } = options;
  if (!(await storage.spaceExists(space))) throw notFound('space');
  const { from, to } = normalizeRenameTags(options.from, options.to);

  return withSpaceLock(
    space,
    async () => {
      const candidates = await query<{ id: string }>(
        `SELECT DISTINCT p.id
           FROM page_tags t JOIN pages_index p ON p.id = t.page_id
          WHERE p.space_slug = $1 AND p.kind <> 'folder' AND (t.tag = $2 OR t.tag LIKE $3)
          ORDER BY p.id`,
        [space, from, `${escapeLike(from)}/%`],
      );
      const administers = await session.canAdministerSpace(user, space);
      const touched: string[] = [];
      let pagesChanged = 0;
      let pagesSkipped = 0;

      for (const { id } of candidates) {
        const entry = await storage.getEntry(id);
        if (!entry) continue;
        if (isAgentPath(entry.relPath) && !administers) continue; // does not exist for this caller
        const role = await session.effectivePageRole(user, entry);
        // A page the caller cannot open does not exist for them: it is neither changed nor counted.
        if (role === undefined) continue;
        if (!session.roleAtLeast(role, 'editor')) {
          pagesSkipped++;
          continue;
        }
        try {
          const changedFile = entry.kind === 'doc' ? ((await renamePageTag(entry, from, to)) ? entry.relPath : undefined) : await renameOwnPropertyTag(entry, from, to);
          if (changedFile) {
            pagesChanged++;
            touched.push(changedFile);
          }
        } catch (err) {
          // One page that cannot be written must not stop the rest of the rename; it is reported as skipped.
          // eslint-disable-next-line no-console
          console.error(`[tags] could not rename #${from} in ${space}/${entry.relPath}:`, err);
          pagesSkipped++;
        }
      }

      return { pagesChanged, pagesSkipped };
    },
    { ttlMs: 120_000, waitMs: 15_000 },
  );
}


/**
 * Renames the tag in the own properties of a table / form (its front matter, next to the reserved keys — only
 * `tags:` / `labels:` lines change) or a board / file (its sidecar). Returns the file written, or undefined.
 */
export async function renameOwnPropertyTag(entry: storage.PageIndexEntry, from: string, to: string): Promise<string | undefined> {
  if (entry.kind === 'table' || entry.kind === 'form') {
    const { written } = await storage.rewriteTableFormFrontmatter(entry.id, (raw) => renameTagInFrontmatter(raw, from, to) ?? null);
    if (!written) return undefined;
    return entry.relPath;
  }
  if (!usesSidecar(entry.kind)) return undefined;
  let next='';
  const { written }=await updateSidecarText(entry.id,text=>{
    if(text===null || !parseSidecar(text).parseable) return null;
    const renamed=renameTagInFrontmatter(wrapSidecar(text),from,to);
    if(renamed===undefined) return null;
    next=unwrapSidecar(renamed);return next;
  });
  if(!written) return undefined;
  return sidecarRelPath(entry.relPath);
}


/** Renames the tag in one page's body and front matter. True when the page changed. */
export async function renamePageTag(entry: storage.PageIndexEntry, from: string, to: string): Promise<boolean> {
  // One locked transform (rule 5; finding 8): the tag rewrite is derived from
  // the committed row and the live room, never from a read made before it.
  const { written } = await collab.editDocContentWith(entry.id, (raw, currentBody) => {
    try {
      matter(raw, {});
    } catch {
      return null; // a front matter block YAML refuses: left alone
    }
    const nextBody = renameTagInBody(currentBody, from, to);
    const nextRaw = renameTagInFrontmatter(raw, from, to);
    if (nextBody.renamed === 0 && nextRaw === undefined) return null;
    return { raw: nextRaw ?? raw, body: nextBody.renamed > 0 ? nextBody.body : currentBody };
  });
  if (!written) return false;
  await collab.flushDoc(entry.id);
  return true;
}

