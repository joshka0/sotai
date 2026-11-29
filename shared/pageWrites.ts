import { z } from 'zod';
import { tableColumnSchema } from './tableColumns.js';
import { pageKindSchema } from './pageModel.js';
import type { PageMeta } from './pageModel.js';

export const createPageBodySchema = z.object({
  parent: z.string().optional(),
  retryKey: z.string().min(1).max(256).optional(),
  space: z.string().default(''),
  /** Parent directory path relative to space root; "" for space root. */
  parentPath: z.string().default(''),
  title: z.string().min(1),
  kind: pageKindSchema.default('doc'),
  /**
   * Wave 2 (Obsidian): the exact file name of a new DOC, without `.md` — "Create page “Note”" on an unresolved
   * `[[Note]]` sends `Note` so the link finds the file. Ignored for other kinds. No `/`, `\\`, `#`, `|`, `^`, `:`,
   * `[`, `]`, `%`, no leading dot; made unique like any name.
   */
  fileStem: z.string().min(1).max(200).optional(),
  /** Obsidian Bases: the `.base` YAML of a new kind:'base' page (from "Save as base" or the editor); the starter view when absent. Ignored for other kinds. */
  base: z.string().max(256 * 1024).optional(),
  /**
   * Round 26 (DATA TABLES), spec §8: "Creating a table is the existing
   * POST /api/pages with kind: 'table' (+ optionally columns for a template)".
   * Ignored for kind !== 'table'. `z.lazy` (not a direct `tableColumnSchema`
   * reference) because `tableColumnSchema` itself is declared further down
   * this file (see "data tables (round 26)" section) — a plain reference
   * here would run into the TDZ at module-eval time, since this schema is
   * built before that `const` initializes; `z.lazy`'s getter only runs at
   * parse time, by which point the whole module has finished loading.
   */
  columns: z.array(z.lazy(() => tableColumnSchema)).optional(),
  /**
   * A new DOC's own front matter keys, written with the page in the same transaction (a task starts with
   * `state: Todo`). Validated like PUT /api/pages/:id/properties; Sotai's keys and `id` follow its rules. Other kinds: 400.
   */
  properties: z.record(z.string().min(1).max(100), z.unknown()).optional(),
  /** Offline Yjs history. The device id is only a retryKey; the server allocates the page id. */
  ydocState: z
    .string()
    .max(8_000_000)
    .optional(),
});

export type CreatePageBody = z.infer<typeof createPageBodySchema>;

export const updatePageBodySchema = z.object({
  markdown: z.string().optional(),
  svg: z.string().optional(),
  /** Round 22: the position among siblings (frontmatter `order`) — a body with
   *  only this field is allowed: moving a page up or down does not touch the content. */
  order: z.number().optional(),
  /** Explicit control of the icon/cover: a string sets it, null removes it,
   *  an absent field leaves it alone (an ordinary text edit erases nothing). */
  icon: z.string().nullable().optional(),
  cover: z.string().nullable().optional(),
});

export type UpdatePageBody = z.infer<typeof updatePageBodySchema>;

// move, copy, duplicate and rename bodies: shared/pageMoves.ts

// ---------- personal history of page changes ----------

/** The structural operations Sotai can verify and undo safely. */
export type PageChangeAction = 'page.create' | 'page.copy' | 'page.rename' | 'page.move' | 'page.slug' | 'page.delete';

/** The minimal state of a page for a clear description and an optimistic-safety check before undoing. */
export interface PageChangeState {
  title: string;
  path: string;
  parentPath: string;
  slug: string;
  updatedAt: string;
  /** For `page.delete` only: the id of the matching record in `trash_items`, needed to restore on undo. */
  trashItemId?: string;
}

/** One element of GET /api/spaces/:space/changes — the current user's actions only. */
export interface PageChangeInfo {
  id: string;
  action: PageChangeAction;
  pageId: string;
  space: string;
  before?: PageChangeState;
  after: PageChangeState;
  at: string;
}

export interface UndoPageChangeResponse {
  undone: PageChangeInfo;
  /** The page after the rollback; absent when its creation or copy was undone. */
  page?: PageMeta;
}

// ---------- changing a page's slug (round 22) ----------

/** POST /api/pages/:id/slug — a url/git-friendly handle; the response is PageMeta (as for move). */
export const changePageSlugBodySchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9][a-z0-9-]*$/),
});

export type ChangePageSlugBody = z.infer<typeof changePageSlugBodySchema>;
