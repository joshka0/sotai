import { request } from './api-request';
import type { PersonalSpacesResult } from '@shared/personalSpaces';
import { notifyPageChanges } from './pageChanges';
import { fetchOnce, isNetworkError, isReadRequest, retryDelays, shouldRetry, sleep, WriteOutcomeUnknownError } from './api-transport';
import { importJobsApi } from './api-importJobs';
import { requestPageChange } from './api-pageChanges';
import { userAdminApi } from './api-userAdmin';
import { authApi } from './api-auth';
import { EXPECTED_PRINCIPAL_HEADER } from '@shared/expectedPrincipal';
import type { SpaceMyAccess } from '@shared/spaceAccess';
import {
  accessBulkBodySchema,
  updateSpaceVisibilityBodySchema,
} from '@shared/contracts';
import type { z } from 'zod';
import { captureSession, captureSessionRevision, isCurrentSession, isCurrentSessionRevision, sessionSignal, signalUnauthorized } from './fk/session/unauthorized';
import { getConnectivity, reportRequest } from './offline/connectivity';
import { sortTreeSiblings } from './sidebar/reorderPages';
import type {
  AccessBulkResult,
  AccessLogEntry,
  AccessMatrixResponse,
  ActiveAssistantRunResponse,
  AdminAssistantAccess,
  AdminAssistantConversationDetail,
  AdminAssistantConversationViews,
  AdminAssistantConversationsResponse,
  AdminAssistantUnansweredResponse,
  AssistantFeedbackRating,
  AssistantFeedbackResponse,
  AssistantSurveyBody,
  AssistantConnectionCheck,
  AssistantConversation,
  AssistantConversationsResponse,
  AssistantModelsResponse,
  AssistantSettings,
  SharedAssistantKeyInfo,
  ConfluenceCredentialInfo,
  ConfluenceImportRequest,
  CreatePageBody,
  CopyPageBody,
  DuplicatePageBody,
  CreateSavedSearchBody,
  CreateSpaceBody,
  ImportJob,
  MentionableUser,
  MovePageBody,
  PageDoc,
  PageAccessInfo,
  PageVersionResponse,
  PageHistoryEntry,
  PageChangeInfo,
  PageMeta,
  PagePropertiesResponse,
  PublicAssistantConversation,
  PublicAssistantRunBody,
  PublicAssistantRunStarted,
  PublicPagePayload,
  PublicSiteInfo,
  PutAppearanceBody,
  ReplaceFilePageResponse,
  RenamePageBody,
  RenameTagBody,
  RenameTagResult,
  SavedSearch,
  SavedSearchesResponse,
  SearchHit,
  SendAssistantMessageBody,
  ShareLinkInfo,
  SharedPagePayload,
  SpaceInfo,
  SpacePropertyTypesResponse,
  SpaceTagsResponse,
  SpacePublicSettings,
  SpacePublicSettingsResponse,
  SpaceAppearanceResponse,
  SiteAssetInfo,
  SpaceMemberInfo,
  SpaceRole,
  SpaceVisibility,
  SpaceAssetMode,
  UploadAssetResponse,
  Stars,
  StartAssistantRunResponse,
  SubmitFormBody,
  SubmitFormResponse,
  TableColumn,
  TableRow,
  TableView,
  TagPagesResponse,
  TreeNode,
  UiLanguage,
  UpdatePageBody,
  UpdatePageAccessBody,
  UpdatePagePropertiesBody,
  UpdatePropertyTypesBody,
  UndoPageChangeResponse,
  UserAccessResponse,
  ValidateRecentPagesBody,
} from '@shared/contracts';

// contracts.ts exports these body shapes as zod schemas only (no `z.infer`
// type alias, unlike e.g. CreatePageBody) — deriving the types here keeps
// them in lockstep with the schema SERVER actually validates against,
// rather than hand-duplicating the shape.
type AccessBulkBody = z.infer<typeof accessBulkBodySchema>;
type UpdateSpaceVisibilityBody = z.infer<typeof updateSpaceVisibilityBodySchema>;

