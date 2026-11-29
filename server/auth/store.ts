import { rowToUser, type UserRow } from './userRecord.js';
export { userFromAuthRecord } from './userRecord.js';
import * as authorization from '../authorization/store.js';
import * as kernel from '../authz/kernel.js';
import { requestFor } from '../authorization/identity.js';
/**
 * Users, memberships, visibility and stars in PostgreSQL. Sign-in itself
 * (passwords, sessions, tokens) belongs to Better Auth (betterAuth.ts); the
 * `users` table is shared: Better Auth reads and writes its sign-in columns,
 * this module Sotai's own (is_admin, disabled, lang, username, is_system).
 */
import { randomUUID } from 'node:crypto';
import type {
  AccessLogEntry,
  MentionableUser,
  SpaceMemberInfo,
  SpaceRole,
  SpaceVisibility,
  UiLanguage,
  User,
} from '../../shared/contracts.js';
import { conflict, notFound } from '../errors.js';
import { query, queryOne } from '../db/pool.js';
import { serverText } from '../serverText.js';

/**
 * The built-in "Public visitor" system user (db/migrations/039_public_assistant.sql):
 * the identity anonymous public-site assistant runs act as. A system user never
 * signs in, never holds a session or an API token, and is never listed as a
 * person; its access is decided in session.ts (public spaces only), not by
 * memberships.
 */
export const PUBLIC_VISITOR_USER_ID = '00000000-0000-4000-8000-0000000f0110';

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export async function findUserByEmail(email: string): Promise<User | undefined> {
  // citext does the case-insensitive comparison; no manual lowercasing needed.
  const row = await queryOne<UserRow>('SELECT * FROM users WHERE email = $1', [email.trim()]);
  return row ? rowToUser(row) : undefined;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function findUserById(id: string): Promise<User | undefined> {
  // Ids reach here from tokens and URLs; a value that is not a uuid names nobody.
  if (!UUID_RE.test(id)) return undefined;
  const row = await queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [id]);
  return row ? rowToUser(row) : undefined;
}

/** True for a built-in system account (by id: the public visitor; or by the `is_system` flag of the row). */
export async function isSystemUserId(id: string): Promise<boolean> {
  if (id === PUBLIC_VISITOR_USER_ID) return true;
  const row = await queryOne<{ is_system: boolean }>('SELECT is_system FROM users WHERE id::text = $1', [id]);
  return row?.is_system ?? false;
}

/** Slugs of every published (`visibility: 'public'`) space — the only spaces a system user can read (session.ts). */
export async function listPublicSpaceSlugs(): Promise<string[]> {
  const rows = await query<{ slug: string }>("SELECT slug FROM spaces WHERE visibility = 'public'");
  return rows.map((r) => r.slug);
}

/** Every person (system accounts excluded) — GET /api/users, the access matrix, page-access candidates. */
export async function listUsers(): Promise<User[]> {
  const rows = await query<UserRow>('SELECT * FROM users WHERE NOT is_system ORDER BY created_at');
  return rows.map(rowToUser);
}

/**
 * GET /api/spaces/:space/mentionable lists people with granted read on the
 * space (rule 122). Admin read alone does not qualify. Publication and
 * share links count when the request permits them.
 *
 * Only users who chose a username appear. The list is name-sorted and has
 * no pagination: teams are small. The kernel excludes disabled users.
 */
export async function listMentionableUsers(space: string): Promise<MentionableUser[]> {
  const { state } = await authorization.current(), nat = await authorization.id('node', space);
  const result: MentionableUser[] = [];
  for (const user of await listUsers()) if (user.username && kernel.readAnswer(state, await requestFor(user), nat).$ === 'Found') result.push({ username: user.username, name: user.name });
  return result.sort((a, b) => a.name.localeCompare(b.name));
}

export interface CreateUserInput {
  email: string;
  name: string;
  isAdmin: boolean;
  username?: string;
}

/**
 * Inserts a user row with no way to sign in yet: no credential, no session.
 * Accounts that people use are created by Better Auth (an invitation, the
 * bootstrap address, Entra); this is for server code and test fixtures that
 * need a person to own data.
 */
