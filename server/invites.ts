import { withPersonalDataWrite } from './auth/personalData.js';
/**
 * Invitations: the only way to get an email-and-password account (besides the
 * one-time bootstrap address, server/auth/signupPolicy.ts). An invitation names
 * one email address, grants a fixed set of space memberships (and optionally
 * instance-admin), expires, can be revoked, and can be used once.
 *
 * The token is stored in plaintext for the same reason share links are: the
 * instance admin's list keeps showing the full link until it is used.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import type { SpaceRole } from '../shared/contracts.js';
import type { InviteInfo } from '../shared/invites.js';
import { query, queryOne } from './db/pool.js';
import { publicUrlOrOrigin } from './publicUrl.js';

export interface InviteGrant { node: string; role: 'viewer' | 'commenter' | 'editor' | 'manager' }

export interface InviteMembership {
  space: string;
  role: SpaceRole;
}

interface InviteRow {
  id: string;
  token: string;
  created_by: string;
  created_by_name: string; // joined from users.name
  is_admin: boolean;
  grants: InviteGrant[];
  // pg parses jsonb to a JS value.
  email: string;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

/** PUBLIC_URL (scheme-normalized — see publicUrl.ts) if set; otherwise the caller-supplied request origin (same fallback shares.ts uses). */
function inviteUrl(token: string, originFallback: string): string {
  return `${publicUrlOrOrigin(originFallback)}/invite/${token}`;
}

function rowToInfo(row: InviteRow, originFallback: string): InviteInfo {
  return {
    id: row.id,
    url: inviteUrl(row.token, originFallback),
    grants: row.grants,
    isAdmin: row.is_admin,
    email: row.email,
    expiresAt: new Date(row.expires_at).toISOString(),
    acceptedAt: row.accepted_at ? new Date(row.accepted_at).toISOString() : null,
    createdBy: row.created_by_name,
    createdAt: new Date(row.created_at).toISOString(),
    revokedAt: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
  };
}

const INVITE_SELECT = `SELECT i.*, u.name AS created_by_name FROM invites i JOIN users u ON u.id = i.created_by`;

export interface CreateInviteInput {
  grants: InviteGrant[];
  isAdmin: boolean;
  email: string;
  expiresAt: Date;
}

export async function createInvite(input: CreateInviteInput, createdBy: string, originFallback: string): Promise<InviteInfo> {
  return withPersonalDataWrite(createdBy, async () => {
    const token = randomBytes(16).toString('hex');
    await query(
      `INSERT INTO invites (id, token, created_by, is_admin, grants, email, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [randomUUID(), token, createdBy, input.isAdmin, JSON.stringify(input.grants), input.email.trim().toLowerCase(), input.expiresAt],
    );
    const row = await queryOne<InviteRow>(`${INVITE_SELECT} WHERE i.token = $1`, [token]);

    return rowToInfo(row!, originFallback);
  });
}

/** Instance admin's list: every invitation, most recent first. */
export async function listAllInvites(originFallback: string): Promise<InviteInfo[]> {
  const rows = await query<InviteRow>(`${INVITE_SELECT} ORDER BY i.created_at DESC`);

  return rows.map((r) => rowToInfo(r, originFallback));
}

/** True when an active (not revoked) invitation with this id exists. */
export async function inviteExists(id: string): Promise<boolean> {
  const row = await queryOne<{ id: string }>('SELECT id FROM invites WHERE id = $1 AND revoked_at IS NULL', [id]);

  return row !== undefined;
}

/** Soft revoke — the row stays (auditable), just no longer acceptable. */
export async function revokeInvite(id: string): Promise<void> {
  const owner = await queryOne<{ created_by: string }>('SELECT created_by FROM invites WHERE id=$1', [id]);

  if (!owner) return;
  await withPersonalDataWrite(owner.created_by, () => query('UPDATE invites SET revoked_at = now() WHERE id = $1', [id]));
}

// ---------------------------------------------------------------------------
// Public surface: GET /api/invite/:token (never 401 — validity is IN the
// payload) and POST /api/invite/:token/accept.
// ---------------------------------------------------------------------------

export interface RawInvite {
  id: string;
  createdByName: string;
  createdBy: string;
  grants: InviteGrant[];
  isAdmin: boolean;
  email: string;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
}

function rowToRaw(row: InviteRow): RawInvite {
  return {
    id: row.id,
    createdByName: row.created_by_name,
    createdBy: row.created_by,
    grants: row.grants,
    isAdmin: row.is_admin,
    email: row.email,
    expiresAt: new Date(row.expires_at).toISOString(),
    acceptedAt: row.accepted_at ? new Date(row.accepted_at).toISOString() : null,
    revokedAt: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
  };
}

/** The row regardless of validity: GET /api/invite/:token tells not_found from revoked/expired/used. */
export async function getInviteByToken(token: string): Promise<RawInvite | undefined> {
  const row = await queryOne<InviteRow>(`${INVITE_SELECT} WHERE i.token = $1`, [token]);

  return row ? rowToRaw(row) : undefined;
}

export type InviteInvalidReason = 'expired' | 'revoked' | 'exhausted' | 'not_found';

/** Pure check, no DB access — shared by the public GET (its `reason` field) and the accept routes. */
export function invalidReason(invite: RawInvite | undefined): InviteInvalidReason | undefined {
  if (!invite) return 'not_found';

  if (invite.revokedAt) return 'revoked';

  if (new Date(invite.expiresAt).getTime() < Date.now()) return 'expired';

  if (invite.acceptedAt) return 'exhausted';

  return undefined;
}

export interface ClaimedInvite {
  id: string;
  inviter: string;
  grants: InviteGrant[];
  isAdmin: boolean;
  email: string;
}

/**
 * Atomically uses the invitation for `email`. The WHERE clause is evaluated
 * against the current row under PostgreSQL's row lock for an UPDATE, so of two
 * concurrent claims exactly one matches; revocation, expiry and the pinned
 * email are checked in the same statement.
 */
export async function claimInviteForEmail(token: string, email: string): Promise<ClaimedInvite | undefined> {
  const owner = await queryOne<{ created_by: string }>('SELECT created_by FROM invites WHERE token=$1', [token]);

  if (!owner) return undefined;

  return withPersonalDataWrite(owner.created_by, async () => {
    const row = await queryOne<InviteRow>(
      `UPDATE invites SET accepted_at = now()
        WHERE token = $1 AND lower(email) = lower($2) AND revoked_at IS NULL AND accepted_at IS NULL AND expires_at > $3
        RETURNING *`,
      [token, email.trim(), new Date()],
    );

    if (!row) return undefined;

    return { id: row.id, inviter: row.created_by, grants: row.grants, isAdmin: row.is_admin, email: row.email };
  });
}
