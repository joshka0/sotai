import { hintIdSchema } from './onboarding.js';

export { hintIdSchema, importReportSchema, type HintId, type ImportReport, type ImportReportView, type ImportCounts, type ImportOutcome } from './onboarding.js';

import { z } from 'zod';
import { usernameSchema } from './userAdmin.js';

export * from './propertyTypes.js';

export * from './pageMoves.js';

import { uiLanguageSchema } from './uiLanguage.js';

export * from './uiLanguage.js';

export * from './authState.js';

export * from './spaceAccess.js';

export * from './pageModel.js';

export * from './publicSites.js';

export * from './spaceAppearance.js';

export * from './pageIndex.js';

export * from './obsidianVault.js';

export * from './pageWrites.js';

export * from './usersAndAccess.js';

export * from './tokensSharesExport.js';

export * from './assistant.js';

// Interactive Ask AI answers (ADR 0048): shared/assistantOpenui.ts. Not re-exported here: it imports
// @openuidev/lang-core, which only the prompt builder and the answer frame need.
export * from './assistantAnalytics.js';

export * from './pageTimer.js';

export * from './htmlArtifacts.js';

export { pdfOcrFields, officeFormatSchema, officeFormat } from './filePages.js';

import { tableColorSchema, tableColumnSchema, tableColumnTypeSchema, tableOptionSchema } from './tableColumns.js';

export type { PdfOcr, OfficeFormat } from './filePages.js';


export * from './contentIngest.js';


export const createSpaceBodySchema = z.object({ name: z.string().trim().min(1), template: z.literal('starter').optional() }).strict();

export type CreateSpaceBody = z.infer<typeof createSpaceBodySchema>;

/** Shape of every non-2xx JSON response from the server. */
export interface ErrorResponse {
  error: string;
}

// ---------- @mentions (round 15) ----------

export { normalizeUsername, usernameSchema } from './userAdmin.js';

/** GET /api/spaces/:space/mentionable — the members of the space (+ instance admins) that have a username. */
export interface MentionableUser {
  username: string;
  name: string;
}

// ---------- saved Confluence credentials (round 22b) ----------

/** 'pat' — an on-prem Personal Access Token; 'cloud' — email + API token (HTTP Basic). */
export type ConfluenceCredentialKind = 'pat' | 'cloud';

/** The response of list/save: the token is never given out. */
export interface ConfluenceCredentialInfo {
  id: string;
  /** Normalized: no scheme, no trailing slash, lower case. */
  host: string;
  kind: ConfluenceCredentialKind;
  label: string;
  /** For kind === 'cloud' only. */
  email?: string;
  createdAt: string;
}

export const saveConfluenceCredentialBodySchema = z
  .object({
    host: z.string().min(1),
    kind: z.enum(['pat', 'cloud']),
    token: z.string().min(1),
    email: z.string().optional(),
    label: z.string().optional(),
  })
  .refine((v) => v.kind !== 'cloud' || Boolean(v.email?.trim()), {
    message: 'email is required for a cloud (email + API token) Confluence credential',
    path: ['email'],
  });

export type SaveConfluenceCredentialBody = z.infer<typeof saveConfluenceCredentialBodySchema>;

/**
 * The body of POST /api/import/confluence. Exactly one of credentialId/auth.
 * `auth.kind` stays in the vocabulary of round 12 ('pat' | 'basic'), where
 * 'basic' is the same as 'cloud' in saved credentials; the mapping lives in
 * one place on the server (confluenceImport.ts).
 */
export const confluenceImportRequestSchema = z
  .object({
    pageUrl: z.string().min(1),
    credentialId: z.string().optional(),
    auth: z
      .object({ kind: z.enum(['pat', 'basic']), token: z.string().min(1), email: z.string().optional() })
      .optional(),
    /** Save the entered credentials for this host (works only together with auth). */
    save: z.boolean().optional(),
    targetSpace: z.string().optional(),
    targetPath: z.string().default(''),
    includeChildren: z.boolean().default(true),
  })
  .refine((v) => Boolean(v.credentialId) !== Boolean(v.auth), {
    message: 'provide exactly one of credentialId or auth',
    path: ['auth'],
  });