export async function createUser(input: CreateUserInput): Promise<User> {
  try {
    const row = await queryOne<UserRow>(
      `INSERT INTO users (id, email, name, is_admin, username)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [randomUUID(), input.email.trim().toLowerCase(), input.name.trim(), input.isAdmin, input.username?.toLowerCase() ?? null],
    );
    return rowToUser(row!);
  } catch (err) {
    if (isUniqueViolation(err)) {
      const constraint = String((err as { constraint?: string }).constraint ?? '');
      if (constraint.includes('username')) throw conflict('this username is already taken');
      throw conflict('a user with this email already exists');
    }
    throw err;
  }
}

/** Round 10: PATCH /api/me/preferences {lang}. Set-only — the schema has no way to clear back to "no preference" (matches DEV-PLAN's PATCH .../preferences {lang} shape). */
export async function updateUserLang(userId: string, lang: UiLanguage): Promise<User> {
  const row = await queryOne<UserRow>('UPDATE users SET lang = $1 WHERE id = $2 RETURNING *', [lang, userId]);
  if (!row) throw notFound('user');
  return rowToUser(row);
}

/**
 * Round 15: PATCH /api/me/preferences {username}. `username` is lower-cased
 * here too (not just by the route's pre-validation normalize) so this
 * function keeps the "always lower-case in the DB" invariant on its own,
 * regardless of what a future caller passes in. `null` unsets the handle
 * (Postgres UNIQUE allows any number of NULLs, so this never conflicts).
 * A taken handle surfaces as 409 — the route wants a clear message, not a
 * raw pg unique-violation.
 */
export async function updateUsername(userId: string, username: string | null): Promise<User> {
  const normalized = username === null ? null : username.toLowerCase();
  let row: UserRow | undefined;
  try {
    row = await queryOne<UserRow>('UPDATE users SET username = $1 WHERE id = $2 RETURNING *', [normalized, userId]);
  } catch (err) {
    if (isUniqueViolation(err)) throw conflict('this username is already taken');
    throw err;
  }
  if (!row) throw notFound('user');
  return rowToUser(row);
}

export async function isUsernameTaken(username: string): Promise<boolean> {
  const row = await queryOne<{ id: string }>('SELECT id FROM users WHERE username = $1', [username.toLowerCase()]);
  return row !== undefined;
}

export interface UpdateUserInput {
  name?: string;
  username?: string | null;
  isAdmin?: boolean;
  disabled?: boolean;
}

/** Pure business-rule check (no mutation): would this patch leave the instance with zero active admins? */
export async function wouldRemoveLastActiveAdmin(id: string, patch: UpdateUserInput): Promise<boolean> {
  const current = await findUserById(id);
  if (!current || current.disabled || !current.isAdmin) return false; // not currently an active admin: nothing to protect
  const staysAdmin = patch.isAdmin === undefined ? true : patch.isAdmin;
  const staysEnabled = patch.disabled === undefined ? true : !patch.disabled;
  if (staysAdmin && staysEnabled) return false; // still an active admin after the patch
  const row = await queryOne<{ count: string }>('SELECT COUNT(*) FROM users WHERE id <> $1 AND is_admin AND NOT disabled', [id]);
  return Number(row?.count ?? '0') === 0;
}

/**
 * Caller (routes) is responsible for calling wouldRemoveLastActiveAdmin first
 * and rejecting if true, and, when disabling, for ending the user's sessions
 * and sockets (server/auth/accounts.ts disableUser).
 */
export async function updateUser(id: string, patch: UpdateUserInput): Promise<User> {
  let row: UserRow | undefined;
  try {
    row = await queryOne<UserRow>(
      `UPDATE users SET
         name = COALESCE($2, name),
         is_admin = COALESCE($3, is_admin),
         disabled = COALESCE($4, disabled),
         username = CASE WHEN $5 THEN $6 ELSE username END,
         updated_at = now()
       WHERE id = $1
       RETURNING *`,
      [id, patch.name?.trim() ?? null, patch.isAdmin ?? null, patch.disabled ?? null, patch.username !== undefined, patch.username?.toLowerCase() ?? null],
    );
  } catch (err) {
    if (isUniqueViolation(err)) throw conflict('this username is already taken');
    throw err;
  }
  if (!row) throw notFound('user');
  return rowToUser(row);
}

// ---------------------------------------------------------------------------
// Sessions (Better Auth's `sessions` table, read for the live sockets)
// ---------------------------------------------------------------------------

/**
 * Of these raw session tokens, the ones that — RIGHT NOW — belong to an
 * unexpired session of an active user who can read `space`. The batch twin of
 * `session.effectiveRole(user, space) !== undefined`: the same rule (an
 * explicit membership, or an `instance`-visible space; a disabled user gets
 * nothing; no instance-admin bypass), answered for a whole set of live sockets
 * in one query instead of three queries per socket. Used to decide who may be
 * told "the tree of this space changed" (server/treeSignal.ts) — a socket is
 * authenticated once, at upgrade, so the answer has to be re-checked at send
 * time or a logged-out tab and a removed member would keep listening.
 * server/treeSignal.test.ts asserts this stays equal to effectiveRole.
 */
export async function sessionsThatCanReadSpace(space: string, tokens: readonly string[]): Promise<Set<string>> {
  if (tokens.length === 0) return new Set();
  const rows = await query<{ token: string; user_id: string }>('SELECT token,user_id FROM sessions WHERE token=ANY($1::text[]) AND expires_at > $2', [[...tokens], new Date()]);
  const { state } = await authorization.current(), nat = await authorization.id('node', space), result = new Set<string>();
  for (const row of rows) if (kernel.check(state, await requestFor({ id: row.user_id }), { $: 'Read' }, nat)) result.add(row.token);
  return result;
}

// ---------------------------------------------------------------------------
// Space memberships
// ---------------------------------------------------------------------------

export async function getMembershipRole(space: string, userId: string): Promise<SpaceRole | undefined> {
  const rank = kernel.recheck((await authorization.current()).state, await requestFor({ id: userId }), await authorization.id('node', space));
  return rank >= 4 ? 'admin' : rank >= 3 ? 'editor' : rank >= 1 ? 'viewer' : undefined;
}

export async function listMembersOf(space: string): Promise<Record<string, SpaceRole>> {
  const result: Record<string, SpaceRole> = {};
  for (const user of await listUsers()) { const role = await getMembershipRole(space, user.id); if (role) result[user.id] = role; }
  return result;
}

/**
 * Every member of `space` with full user details attached (name/email/
 * username/etc), for the members dialog
 * (GET /api/spaces/:space/members) and round 22's admin spaces list alike.
 * A membership row whose user has since been deleted is silently omitted
 * rather than surfaced as a broken entry (defensive; space_members.user_id
 * is itself FK ON DELETE CASCADE, so this window shouldn't normally exist).
 */
export async function listMembersWithDetails(space: string): Promise<SpaceMemberInfo[]> {
  const roles = await listMembersOf(space);
  const members: SpaceMemberInfo[] = [];
  for (const [userId, role] of Object.entries(roles)) {
    const user = await findUserById(userId);
    if (!user) continue;
    members.push({ user, role });
  }
  return members;
}

export async function spacesForUser(userId: string): Promise<Record<string, SpaceRole>> {
  const result: Record<string, SpaceRole> = {};
  for (const node of (await authorization.current()).nodes) if (node.type === 'space' && !node.deleted) { const role = await getMembershipRole(node.id, userId); if (role) result[node.id] = role; }
  return result;
}

export async function listAdminSpaceSlugs(userId: string): Promise<string[]> {
  return Object.entries(await spacesForUser(userId)).filter(([, role]) => role === 'admin').map(([id]) => id).sort();
}

export async function listAllMemberships(): Promise<{ userId: string; space: string; role: SpaceRole }[]> {
  const result: { userId: string; space: string; role: SpaceRole }[] = [];
  for (const user of await listUsers()) for (const [space, role] of Object.entries(await spacesForUser(user.id))) result.push({ userId: user.id, space, role });
  return result;
}

// ---------------------------------------------------------------------------
// Space visibility (round 27, spec-access.md §3)
// ---------------------------------------------------------------------------

export async function getSpaceVisibility(space: string): Promise<SpaceVisibility | undefined> {
  const row = await queryOne<{ visibility: SpaceVisibility }>('SELECT visibility FROM spaces WHERE slug = $1', [space]);
  return row?.visibility;
}

/** Every space slug currently `visibility: 'instance'` or `'public'` (a public space is also open to the whole instance) — used by membershipsFor to add each as an implicit viewer entry. */
export async function listInstanceVisibleSpaceSlugs(): Promise<string[]> {
  const rows = await query<{ slug: string }>("SELECT slug FROM spaces WHERE visibility IN ('instance', 'public')");
  return rows.map((r) => r.slug);
}



// ---------------------------------------------------------------------------
// Access-change log (round 27, spec-access.md §2.4/§7 — audit_log rows for
// access.grant/access.revoke/access.self_grant/space.visibility/space.public_settings,
// read back for the space's "Access changes" feed and a user's own access panel).
// ---------------------------------------------------------------------------

const ACCESS_LOG_ACTIONS = ['access.grant', 'access.revoke', 'access.self_grant', 'space.visibility', 'space.public_settings'];

/** Space-level events: they have no target user, so they only belong to the space's own feed (never a single user's access panel). */
const SPACE_LEVEL_ACCESS_LOG_ACTIONS = ['space.visibility', 'space.public_settings'];

interface AuditLogRow {
  id: string;
  action: string;
  actor_id: string | null;
  target: string | null;
  meta: Record<string, unknown> | null;
  at: string;
  actor_name: string | null;
}

/** actor_name is null when actor_id is null (fire-and-forget guest/system action, rare for access events) OR the actor user has since been deleted (audit_log.actor_id is ON DELETE SET NULL — see audit.ts) — either way the row itself is kept, just with a placeholder name. */
function rowToAccessLogEntry(row: AuditLogRow, language?: string): AccessLogEntry {
  return {
    id: String(row.id),
    action: row.action as AccessLogEntry['action'],
    actorId: row.actor_id,
    actorName: row.actor_name ?? serverText('audit.deletedUser', language),
    target: row.target ?? '',
    meta: row.meta ?? {},
    at: new Date(row.at).toISOString(),
  };
}

/** GET /api/spaces/:space/access-log — newest first. */
export async function listAccessLogForSpace(space: string, limit = 50, language?: string): Promise<AccessLogEntry[]> {
  const rows = await query<AuditLogRow>(
    `SELECT al.id, al.action, al.actor_id, al.target, al.meta, al.at, u.name AS actor_name
       FROM audit_log al
       LEFT JOIN users u ON u.id = al.actor_id
      WHERE al.action = ANY($1) AND al.target = $2
      ORDER BY al.at DESC
      LIMIT $3`,
    [ACCESS_LOG_ACTIONS, space, limit],
  );
  return rows.map((row) => rowToAccessLogEntry(row, language));
}

/** GET /api/users/:id/access — every access.* event where THIS user was the target (meta.targetUserId), newest first. space.visibility / space.public_settings events have no target user, so they're excluded here (they belong to the space's own log, not any one user's). */
export async function listAccessLogForUser(userId: string, limit = 50, language?: string): Promise<AccessLogEntry[]> {
  const rows = await query<AuditLogRow>(
    `SELECT al.id, al.action, al.actor_id, al.target, al.meta, al.at, u.name AS actor_name
       FROM audit_log al
       LEFT JOIN users u ON u.id = al.actor_id
      WHERE al.action = ANY($1) AND al.meta ->> 'targetUserId' = $2
      ORDER BY al.at DESC
      LIMIT $3`,
    [ACCESS_LOG_ACTIONS.filter((a) => !SPACE_LEVEL_ACCESS_LOG_ACTIONS.includes(a)), userId, limit],
  );
  return rows.map((row) => rowToAccessLogEntry(row, language));
}

// ---------------------------------------------------------------------------
// Stars
// ---------------------------------------------------------------------------

export { getStars, setSpaceStar, setPageStar, setEmojiStar } from './stars.js';

// ---------------------------------------------------------------------------

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';
}

export async function dismissHint(userId: string, hint: import('../../shared/contracts.js').HintId): Promise<User> {
  const row = await queryOne<UserRow>(`UPDATE users SET dismissed_hints = ARRAY(SELECT DISTINCT unnest(dismissed_hints || ARRAY[$2]::text[])) WHERE id=$1 RETURNING *`, [userId, hint]);
  if (!row) throw notFound('user');
  return rowToUser(row);
}
