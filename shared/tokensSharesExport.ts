import { z } from 'zod';
import type { PageDoc } from './pageModel.js';

// ---------- API tokens and MCP (round 7) ----------

export const apiTokenScopeSchema = z.enum(['read', 'write']);

export type ApiTokenScope = z.infer<typeof apiTokenScopeSchema>;

export interface ApiTokenInfo {
  id: string;
  name: string;
  scopes: ApiTokenScope[];
  createdAt: string;
  lastUsedAt: string | null;
}

export const createApiTokenBodySchema = z.object({
  name: z.string().min(1).max(80),
  scopes: z.array(apiTokenScopeSchema).min(1),
});

/** One OAuth connection ("Connected apps"): an app a user approved for MCP access. */
export interface OAuthConnectionInfo {
  id: string;
  clientName: string;
  /** Host of the client's callback, so a user can tell apps with the same name apart. */
  redirectHost: string;
  scopes: ApiTokenScope[];
  createdAt: string;
  lastUsedAt: string | null;
}

/** The response of creation — the token is shown exactly once. */
export interface CreatedApiToken extends ApiTokenInfo {
  token: string; // sotai_pat_<random>; only its hash is stored
}

// ---------- share links (round 8) ----------

export const shareLinkModeSchema = z.enum(['view']);

export type ShareLinkMode = z.infer<typeof shareLinkModeSchema>;

export interface ShareLinkInfo {
  id: string;
  mode: ShareLinkMode;
  url: string; // <PUBLIC_URL>/share/<token>
  /** Round 23: the Markdown link "for an agent" — the same token, raw markdown. */
  mdUrl: string; // <PUBLIC_URL>/share/<token>.md
  createdAt: string;
  createdBy: string; // a name
  /** Round 23: the subtree is visible/collated together with the page (see spec R23 addendum 2). */
  includeChildren: boolean;
}

// ---------- export (round 23) ----------

// Round 23 tail follow-up (owner): 'yaml' added ADDITIVELY — every existing
// value/consumer of this enum is untouched, so this is a pure widening.
export const exportFormatSchema = z.enum(['md', 'pdf', 'docx', 'yaml']);

export type ExportFormat = z.infer<typeof exportFormatSchema>;

/** The "placeholder -> value" relation in the space-level header and footer editor. */
export const exportHeaderFooterPlaceholderSchema = z.enum([
  '{{page}}', '{{pages}}', '{{title}}', '{{space}}', '{{date}}',
]);

/** Stored in `<slug>.sotai` (extends the existing file, see Round 22). */
export const spaceExportSettingsSchema = z.object({
  headerHtml: z.string().optional(),
  footerHtml: z.string().optional(),
}).optional();

export type SpaceExportSettings = z.infer<typeof spaceExportSettingsSchema>;

/** GET /api/share/:token — public (no session). */
export interface SharedPagePayload {
  mode: ShareLinkMode;
  page: PageDoc;      // markdown for a doc, svg for a board
  spaceName: string;
  /**
   * Round 23 tail (navigation over children in a public share): the subtree
   * of the page, IF the token was created with includeChildren — otherwise
   * the field is absent altogether (old clients and single-page shares notice
   * nothing). The nodes are the same SubtreeNode as for ::pagetree (an
   * interface, so the forward reference is legal: the TDZ concerns only
   * runtime zod constants). The root page is NOT in children — it is the
   * page above.
   */
  children?: SubtreeNode[];
  /**
   * Together with children: the path identifier of the root of the share, so
   * that the client can build navigation links /share/<token>/p/<pageId> relative to it.
   */
  rootPageId?: string;
}

export const validateRecentPagesBodySchema = z.object({
  pages: z.array(z.object({ space: z.string().min(1), id: z.string().min(1) })).max(50),
});

export type ValidateRecentPagesBody = z.infer<typeof validateRecentPagesBodySchema>;

export { confluenceSourceSchema, type ConfluenceSource, type ImportJob } from './confluenceJobs.js';

/**
 * Round 25: a node of the response of GET /api/pages/:id/subtree?depth=N —
 * the data source for the `::pagetree` directive. Real pages only: there are
 * no folder nodes here, a directory without a page of its own is transparent
 * (its children rise to its place). The route's response:
 * `{ children: SubtreeNode[] }`, depth 1..5.
 */
export interface SubtreeNode {
  id: string;
  space: string;
  path: string;
  title: string;
  icon?: string;
  children: SubtreeNode[];
}
