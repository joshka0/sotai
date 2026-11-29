import { z } from 'zod';
import { hintIdSchema } from './onboarding.js';
import { uiLanguageSchema } from './uiLanguage.js';
import { usernameSchema } from './userAdmin.js';
import { spaceRoleSchema } from './spaceAccess.js';
import type { SpaceRole, SpaceVisibility } from './spaceAccess.js';
import type { PageMeta } from './pageModel.js';

/** GET /api/access/matrix — users × spaces grid backing the Access page, §6.2. */
export interface AccessMatrixUser {
  id: string;
  name: string;
  email: string;
  isAdmin: boolean;
  disabled: boolean;
}

export interface AccessMatrixSpace {
  slug: string;
  name: string;
  visibility: SpaceVisibility;
}

export interface AccessMatrixResponse {
  users: AccessMatrixUser[];
  spaces: AccessMatrixSpace[];
  /** roles[userId][spaceSlug] — undefined = no access; a role from an `instance`-visibility space's implicit viewer grant is NOT included here (UI derives it from spaces[].visibility instead, so it can render the grey "viewer (all)" cell distinctly from an explicit membership). */
  roles: Record<string, Record<string, SpaceRole>>;
}

/** POST /api/access/bulk request/body schemas defined further below, after `spaceRoleSchema` (avoids a TDZ reference — see there). */
export interface AccessBulkResult {
  applied: { userId: string; space: string; role: SpaceRole | null }[];
  errors: { userId: string; space: string; error: string }[];
}

/** GET /api/spaces/:space/access-log and GET /api/users/:id/access share this shape's event rows (round 27 §2.4/§7). */
export interface AccessLogEntry {
  id: string;
  action: 'access.grant' | 'access.revoke' | 'access.self_grant' | 'space.visibility' | 'space.public_settings';
  actorId: string | null;
  actorName: string;
  target: string;
  meta: Record<string, unknown>;
  at: string;
}

/** GET /api/users/:id/access (round 27 §6.1's expandable per-user panel) — memberships is EXPLICIT space_members only, same "implicit access isn't editable per-user" reasoning as AccessMatrixResponse.roles above. */
export interface UserAccessResponse {
  memberships: Record<string, SpaceRole>;
  log: AccessLogEntry[];
}

// ---------- admin: all spaces + members (round 22) ----------

export interface AdminSpaceMember {
  userId: string;
  name: string;
  email: string;
  username?: string;
  role: SpaceRole;
}

/** GET /api/admin/spaces (instance-admin) — a bare array, one element per space. */
export interface AdminSpaceInfo {
  slug: string;
  name: string;
  pageCount: number;
  members: AdminSpaceMember[];
  /** Round 27: metadata an instance-admin needs to manage access, NOT content — see docs/spec-access.md §1. */
  visibility: SpaceVisibility;
  /** Round 27: count of members.filter(m => m.role === 'admin').length, surfaced directly so the UI can warn "only one admin" without recomputing it. */
  adminCount: number;
}


/** POST /api/access/bulk (round 27) — placed here, not next to the rest of the access-matrix types above, so `spaceRoleSchema` is already initialized when this module-level const evaluates. */
export const accessBulkChangeSchema = z.object({
  userId: z.string(),
  space: z.string(),
  /** null = revoke */
  role: spaceRoleSchema.nullable(),
});

export const accessBulkBodySchema = z.object({
  changes: z.array(accessBulkChangeSchema).min(1),
  /** Round 27 §2.5: optional reason for a self-grant, shown in the access-log feed if provided. */
  reason: z.string().optional(),
});

export type AccessBulkBody = z.infer<typeof accessBulkBodySchema>;

export const userSchema = z.object({
  dismissedHints: z.array(hintIdSchema).optional(),
  id: z.string(),
  email: z.string(),
  name: z.string(),
  isAdmin: z.boolean(),
  disabled: z.boolean().optional(),
  createdAt: z.string(),
  /** The user's interface language (round 10); absent = DEFAULT_UI_LANGUAGE. */
  lang: uiLanguageSchema.optional(),
  /** Round 15: the handle for @mentions; absent/null = not set. */
  username: usernameSchema.nullable().optional(),
  /**
   * Server-side only: `true` for a built-in system account (13.10.2026: the
   * "Public visitor" user that anonymous public-site assistant runs act as —
   * db/migrations/039_public_assistant.sql). Absent for every real person, so
   * no response about a signed-in user carries it. A system account never
   * signs in and never appears in a people listing.
   */
  isSystem: z.boolean().optional(),
});