export class ApiError extends Error {
  status: number;
  /**
   * The full parsed JSON error body, when there was one — added for forms'
   * submit (`{ error, fields }`, per-column validation messages); every
   * existing catch site only ever read `.message`/`.status`, so this is a
   * purely additive, optional field.
   */
  body?: unknown;
  /** Seconds from the response's `Retry-After` header, when the server sent one (public routes only; see publicRequest). */
  retryAfter?: number;
  constructor(status: number, message: string, body?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

/** Filters shared by the admin assistant-analytics lists; empty values are left out of the query string. */
export interface AdminAssistantFilters {
  space?: string;
  userId?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

function queryString(filters?: object): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters ?? {})) if (value !== undefined && value !== '') params.set(key, String(value));
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/** `?space=<slug>` for the assistant routes that can resolve a space's shared key; empty without a space. */
function spaceQuery(space?: string | null): string {
  return space ? `?space=${encodeURIComponent(space)}` : '';
}

/**
 * GET for the anonymous `/api/public/**` routes (published spaces). Deliberately NOT
 * request(): a visitor of a public site has no session, so a 401/404 here means "this
 * is not (or no longer) a public site", not "log in again".
 * No retries either: a 404 is an answer, and the pages are cheap to ask for again.
 */
async function publicGet<T>(input: string): Promise<T> {
  return publicRequest<T>(input, { credentials: 'same-origin' });
}

/**
 * POST for the anonymous `/api/public/**` routes (the visitors' Ask AI): publicGet's rules — no
 * session signal, no retries (a retried POST could start a second run) — plus the 429's `Retry-After`
 * on the thrown ApiError, so the panel can say when to come back.
 */
async function publicPost<T>(input: string, body: unknown): Promise<T> {
  return publicRequest<T>(input, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function publicRequest<T>(input: string, init: RequestInit): Promise<T> {
  const res = await fetchOnce(input, init);
  if (!res.ok) {
    let message = res.statusText || `HTTP ${res.status}`;
    let parsedBody: unknown;
    try {
      parsedBody = await res.json();
      const errorField = (parsedBody as { error?: string } | undefined)?.error;
      if (errorField) message = errorField;
    } catch {
      // Not JSON — keep the status fallback.
    }
    const error = new ApiError(res.status, message, parsedBody);
    const retryAfter = Number(res.headers?.get?.('Retry-After'));
    if (Number.isFinite(retryAfter) && retryAfter > 0) error.retryAfter = retryAfter;
    throw error;
  }
  try {
    return (await res.json()) as T;
  } catch (error) {
    if (!isReadRequest(init) && isNetworkError(error)) throw new WriteOutcomeUnknownError(error);
    throw error;
  }
}

/** GET /api/pages/:id/properties (`etag` — sha1 of the front matter block, null for a file without one — goes back as the PUT's lock). */
export type PagePropertiesPayload = PagePropertiesResponse;

/**
 * Tree response, loosely typed: the DEV-PLAN leaves it up to the server
 * whether the space-root index page is exposed as `tree[0]` or as a
 * separate `home` field, so the sidebar handles both shapes defensively.
 */
export interface TreeResponse {
  tree: TreeNode[];
  home?: TreeNode;
}

/**
 * GET /api/admin/spaces row shape (round 22, SERVER item 3 — not yet in
 * shared/contracts.ts). `username` mirrors User's own optional @handle field.
 */
export interface AdminSpaceMember {
  userId: string;
  name: string;
  email: string;
  username?: string;
  role: SpaceRole;
}

export interface AdminSpaceInfo {
  slug: string;
  name: string;
  pageCount: number;
  members: AdminSpaceMember[];
  /** Round 27 (access and rights): mirrors server/routes.ts's AdminSpaceInfo — see docs/spec-access.md §8. */
  visibility: SpaceVisibility;
  /** Round 27: members.filter(m => m.role === 'admin').length, precomputed server-side. */
  adminCount: number;
}

/**
 * Round 26 (DATA TABLES) — `GET /api/tables/:pageId`'s response, mirroring
 * server/tables/service.ts's own `TableSnapshot`. Not in shared/contracts.ts:
 * the round's brief keeps the table REST envelopes in server/tables/routes.ts
 * (only the table DOMAIN types — TableDoc/TableColumn/TableView/TableRow —
 * are contract-level), so this follows AdminSpaceInfo's precedent above.
 *
 * Note `meta` is the PAGE's meta (id/space/path/title/icon/kind), NOT
 * TableDoc['meta']; the table's own head/tail prose isn't in this envelope,
 * which is why the live surface reads the document from the CRDT and uses
 * this only for page identity — see routes/PageContent.tsx.
 */
export interface TableSnapshot {
  meta: PageMeta;
  columns: TableColumn[];
  views: TableView[];
  rows: TableRow[];
}

export const api = {
  listSpaces: () => request<{ spaces: SpaceInfo[]; firstRun: boolean }>('/api/spaces'),
  /** Instance administrators: give each active person without one a personal space (ADR 0047). */
  createPersonalSpaces: () => request<PersonalSpacesResult>('/api/admin/personal-spaces', { method: 'POST' }),

  createSpace: (body: CreateSpaceBody) =>
    request<SpaceInfo>('/api/spaces', { method: 'POST', body: JSON.stringify(body) }),

  /**
   * The page tree, re-sorted per level by sidebar/reorderPages' own
   * `sortTreeSiblings` — see its doc comment for why the server's `(order,
   * title)` sort is not the final word (a directory with no index.md has
   * nowhere to persist an order, so it must not be flushed to the end of its
   * level the moment a sibling page gets one). Done HERE, at the single
   * fetch point every caller shares, rather than per-consumer: the sidebar,
   * the folder listing and the reorder/drag math must all index into the
   * same sibling arrays or "one slot down" means different things to each.
   */
  getTree: async (space: string): Promise<TreeResponse> => {
    const data = await request<TreeResponse>(`/api/spaces/${encodeURIComponent(space)}/tree`);
    return { ...data, tree: sortTreeSiblings(data.tree) };
  },

  /** What the caller can do in a space: the space role, or a guest's top-level entries with role and create (ADR 0038). */
  getMyAccess: (space: string) => request<SpaceMyAccess>(`/api/spaces/${encodeURIComponent(space)}/my-access`),

  validateRecentPages: (body: ValidateRecentPagesBody) =>
    request<{ valid: string[] }>('/api/pages/validate-recents', { method: 'POST', body: JSON.stringify(body) }),

  createPage: async (body: CreatePageBody, signal?: AbortSignal, expectedPrincipal?: string) => {
    return requestPageChange<PageMeta>('/api/pages', { method: 'POST', body: JSON.stringify(body), signal, ...(expectedPrincipal ? { headers: { [EXPECTED_PRINCIPAL_HEADER]: expectedPrincipal } } : {}) });
  },

  getPage: (id: string) => request<PageDoc>(`/api/pages/${encodeURIComponent(id)}`),

  /**
   * The only way a pdf/office page is created from the UI (createPage above
   * rejects kind:'pdf'/'office' server-side — see server/storage.ts's
   * createPage doc comment). Same multipart shape as uploadAsset, plus an
   * optional "parentPath" text field the server reads off the file part's
   * own `.fields` (see POST /api/spaces/:space/file's doc comment).
   */
  uploadFile: async (space: string, parentPath: string, file: File) => {
    const body = new FormData();
    if (parentPath) body.append('parentPath', parentPath);
    body.append('file', file, file.name);
    return requestPageChange<PageMeta>(`/api/spaces/${encodeURIComponent(space)}/file`, { method: 'POST', body });
  },

  /**
   * POST /api/pages/:id/file — replaces the file of an existing pdf/office page
   * with a new version (same multipart shape and limits as uploadFile). The
   * page keeps its id, slug and place; the response carries `previousRev`, the
   * commit to restore for an "Undo".
   */
  replacePageFile: async (id: string, file: File) => {
    const body = new FormData();
    body.append('file', file, file.name);
    return requestPageChange<ReplaceFilePageResponse>(`/api/pages/${encodeURIComponent(id)}/file`, { method: 'POST', body });
  },

  /**
   * GET /api/pages/:id/file — inline by default; `?download=1` for the toolbar's "Download" button. Serves both pdf and office (docx/xlsx/pptx) pages.
   * `version` (the page's updatedAt) is appended as a cache-buster so a replaced file is never shown from a cached copy of the old one.
   */
  pageFileUrl: (id: string, download?: boolean, version?: string) => {
    const params: string[] = [];
    if (download) params.push('download=1');
    if (version) params.push(`v=${encodeURIComponent(version)}`);
    return `/api/pages/${encodeURIComponent(id)}/file${params.length ? `?${params.join('&')}` : ''}`;
  },

  /** GET /api/pages/:id/history/:sha/file — a file page's bytes as of one commit. */
  pageHistoryFileUrl: (id: string, rev: number, download?: boolean) =>
    `/api/pages/${encodeURIComponent(id)}/history/${encodeURIComponent(rev)}/file${download ? '?download=1' : ''}`,

  /**
   * Fix/share-identity: the caller's own effective role on `id`, straight
   * from the session cookie — `null` if that session grants no access at
   * all (the correct answer for "this page isn't mine", not an error). Lets
   * a share-link board/doc view (which has a real pageId but no other way to
   * ask "does MY session — not the link's own mode — actually let me edit
   * this") match exactly what the collab socket will grant, instead of
   * guessing from the share link's static mode alone.
   */
  getMyPageRole: (id: string) => request<{ role: SpaceRole | null }>(`/api/pages/${encodeURIComponent(id)}/my-role`),

  updatePage: (id: string, body: UpdatePageBody) =>
    request<PageMeta>(`/api/pages/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) }),

  /**
   * Round 22 (SHELL-1, tree-order): sets one page's explicit sibling order —
   * used by the tree row "…" menu's Up/Down and by dropping a dragged row
   * (see sidebar/reorderPages.ts for the algorithm that decides which id(s)
   * to call this for). Reuses the plain page PUT rather than a new route,
   * same as icon/cover already do for a partial update.
   *
   * Live for all three page kinds now that boards and tables have somewhere
   * to persist an order: a doc's frontmatter `order`, a board's
   * `<!-- sotai-order: N -->` svg comment, a table's own frontmatter `order`
   * key (server/storage.ts's setDocOrder / setBoardOrder / setTableOrder).
   */
  reorderPage: (id: string, order: number) =>
    request<PageMeta>(`/api/pages/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ order }) }),