export type ConfluenceImportRequest = z.infer<typeof confluenceImportRequestSchema>;


export const updateMyPreferencesBodySchema = z.object({
  dismissHint: hintIdSchema.optional(),
  lang: uiLanguageSchema.optional(),
  /** Round 15: null removes the handle; a uniqueness conflict -> 409. */
  username: usernameSchema.nullable().optional(),
  /**
   * Round 28 (personal settings): one's own display name — the same
   * users.name column the instance admin already edited through
   * updateUserBodySchema, now editable by the user. `.trim()` comes BEFORE
   * min(1), so "   " is rejected by validation rather than saved as an empty
   * string into a NOT NULL column. The name cannot be removed (unlike
   * username): neither null nor an empty string is accepted. 80 is the same
   * ceiling as for createApiTokenBodySchema.name.
   */
  name: z.string().trim().min(1).max(80).optional(),
});


// ---------- trash — DEV-PLAN "Round 27 — trash", normative ----------

/** 'space' — a whole space was deleted (the root index.md); 'folder' — a directory with its subtree. */
export type TrashKind = 'doc' | 'board' | 'table' | 'pdf' | 'office' | 'form' | 'base' | 'artifact' | 'folder' | 'space';

export interface TrashItemInfo {
  id: string;
  space: string;
  /** The original page id (frontmatter id / a board's sotai-id); for kind='space' — the slug. */
  pageId: string;
  kind: TrashKind;
  /** The path relative to the root of the space at the moment of deletion ('' for kind='space'). */
  origPath: string;
  title: string;
  /** null — who deleted it is unknown (the backfill of an old trash). */
  deletedBy: { id: string; name: string } | null;
  deletedAt: string; // ISO
  /** For folder/space: how many pages went along with the target. */
  childrenCount: number;
  /**
   * true — the deleted page is restricted by page access and the caller is neither
   * its owner nor holds a grant (an admin who administers the trash, not the page):
   * `title` and `origPath` are then empty, the item can still be restored or deleted
   * for good. Absent otherwise.
   */
  restricted?: boolean;
}

/**
 * GET /api/trash?space&kind&from&to&limit&offset — pagination (03.09.2026):
 * `limit` 1..500 (100 by default), `offset` >= 0. `items` is the current page
 * after the filters, `total` is how many there are after the filters,
 * `spaces` is all the spaces the caller can see in the trash (for the filter
 * select, whatever the page).
 */
export interface TrashListResponse {
  items: TrashItemInfo[];
  total: number;
  spaces: string[];
}

/** POST /api/trash/:id/restore. The actual path may differ from origPath (a conflict -> the -restored suffix) — the UI must show IT, not the original. */
export interface TrashRestoreResponse {
  restoredPath: string;
  /** The id of the restored page (kept from the frontmatter), or the slug of the space. */
  pageId: string;
  space: string;
  /** true when it had to be restored next to the original because of a path conflict. */
  renamed: boolean;
}

// ---------- data tables (round 26) — see docs/spec-tables.md, normative ----------

export { tableColorSchema, tableColumnSchema, tableColumnTypeSchema, tableOptionSchema };

export type TableColumn = z.infer<typeof tableColumnSchema>;

export const tableFilterOperatorSchema = z.enum([
  'is', 'is_not', 'contains', 'not_contains', 'starts_with',
  'is_empty', 'is_not_empty', 'gt', 'lt', 'gte', 'lte', 'between',
  'is_any_of', 'is_none_of', 'has_all', 'has_any',
  'is_checked', 'is_unchecked', 'is_me',
  'today', 'this_week', 'last_n_days',
]);

export const tableFilterRuleSchema = z.object({
  column: z.string(),
  operator: tableFilterOperatorSchema,
  value: z.unknown().optional(),
});

export const tableViewSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  icon: z.string().optional(),
  columns: z.object({
    hidden: z.array(z.string()).default([]),
    order: z.array(z.string()).default([]),
    width: z.record(z.string(), z.number()).default({}),
  }).default({ hidden: [], order: [], width: {} }),
  sort: z.array(z.object({ column: z.string(), dir: z.enum(['asc', 'desc']) })).default([]),
  filter: z.object({
    op: z.enum(['and', 'or']).default('and'),
    rules: z.array(tableFilterRuleSchema).default([]),
  }).default({ op: 'and', rules: [] }),
  frozen: z.number().int().min(0).max(4).default(0),
  rowHeight: z.enum(['short', 'medium', 'tall']).default('short'),
});