export type User = z.infer<typeof userSchema>;

/** The public part of the Sentry setup, handed to the web app by GET /api/auth/state. The DSN is a public key by design. */
export interface SentryWebConfig {
  dsn: string;
  environment: string;
  /** The build (short git sha) when the image was built with FOLIO_RELEASE; the same value the server reports. */
  release?: string;
  /** 0..1, from SENTRY_TRACES_SAMPLE_RATE. */
  tracesSampleRate: number;
  /**
   * Session Replay (text, inputs and media masked; see web/src/sentry). Absent = off. Recording is a rolling in-memory
   * buffer that leaves the browser only when an error happens, when a sampled session is recorded, or when the person
   * attaches it to a "Report a problem".
   */
  replay?: SentryReplayConfig;
}

export interface SentryReplayConfig {
  /** SENTRY_REPLAY (default on when SENTRY_DSN is set; 0/false/off turns it off). */
  enabled: boolean;
  /** 0..1, SENTRY_REPLAY_SESSION_RATE: the share of sessions recorded from the start and sent in full (default 0). */
  sessionSampleRate: number;
  /** 0..1, SENTRY_REPLAY_ON_ERROR: the share of sessions with an error whose last minute is sent (default 1). */
  onErrorSampleRate: number;
}

/** PostHog project token (a public "phc_" key) and ingestion host, handed to the web app by GET /api/auth/state. */
export interface AnalyticsConfig {
  key: string;
  host: string;
}

/** One public demo account, shown as a card on the login screen. The password is public by design — it is only ever served while demo mode is on. */
export interface DemoAccount {
  email: string;
  password: string;
  name: string;
  /** Short free-text label, e.g. "Editor". */
  role: string;
  /** One line about what this account can do, e.g. "Editor in Engineering and Product". */
  description: string;
}

export interface DemoInfo {
  accounts: DemoAccount[];
  /** FOLIO_DEMO_RESET_HOURS — how often the operator resets the data; null = not stated. */
  resetHours: number | null;
}

export { updateUserBodySchema, removeUserBodySchema } from './userAdmin.js';

export const setMemberBodySchema = z.object({ role: spaceRoleSchema });

export const starsSchema = z.object({
  spaces: z.array(z.string()),
  pages: z.array(z.string()),
  /** The personal set of favorite emoji (round 6). The order is kept. */
  emojis: z.array(z.string()).optional(),
});

/** The default set of favorites — everyone sees it until they start their own. */
export const DEFAULT_EMOJI_FAVORITES = ['➕', '➖', '✅', '⛔', '❗', '🚫', '❤️', '🔜', '🛠️', '⚠️', '🆕', '⭐'];

export type Stars = z.infer<typeof starsSchema>;

export const setStarBodySchema = z.object({ starred: z.boolean() });

export interface SpaceMemberInfo {
  user: User;
  role: SpaceRole;
}

export interface PageHistoryEntry {
  rev: number;
  createdAt: string;
}

export interface PageVersionResponse {
  body: string;
  file?: { path: string; ext: string; size: number };
}

/** POST /api/pages/:id/file — the page after its file was replaced, plus the commit that holds the version just replaced (restore it to undo); null when the new file was byte-identical. */
export interface ReplaceFilePageResponse extends PageMeta {
  previousRev: number | null;
}

/**
 * POST /api/access-requests/:id/decision — the administrator's decision.
 * `role` is mandatory for approval: granting access by a silent default is a
 * decision nobody made.
 */
export const decideAccessRequestBodySchema = z
  .object({ decision: z.enum(['approve', 'deny']), role: spaceRoleSchema.optional() })
  .refine((body) => body.decision !== 'approve' || body.role !== undefined, {
    message: 'role is required when approving',
    path: ['role'],
  });

export type DecideAccessRequestBody = z.infer<typeof decideAccessRequestBodySchema>;
