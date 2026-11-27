import { z } from 'zod';
import type { SpaceAccessRole, SpaceAssetMode, SpaceRole, SpaceVisibility } from './spaceAccess.js';
import type { FormFieldChoices } from './contracts.js';
import type { SpaceKind } from './personalSpaces.js';

/**
 * Round OFFICE: 'office' covers .docx/.xlsx/.pptx alike — the concrete
 * format comes from the file extension (officeFormat below), not from a
 * separate enum member per format, so every exhaustive switch on PageKind
 * only ever grows by ONE arm, same as 'pdf' before it.
 */
// Round FORMS: 'form' is a page kind backed by `<slug>.form.md` — a small
// "fill this table in" UI paired 1:1 with a data table (spec: fields[]
// mirror the table's own columns). See shared/forms/codec.ts for the file
// format and server/forms/** for the submit path.
// Obsidian Bases: 'base' is a `*.base` file — a view over the pages of the space (shared/bases/**).
export const pageKindSchema = z.enum(['doc', 'board', 'folder', 'table', 'pdf', 'office', 'form', 'base', 'artifact']);

export type PageKind = z.infer<typeof pageKindSchema>;

export const pageStatusSchema = z.enum(['draft', 'published', 'archived']);

export type PageStatus = z.infer<typeof pageStatusSchema>;

// ---------- page-level access ----------

export const pageAccessVisibilitySchema = z.enum(['space', 'restricted']);

export type PageAccessVisibility = z.infer<typeof pageAccessVisibilitySchema>;

export const pageAccessGrantRoleSchema = z.enum(['viewer', 'editor']);

export type PageAccessGrantRole = z.infer<typeof pageAccessGrantRoleSchema>;

export const updatePageAccessBodySchema = z.object({
  visibility: pageAccessVisibilitySchema,
  grants: z.array(z.object({ userId: z.string().uuid(), role: pageAccessGrantRoleSchema })).default([]),
});

export type UpdatePageAccessBody = z.infer<typeof updatePageAccessBodySchema>;

export interface PageAccessMember {
  userId: string;
  name: string;
  email: string;
  spaceRole: SpaceRole;
  grant?: PageAccessGrantRole;
  owner: boolean;
}

export interface PageAccessInfo {
  visibility: PageAccessVisibility;
  ownerId?: string;
  canManage: boolean;
  members: PageAccessMember[];
}

/**
 * A page is a file on disk under data/spaces/<space>/.
 * - kind "doc": a *.md file; title = first H1 of the body, else the front
 *   matter `title:` (Hugo, Jest/Docusaurus, Jekyll), else the file name.
 * - kind "board": a *.excalidraw.svg file; title = filename without extension.
 * `path` is relative to the space root, e.g. "architecture/data-flow.md".
 * A directory page is its "index.md"; its children are siblings in that directory.
 */
export const pageMetaSchema = z.object({
  id: z.string(),
  space: z.string(),
  path: z.string(),
  kind: pageKindSchema,
  title: z.string(),
  order: z.number(),
  status: pageStatusSchema,
  updatedAt: z.string(), // ISO timestamp
  /** The page's emoji icon from the frontmatter `icon:` (round 5). */
  icon: z.string().optional(),
  /** The URL of the cover from the frontmatter `cover:` (round 5). */
  cover: z.string().optional(),
});

export type PageMeta = z.infer<typeof pageMetaSchema>;

/** A save's answer. `indexPending`: the save committed, its index did not finish within 2 s and follows later (ADR 0025). */
export type SavedPageMeta = PageMeta & { indexPending?: true };

export interface TreeNode extends PageMeta {
  children: TreeNode[];
}

/** Full page payload: markdown body (frontmatter stripped) for docs, svg source for boards. */
export const pageDocSchema = pageMetaSchema.extend({
  artifact: z.object({ enabled: z.boolean(), lastEditor: z.string().nullable() }).optional(),
  markdown: z.string().optional(),
  svg: z.string().optional(),
  /**
   * A form page (kind 'form'): what each field needs to be rendered as the
   * right control, by columnId — the select/status choices, `multiple`, the
   * members a `user` field can pick — read live from the paired table and
   * resolved for THIS reader (server/forms/service.ts buildFormChoices).
   * Absent for every other kind.
   */
  formChoices: z.custom<Record<string, FormFieldChoices>>().optional(),
});

export type PageDoc = z.infer<typeof pageDocSchema>;

export const searchHitSchema = z.object({
  id: z.string(),
  space: z.string(),
  path: z.string(),
  title: z.string(),
  snippet: z.string(),
  /** Wave 3 (search v2), additive: the page kind and its normalized tags. Older servers omit them. */
  kind: pageKindSchema.optional(),
  tags: z.array(z.string()).optional(),
});

export type SearchHit = z.infer<typeof searchHitSchema>;

export interface SpaceInfo {
  importJobId?: string;
  slug: string;
  name: string;
  pageCount?: number;
  /** Present when the request is authenticated. Guest grants no space role. */
  myRole?: SpaceAccessRole;
  assetMode?: SpaceAssetMode;
  /** Round 27: private (default) = explicit members only; instance = plus any active user as an implicit viewer. */
  visibility?: SpaceVisibility;
  /** A team space, or one person's personal space (ADR 0047). Absent for a guest entry. */
  kind?: SpaceKind;
  /**
   * `.agent/**` assistant rules for this space (owner spec, 21.09.2026;
   * widened 22.09.2026 — see the round's own note below).
   *
   * `used`/`pages` are sent to EVERY member of the space: a viewer must be
   * able to tell that space rules are being applied to their assistant runs
   * and roughly how much there is, even though they can never open or read
   * `.agent/**` itself (isAgentPath/effectivePageRole/search still hide the
   * pages from them everywhere else — only the COUNT leaks, deliberately).
   *
   * `path` (AGENT_FOLDER, '.agent') is set ONLY for a caller who can
   * administer the space (space or instance admin) — that's what lets the
   * client turn the indicator into a link vs. plain text, without the
   * client having to re-derive admin-ness itself.
   */
  agentRules?: { used: boolean; pages: number; path?: string };
}