export type TableView = z.infer<typeof tableViewSchema>;

/** The value of a cell in the API — typed JSON, not the string from the file. */
export type TableCellValue = string | number | boolean | string[] | null;

export interface TableRow { id: string; values: Record<string, TableCellValue> }

export interface TableDoc {
  meta: { id: string; version: 1; rowIds: 'column' | 'none' };
  head: string;                 // the prose above the table (including the H1 heading)
  tail: string;                 // the prose below the table
  columns: TableColumn[];
  views: TableView[];
  rows: TableRow[];
}

export * from './assistantRuntime.js';

export * from './notifications.js';

export * from './pageComments.js';


/**
 * `.agent/**` — the per-space folder of admin-only pages that tell the AI
 * assistant how to behave in that space (owner spec, 21.09.2026). Shared so
 * server/agentPath.ts's isAgentPath and the web sidebar/assistant panel
 * agree on the one literal — see SpaceInfo.agentRules above and
 * server/agentPath.ts for the actual access-control rule.
 */
export const AGENT_FOLDER = '.agent';
// ---------- forms (Round FORMS) — "Google Forms in miniature", answers land
// in a paired data table. File format + parse/serialize live in
// shared/forms/codec.ts (mirrors shared/tables/codec.ts); this section is
// only the wire/type contract, same split table's own section keeps.
// ---------------------------------------------------------------------------

/**
 * One field of a form — mirrors ONE column of its paired `.table.md`.
 * `columnId` ties it to `TableColumn.id`; `kind` is copied from that
 * column's `type` when the field is added/regenerated (kept alongside
 * rather than read live off the table, so a form still renders sensibly
 * even the instant after the table's own column type changes elsewhere).
 */
export const formFieldSchema = z.object({
  columnId: z.string().min(1),
  label: z.string().min(1),
  help: z.string().optional(),
  required: z.boolean().default(false),
  kind: tableColumnTypeSchema,
});

export type FormField = z.infer<typeof formFieldSchema>;

/**
 * What a form field needs beyond `FormField` to render as the right control,
 * taken live from the bound column of the paired table (so the choices a
 * form shows never go stale against the table). Sent per field, keyed by
 * columnId, in `PageDoc.formChoices` — and only the fields OF THE FORM, so a
 * form's reader learns nothing about the table's other columns.
 */
export interface FormFieldChoices {
  /** select | status: the allowed values, with their colours. */
  options?: NonNullable<TableColumn['options']>;
  /** select | user: the answer is a list. */
  multiple?: boolean;
  /**
   * user: the members the respondent can pick — present ONLY for a signed-in
   * member (the same list as GET /api/spaces/:space/mentionable). Never sent
   * to a share-link guest or the public site.
   */
  users?: MentionableUser[];
  /** The field cannot be answered by this reader (a `user` field for an anonymous respondent): the form leaves it out. */
  hidden?: boolean;
}

/**
 * `<slug>.form.md` — frontmatter (schema) + free prose (`body`, preserved
 * verbatim like a table's head/tail). See shared/forms/codec.ts's
 * parseFormFile/serializeFormFile for the byte-level format.
 */
export interface FormDoc {
  meta: { id: string; version: 1 };
  /** The paired table's page path, POSIX, relative to the SPACE content root — survives a same-space move of either file. */
  table: string;
  title: string;
  description?: string;
  /** Stored display metadata. Submission requires editor access on the form and table. */
  public: boolean;
  submitButton?: string;
  fields: FormField[];
  body: string;
}

const formCellValueSchema = z.union([z.string(), z.number(), z.boolean(), z.array(z.string()), z.null()]);

/** POST /api/forms/:id/submit body. Requires editor access on both nodes. */
export const submitFormBodySchema = z.object({
  values: z.record(z.string(), formCellValueSchema),
});

export type SubmitFormBody = z.infer<typeof submitFormBodySchema>;

export interface SubmitFormResponse {
  ok: true;
  rowId: string;
}