  movePage: async (id: string, body: MovePageBody) => {
    return requestPageChange<PageMeta>(`/api/pages/${encodeURIComponent(id)}/move`, { method: 'POST', body: JSON.stringify(body) });
  },

  copyPage: async (id: string, body: CopyPageBody) => {
    return requestPageChange<PageMeta>(`/api/pages/${encodeURIComponent(id)}/copy`, { method: 'POST', body: JSON.stringify(body) });
  },

  /** The page copied next to itself, whole subtree included — see server/storage.ts's duplicatePage. */
  duplicatePage: async (id: string, body: DuplicatePageBody) => {
    return requestPageChange<PageMeta>(`/api/pages/${encodeURIComponent(id)}/duplicate`, { method: 'POST', body: JSON.stringify(body) });
  },

  renamePage: async (id: string, body: RenamePageBody) => {
    return requestPageChange<PageMeta>(`/api/pages/${encodeURIComponent(id)}/rename`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  /**
   * Round 22 (SHELL-4/SERVER slug-api): renames the page's own file/directory
   * segment (the URL-facing "slug"), distinct from `renamePage`'s H1/display
   * title. `id` never changes. SERVER is building this in parallel — see
   * sidebar/ChangeSlugDialog.tsx for the 409 (slug taken) / 404 (endpoint not
   * live yet) handling this caller does around the call.
   */
  changePageSlug: async (id: string, slug: string) => {
    return requestPageChange<PageMeta>(`/api/pages/${encodeURIComponent(id)}/slug`, { method: 'POST', body: JSON.stringify({ slug }) });
  },

  /** The personal stack of structural changes in the current space, newest first. */
  listPageChanges: (space: string) =>
    request<{ changes: PageChangeInfo[] }>(`/api/spaces/${encodeURIComponent(space)}/changes?limit=10`),

  /** Undoes the chosen change of one's own, if its target state has not become incompatible since. */
  undoPageChange: (space: string, id: string) =>
    request<UndoPageChangeResponse>(`/api/spaces/${encodeURIComponent(space)}/changes/${encodeURIComponent(id)}/undo`, { method: 'POST' }),

  deletePage: (id: string) => request<{ ok: true }>(`/api/pages/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  /**
   * GET /api/search — `q` may carry the v2 operators (tag:, kind:, status:, in:, prop:, "phrase", -word; see SearchQueryAst in contracts.ts).
   * An empty `space` searches every space the caller can see; `limit`/`offset` page the hits.
   */
  search: (q: string, space: string, options: { limit?: number; offset?: number } = {}) =>
    request<{ hits: SearchHit[] }>(
      `/api/search?q=${encodeURIComponent(q)}&space=${encodeURIComponent(space)}${queryString(options).replace('?', '&')}`,
    ),

  // ---------- Obsidian Bases (16.10.2026): `.base` pages ----------

  /** GET /api/pages/:id/base — one view's rows (viewer+). */
  getBase: (id: string, opts: { view?: string; offset?: number; limit?: number } = {}) => {
    const q = new URLSearchParams();
    if (opts.view !== undefined) q.set('view', opts.view);
    if (opts.offset) q.set('offset', String(opts.offset));
    if (opts.limit) q.set('limit', String(opts.limit));
    const qs = q.toString();
    return request<import('@shared/bases/types').BaseQueryResponse>(`/api/pages/${encodeURIComponent(id)}/base${qs ? `?${qs}` : ''}`);
  },
  /** GET /api/pages/:id/base/source — the YAML, its parse and etag (viewer+). */
  getBaseSource: (id: string) => request<import('@shared/bases/types').BaseSourceResponse>(`/api/pages/${encodeURIComponent(id)}/base/source`),
  /** PUT /api/pages/:id/base — editor+; 409 (ApiError.body = the current source) when the file changed since `etag`. */
  updateBase: (id: string, body: import('@shared/bases/types').BaseWriteBody) =>
    request<import('@shared/bases/types').BaseSourceResponse>(`/api/pages/${encodeURIComponent(id)}/base`, { method: 'PUT', body: JSON.stringify(body) }),
  /** POST /api/spaces/:space/base/preview — a ```base block (or a draft) run for the reader; `pageId` is `this`. */
  previewBase: (space: string, body: import('@shared/bases/types').BasePreviewBody) =>
    request<import('@shared/bases/types').BaseQueryResponse>(`/api/spaces/${encodeURIComponent(space)}/base/preview`, { method: 'POST', body: JSON.stringify(body) }),

  // ---------- Obsidian wave 3: properties (front matter), tags, saved searches ----------

  /** GET /api/pages/:id/properties — viewer+. */
  getPageProperties: (id: string) => request<PagePropertiesPayload>(`/api/pages/${encodeURIComponent(id)}/properties`),

  /**
   * PUT /api/pages/:id/properties — editor+; replaces the editable keys with `properties` (a missing key is removed, `id` never changes).
   * 409 = the front matter changed since `etag` was read. The answer is the page's new state (same shape as the GET) when the server sends it.
   */
  updatePageProperties: (id: string, body: UpdatePagePropertiesBody) =>
    request<PagePropertiesPayload | undefined>(`/api/pages/${encodeURIComponent(id)}/properties`, { method: 'PUT', body: JSON.stringify(body) }),

  /** GET /api/spaces/:space/property-types — viewer+; the space's typed keys, where they came from, and every key seen in its front matter. */
  getSpacePropertyTypes: (space: string) =>
    request<SpacePropertyTypesResponse>(`/api/spaces/${encodeURIComponent(space)}/property-types`),

  /** PUT /api/spaces/:space/property-types — space admin; writes `.folio/properties.json` (one commit). */
  updateSpacePropertyTypes: (space: string, body: UpdatePropertyTypesBody) =>
    request<SpacePropertyTypesResponse>(`/api/spaces/${encodeURIComponent(space)}/property-types`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  /** GET /api/spaces/:space/tags — viewer+; every tag the caller can see with its page count. */
  getSpaceTags: (space: string) => request<SpaceTagsResponse>(`/api/spaces/${encodeURIComponent(space)}/tags`),

  /**
   * GET /api/spaces/:space/graph — viewer+; the space's link graph (pages the caller can open), with tag/file/ghost
   * nodes and the page tree's edges (shown or not by the client's "Tree structure" toggle, without a refetch).
   */
  getSpaceGraph: (space: string) =>
    request<import('@shared/contracts').GraphResponse>(`/api/spaces/${encodeURIComponent(space)}/graph?tags=1&files=1&unresolved=1&tree=1`),

  /** GET /api/pages/:id/graph — viewer+ on the page; its neighbourhood within `depth` hops (tree neighbours too with `tree`). */
  getPageGraph: (id: string, depth: number, direction: 'both' | 'in' | 'out' = 'both', tree = true) =>
    request<import('@shared/contracts').GraphResponse>(
      `/api/pages/${encodeURIComponent(id)}/graph?depth=${depth}&direction=${direction}&tags=1&files=1&unresolved=1&tree=${tree ? 1 : 0}`,
    ),

  /** GET /api/spaces/:space/tags/:tag/pages — the pages carrying a tag (children included); `/` of the tag stays a path separator. */
  getTagPages: (space: string, tag: string, options: { limit?: number; offset?: number } = {}) =>
    request<TagPagesResponse>(
      `/api/spaces/${encodeURIComponent(space)}/tags/${tag.split('/').map(encodeURIComponent).join('/')}/pages${queryString(options)}`,
    ),

  /** POST /api/spaces/:space/tags/rename — editor+; one commit rewrites `#from` (and `#from/…`) in every page the caller may edit. */
  renameTag: (space: string, body: RenameTagBody) =>
    request<RenameTagResult>(`/api/spaces/${encodeURIComponent(space)}/tags/rename`, { method: 'POST', body: JSON.stringify(body) }),

  /** GET /api/me/saved-searches. */
  listSavedSearches: () => request<SavedSearchesResponse>('/api/me/saved-searches'),

  /** POST /api/me/saved-searches — at most 50 per user. */
  createSavedSearch: (body: CreateSavedSearchBody) =>
    request<SavedSearch>('/api/me/saved-searches', { method: 'POST', body: JSON.stringify(body) }),

  /** DELETE /api/me/saved-searches/:id → 204. */
  deleteSavedSearch: (id: string) => request<void>(`/api/me/saved-searches/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  resolve: (space: string, path: string) =>
    request<PageMeta>(`/api/resolve?space=${encodeURIComponent(space)}&path=${encodeURIComponent(path)}`),

  // ---------- data tables (round 26) ----------

  /**
   * Whole table in one response, up to the hard row limit (spec §8/§13).
   * The live surface edits through the CRDT, not through this — see
   * routes/PageContent.tsx — so this is used for page identity and as the
   * non-collab read path.
   */
  getTable: (pageId: string) => request<TableSnapshot>(`/api/tables/${encodeURIComponent(pageId)}`),

  /**
   * Round FORMS follow-up ("+ Add field"): creates a column on a table from
   * a DIFFERENT page (the paired form's own definition editor), which has no
   * live collab room of its own to piggyback a Y.Doc edit through — the
   * plain REST path (server/tables/service.ts#addColumn) is the right one
   * here, and it's the SAME function the table's own live AddColumnButton
   * reaches when no collab room is open (server/tables/service.ts#applyPatch
   * routes through the live doc automatically when one *is* open elsewhere),
   * so this is still the one writer, never a second one.
   */
  addTableColumn: (tableId: string, name: string, type: TableColumn['type'], options?: TableColumn['options']) =>
    request<TableColumn>(`/api/tables/${encodeURIComponent(tableId)}/columns`, {
      method: 'POST',
      body: JSON.stringify({ name, type, options }),
    }),

  // ---------- forms ----------

  /** "Create a form" on an existing table page — writes a paired `<slug>.form.md` with fields derived from its columns (server/storage.ts#createFormFromTable). */
  createFormFromTable: async (tableId: string) => {
    return requestPageChange<PageMeta>(`/api/pages/${encodeURIComponent(tableId)}/create-form`, { method: 'POST' });
  },

  /**
   * The paired table's page id, resolved SERVER-side (server/forms/
   * service.ts#resolvePairedTableId) rather than via a client-side
   * `resolve(space, form.table)` path lookup — that path can go stale (a
   * move/slug rename on either side of the pair, or an ancestor directory of
   * either) and nothing rewrote it; this resolves by the pair's actual tree
   * position when the stored path no longer matches, and self-heals it for
   * next time. A genuine 404 here means the table really is gone.
   */
  resolveFormTable: (formId: string) => request<{ id: string; canSubmit: boolean }>(`/api/forms/${encodeURIComponent(formId)}/table`),

  /**
   * POST /api/forms/:id/submit — OUTSIDE the session-required scope on the
   * server (server/forms/routes.ts): a signed-in member's cookie still rides
   * along automatically (credentials: 'include', same as every other call
   * through `request` below), and an anonymous share guest sends
   * `shareToken` instead. A 400 carries `fields` (per-column validation
   * errors) — thrown as `ApiError` like any other failure; callers read
   * `(err as ApiError).body?.fields` for the inline per-field messages.
   */
  submitForm: (formId: string, body: SubmitFormBody) =>
    request<SubmitFormResponse>(`/api/forms/${encodeURIComponent(formId)}/submit`, { method: 'POST', body: JSON.stringify(body) }),

  /**
   * Who can be named in a `user` column (round 26) — the same round-15
   * endpoint the editor's `@` picker reads through its own in-memory cache
   * (editor/mention-index.ts). Fetched here through react-query instead of
   * that cache so app/ doesn't take an import edge on editor/'s internals.
   */
  listMentionable: (space: string) =>
    request<{ users: MentionableUser[] }>(`/api/spaces/${encodeURIComponent(space)}/mentionable`),

  ...authApi,

  // ---------- users admin (instance admin only) ----------

  ...userAdminApi,

  // ---------- admin: all spaces (round 22, instance admin only) ----------

  /**
   * A bare array, per the documented response shape (unlike listSpaces/
   * listUsers/listMembers's own `{ spaces }`/`{ users }`/`{ members }`
   * wrapper convention). Round 27: now includes `visibility`/`adminCount`
   * per space (see AdminSpaceInfo above); caller is admin/access/SpacesTab.tsx.
   */
  listAdminSpaces: () => request<AdminSpaceInfo[]>('/api/admin/spaces'),

  renameSpace: (slug: string, name: string) =>
    request<SpaceInfo>(`/api/admin/spaces/${encodeURIComponent(slug)}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }),

  deleteSpace: (slug: string) =>
    request<{ ok: true }>(`/api/admin/spaces/${encodeURIComponent(slug)}`, { method: 'DELETE' }),

  // ---------- stars ----------

  getStars: () => request<Stars>('/api/me/stars'),

  setSpaceStar: (slug: string, starred: boolean) =>
    request<unknown>(`/api/me/stars/space/${encodeURIComponent(slug)}`, {
      method: 'PUT',
      body: JSON.stringify({ starred }),
    }),

  setPageStar: (id: string, starred: boolean) =>
    request<unknown>(`/api/me/stars/page/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({ starred }),
    }),

  /**
   * Round 6: emoji favorites, same `kind`-scoped stars shape as space/page
   * (queued behind a P0 on SERVER's side) — 404 until it lands, degraded
   * gracefully by callers (web/src/emoji/useEmojiFavorites.ts), not here.
   */
  setEmojiStar: (emoji: string, starred: boolean) =>
    request<unknown>(`/api/me/stars/emoji/${encodeURIComponent(emoji)}`, {
      method: 'PUT',
      body: JSON.stringify({ starred }),
    }),

  // ---------- page history (round 3, git-native) ----------

  getPageHistory: (id: string) =>
    request<{ history: PageHistoryEntry[] }>(`/api/pages/${encodeURIComponent(id)}/history`).then((d) => d.history),

  /**
   * `{ markdown }` for a doc sha, `{ svg }` for a board sha (coordinator,
   * round-5 follow-up: "history for boards") — same PageDoc-style field
   * naming as the live page fetch, just optional since only one of the two
   * is ever populated depending on the page's kind. Callers branch on
   * whichever is present — see HistoryPanel.tsx's HistoryVersionPreview.
   */
  getPageHistoryVersion: (id: string, rev: number) =>
    request<PageVersionResponse>(`/api/pages/${encodeURIComponent(id)}/history/${encodeURIComponent(rev)}`),

  restoreVersion: (id: string, rev: number) =>
    request<PageMeta>(`/api/pages/${encodeURIComponent(id)}/restore/${encodeURIComponent(rev)}`, { method: 'POST' }),

  // ---------- assets (round 3b, store) ----------

  /** One attachment for a page (cover): `pageId` goes before `file`, as the route checks it first. */
  uploadAsset: (space: string, pageId: string, file: File) => {
    const body = new FormData();
    body.append('pageId', pageId);
    body.append('file', file, file.name);
    return request<UploadAssetResponse>(`/api/spaces/${encodeURIComponent(space)}/assets`, { method: 'POST', body });
  },

  /**
   * PUT /api/spaces/:space/asset-mode (space admin) — "Store images in the
   * repository": where NEW uploads of this space go ('store' = Sotai's object
   * storage, 'repo' = assets/ in the space's repository). Callers re-fetch ['spaces'].
   */
  setSpaceAssetMode: (space: string, assetMode: SpaceAssetMode) =>
    request<{ slug: string; assetMode: SpaceAssetMode }>(`/api/spaces/${encodeURIComponent(space)}/asset-mode`, {
      method: 'PUT',
      body: JSON.stringify({ assetMode }),
    }),

  // ---------- templates (round 5, create-from-template) ----------

  /**
   * Not yet in shared/contracts.ts (SERVER round-5 item) but confirmed live
   * (2026-08-20 browser check): `{ templates: [] }`, matching every other
   * list endpoint's wrapper-object convention in this API (listSpaces ->
   * {spaces}, listMembers -> {members}, listUsers -> {users}, search ->
   * {hits}) — NOT a bare array, which was this function's first (wrong)
   * guess before that check caught it. Callers still degrade gracefully on
   * a 404/error by falling back to a client-side tree scan for a
   * `_templates` node's children — see app/templates/useTemplates.ts.
   */
  getTemplates: (space: string) => request<{ templates: PageMeta[] }>(`/api/spaces/${encodeURIComponent(space)}/templates`),

  // ---------- share links (round 8) ----------

  /** The share panel of the header (app/header/native/shareCommand.ts) shows a failure line when this fails. */
  getPageShares: (pageId: string) => request<{ shares: ShareLinkInfo[] }>(`/api/pages/${encodeURIComponent(pageId)}/shares`),

  createShareLink: (pageId: string, body: { expiresAt?: string }) =>
    request<{id:string;token:string}>(`/api/nodes/${encodeURIComponent(pageId)}/share-links`, { method:'POST', body:JSON.stringify(body) }),
  revokeShareLink: (id:string) => request<{ok:true}>(`/api/share-links/${encodeURIComponent(id)}`,{method:'DELETE'}),

  /** Public capability: its 401 does not retire an unrelated session. */
  getSharedPage: (token: string) => request<SharedPagePayload>(`/api/share/${encodeURIComponent(token)}`, undefined, { session: false }),

  // ---------- saved Confluence credentials (round 22b) ----------

  /**
   * Callers must degrade on a 404/error (mirrors getGitCredentials above) —
   * see import/ConfluenceImportDialog.tsx, which matches these by host
   * against the typed page URL, and git/ConfluenceCredentialsSection.tsx's
   * list/delete UI inside the "Git access" dialog. Token itself is never
   * returned, only credential metadata.
   */
  getConfluenceCredentials: () => request<{ credentials: ConfluenceCredentialInfo[] }>('/api/me/confluence-credentials'),

  deleteConfluenceCredential: (id: string) =>
    request<{ ok: true }>(`/api/me/confluence-credentials/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  ...importJobsApi,

  // ---------- public sites (published spaces) ----------

  /** GET /api/spaces/:space/public-settings — space admin or instance admin; the site's URLs, the opt-ins and what this instance offers (sitesDomain). */
  getSpacePublicSettings: (space: string) =>
    request<SpacePublicSettingsResponse>(`/api/spaces/${encodeURIComponent(space)}/public-settings`),

  /** PUT /api/spaces/:space/public-settings — 409 'subdomain is already taken' / 'domain is already in use'; visibility itself goes through setSpaceVisibility. */
  updateSpacePublicSettings: (space: string, body: SpacePublicSettings) =>
    request<SpacePublicSettingsResponse>(`/api/spaces/${encodeURIComponent(space)}/public-settings`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  // ---------- space appearance: `.folio/` in the repository (site.json, site.css, export.css, PDF header/footer, assets/) ----------

  /** GET /api/spaces/:space/appearance — space admin; the five files with their etags, the assets and the repo link base. */
  getSpaceAppearance: (space: string) => request<SpaceAppearanceResponse>(`/api/spaces/${encodeURIComponent(space)}/appearance`),

  /**
   * PUT /api/spaces/:space/appearance — one commit for all changes; each carries the etag the client last saw. A mismatch is a 409
   * `appearance file changed in the repository` whose body holds the current state (read it off `ApiError.body`).
   */
  putSpaceAppearance: (space: string, body: PutAppearanceBody) =>
    request<SpaceAppearanceResponse>(`/api/spaces/${encodeURIComponent(space)}/appearance`, { method: 'PUT', body: JSON.stringify(body) }),

  /** POST /api/spaces/:space/appearance/assets?name=&replace= — the file as the raw body with its own Content-Type; 409 when the name exists and `replace` is not set. */
  uploadSpaceAsset: (space: string, file: Blob & { name?: string }, options: { name?: string; replace?: boolean } = {}) => {
    const name = options.name ?? file.name ?? '';
    const params = new URLSearchParams({ name });
    if (options.replace) params.set('replace', '1');
    return request<SiteAssetInfo>(`/api/spaces/${encodeURIComponent(space)}/appearance/assets?${params.toString()}`, {
      method: 'POST',
      headers: { 'content-type': file.type || 'application/octet-stream' },
      body: file,
    });
  },

  /** DELETE /api/spaces/:space/appearance/assets/:name → 204. */
  deleteSpaceAsset: (space: string, name: string) =>
    request<void>(`/api/spaces/${encodeURIComponent(space)}/appearance/assets/${encodeURIComponent(name)}`, { method: 'DELETE' }),

  /** GET /api/public/spaces/:slug — anonymous; 404 unless the space is public. `mode: 'path'`. */
  getPublicSite: (slug: string) => publicGet<PublicSiteInfo>(`/api/public/spaces/${encodeURIComponent(slug)}`),

  /** GET /api/public/site — anonymous, resolved by the Host header (subdomain / custom domain); 404 when the host is not a published site. `mode: 'host'`. */
  getPublicSiteByHost: () => publicGet<PublicSiteInfo>('/api/public/site'),

  /** GET /api/public/spaces/:slug/tree — the page tree an anonymous visitor sees (restricted, .agent and _templates left out), sorted per level like the sidebar's. */
  getPublicTree: async (slug: string): Promise<{ tree: TreeNode[] }> => {
    const data = await publicGet<{ tree: TreeNode[] }>(`/api/public/spaces/${encodeURIComponent(slug)}/tree`);
    return { ...data, tree: sortTreeSiblings(data.tree) };
  },

  /** GET /api/public/spaces/:slug/pages/:id — the same PageDoc as the session route, plus the space name. */
  getPublicPage: (slug: string, id: string) =>
    publicGet<PublicPagePayload>(`/api/public/spaces/${encodeURIComponent(slug)}/pages/${encodeURIComponent(id)}`),

  /** GET /api/public/spaces/:slug/resolve?path= — a relative .md link (path relative to the space root) to a page id. */
  resolvePublicPath: (slug: string, path: string) =>
    publicGet<{ id: string }>(`/api/public/spaces/${encodeURIComponent(slug)}/resolve?path=${encodeURIComponent(path)}`),

  /** GET /api/public/spaces/:slug/search?q= — this space only. */
  searchPublic: (slug: string, q: string) =>
    publicGet<{ hits: SearchHit[] }>(`/api/public/spaces/${encodeURIComponent(slug)}/search?q=${encodeURIComponent(q)}`),

  // ---------- public sites: Ask Sotai AI (anonymous; the guest token is the conversation's bearer secret) ----------

  /** POST /api/public/spaces/:slug/assistant/runs — 202 with the new run (and, for a first question, the conversation and its guest token). 404 site/conversation, 429 + Retry-After, 409 'Sotai AI is not configured for this site', 403 in the public demo. */
  startPublicAssistantRun: (slug: string, body: PublicAssistantRunBody) =>
    publicPost<PublicAssistantRunStarted>(`/api/public/spaces/${encodeURIComponent(slug)}/assistant/runs`, body),

  /** The NDJSON event stream of a public run (the same events as the signed-in one), replaying from `since`. Read with subscribeAssistantRun, not fetched here. */
  publicAssistantEventsUrl: (slug: string, runId: string, since: number, guestToken: string) =>
    `/api/public/spaces/${encodeURIComponent(slug)}/assistant/runs/${encodeURIComponent(runId)}/events?since=${since}&guestToken=${encodeURIComponent(guestToken)}`,

  /** POST /api/public/spaces/:slug/assistant/runs/:runId/stop — the only way to cancel a run. */
  stopPublicAssistantRun: (slug: string, runId: string, guestToken: string) =>
    publicPost<{ stopped: boolean }>(`/api/public/spaces/${encodeURIComponent(slug)}/assistant/runs/${encodeURIComponent(runId)}/stop`, { guestToken }),

  /** GET /api/public/spaces/:slug/assistant/conversations/:id?guestToken= — the chat to restore after a reload; 404 for an unknown conversation or a wrong token. */
  getPublicAssistantConversation: (slug: string, conversationId: string, guestToken: string) =>
    publicGet<PublicAssistantConversation>(
      `/api/public/spaces/${encodeURIComponent(slug)}/assistant/conversations/${encodeURIComponent(conversationId)}?guestToken=${encodeURIComponent(guestToken)}`,
    ),

  /** URL of a public export (404 unless the space allows downloads; 429 when rate limited). `children` collates the page's subtree. */
  publicExportUrl: (slug: string, id: string, format: 'md' | 'pdf' | 'docx', children: boolean) =>
    `/api/public/spaces/${encodeURIComponent(slug)}/pages/${encodeURIComponent(id)}/export.${format}?children=${children ? 1 : 0}`,

  // ---------- AI assistant (Cursor SDK) — contract at the end of shared/contracts.ts ----------
  // Browser-session only (cookie); PAT auth never reaches these routes. The
  // run-events stream (`GET /api/assistant/runs/:runId/events`, NDJSON) isn't
  // here — it doesn't fit request()'s single-JSON-response shape, see
  // assistant/stream.ts's subscribeAssistantRun.

  /** `space` = the space the chat is opened in, so the server can report that space's shared key as the source. */
  getAssistantSettings: (space?: string | null) => request<AssistantSettings>(`/api/assistant/settings${spaceQuery(space)}`),

  getAssistantModels: (space?: string | null) => request<AssistantModelsResponse>(`/api/assistant/models${spaceQuery(space)}`),

  setAssistantModel: (model: string, space?: string | null) =>
    request<AssistantSettings>(`/api/assistant/settings/model${spaceQuery(space)}`, { method: 'PUT', body: JSON.stringify({ model }) }),

  /** Checks the key against Cursor and stores it encrypted; 400 when Cursor didn't accept it, 403 when personal keys are disabled on this instance. */
  saveAssistantKey: (apiKey: string) =>
    request<AssistantConnectionCheck>('/api/assistant/settings/key', { method: 'PUT', body: JSON.stringify({ apiKey }) }),

  deleteAssistantKey: () => request<void>('/api/assistant/settings/key', { method: 'DELETE' }),

  /** Without `apiKey`, re-checks the key the caller would use (`space` lets a shared space key be found). */
  checkAssistantKey: (apiKey?: string, space?: string | null) =>
    request<AssistantConnectionCheck>(`/api/assistant/settings/check${spaceQuery(space)}`, {
      method: 'POST',
      body: JSON.stringify(apiKey ? { apiKey } : {}),
    }),

  // ---------- Shared assistant keys (instance / space) — contract in shared/contracts.ts ----------
  // The key itself never comes back, only its Cursor name and who set it when.

  /** Instance admin: the instance-wide shared key. */
  getInstanceAssistantKey: () => request<SharedAssistantKeyInfo>('/api/admin/assistant/key'),

  /** Checks the key with Cursor and stores it encrypted; 400 when Cursor didn't accept it, 403 in the public demo. */
  saveInstanceAssistantKey: (apiKey: string) =>
    request<SharedAssistantKeyInfo>('/api/admin/assistant/key', { method: 'PUT', body: JSON.stringify({ apiKey }) }),

  deleteInstanceAssistantKey: () => request<void>('/api/admin/assistant/key', { method: 'DELETE' }),

  /** `false` = the shared key is used for everyone and members' personal keys are ignored. */
  setAssistantKeyPolicy: (personalKeysAllowed: boolean) =>
    request<SharedAssistantKeyInfo>('/api/admin/assistant/key-policy', { method: 'PUT', body: JSON.stringify({ personalKeysAllowed }) }),

  /** Space admin (or instance admin): the shared key of one space. */
  getSpaceAssistantKey: (space: string) => request<SharedAssistantKeyInfo>(`/api/spaces/${encodeURIComponent(space)}/assistant-key`),

  saveSpaceAssistantKey: (space: string, apiKey: string) =>
    request<SharedAssistantKeyInfo>(`/api/spaces/${encodeURIComponent(space)}/assistant-key`, { method: 'PUT', body: JSON.stringify({ apiKey }) }),

  deleteSpaceAssistantKey: (space: string) =>
    request<void>(`/api/spaces/${encodeURIComponent(space)}/assistant-key`, { method: 'DELETE' }),

  /** Without `conversationId`, returns the caller's most recent conversation. */
  getAssistantConversation: (conversationId?: string | null) =>
    request<AssistantConversation>(
      `/api/assistant/chat${conversationId ? `?conversationId=${encodeURIComponent(conversationId)}` : ''}`,
    ),

  listAssistantConversations: () => request<AssistantConversationsResponse>('/api/assistant/conversations'),

  /** POST /api/assistant/runs — starts a run (a server-side task) and returns immediately; see assistant/runState.tsx. */
  startAssistantRun: (body: SendAssistantMessageBody) =>
    request<StartAssistantRunResponse>('/api/assistant/runs', { method: 'POST', body: JSON.stringify(body) }),

  /** GET /api/assistant/runs/active — the caller's one in-flight run, if any (drives reconnection after F5/navigation). */
  getActiveAssistantRun: () => request<ActiveAssistantRunResponse>('/api/assistant/runs/active'),

  /** POST /api/assistant/runs/:runId/stop — the only way to cancel a run; disconnecting the events stream does not. */
  stopAssistantRun: (runId: string) =>
    request<{ stopped: boolean }>(`/api/assistant/runs/${encodeURIComponent(runId)}/stop`, { method: 'POST' }),

  /** PUT /api/assistant/messages/:messageId/feedback — one rating per message; `null` removes it. */
  setAssistantFeedback: (messageId: string, rating: AssistantFeedbackRating | null) =>
    request<AssistantFeedbackResponse>(`/api/assistant/messages/${encodeURIComponent(messageId)}/feedback`, {
      method: 'PUT',
      body: JSON.stringify({ rating }),
    }),

  /** POST /api/assistant/conversations/:id/survey — upserts on (conversation, afterMessageId), so a later POST adds the comment. */
  submitAssistantSurvey: (conversationId: string, body: AssistantSurveyBody) =>
    request<{ ok: true }>(`/api/assistant/conversations/${encodeURIComponent(conversationId)}/survey`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // ---------- AI assistant analytics (instance admin, or space admin for their own spaces) ----------

  /** GET /api/admin/assistant/access — the caller's analytics scope; 403 when they are neither an instance admin nor a space admin. */
  getAdminAssistantAccess: () => request<AdminAssistantAccess>('/api/admin/assistant/access'),

  /** GET /api/admin/assistant/conversations — newest activity first; `from`/`to` are yyyy-mm-dd (inclusive). */
  listAdminAssistantConversations: (filters?: AdminAssistantFilters) =>
    request<AdminAssistantConversationsResponse>(`/api/admin/assistant/conversations${queryString(filters)}`),

  /** GET /api/admin/assistant/conversations/:id — the whole dialog, read-only. */
  getAdminAssistantConversation: (conversationId: string) =>
    request<AdminAssistantConversationDetail>(`/api/admin/assistant/conversations/${encodeURIComponent(conversationId)}`),

  /** GET /api/admin/assistant/conversations/:id/views — who opened the dialog in the analytics (audit), newest first. */
  getAdminAssistantConversationViews: (conversationId: string) =>
    request<AdminAssistantConversationViews>(`/api/admin/assistant/conversations/${encodeURIComponent(conversationId)}/views`),

  /** GET /api/admin/assistant/unanswered — questions the assistant could not answer, newest first. */
  listAdminAssistantUnanswered: (filters?: AdminAssistantFilters & { reason?: string }) =>
    request<AdminAssistantUnansweredResponse>(`/api/admin/assistant/unanswered${queryString(filters)}`),

};
