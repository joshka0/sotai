/**
 * Invitations by link (round 9). An invitation is pinned to one email address,
 * expires, can be revoked by an instance admin, and is used once.
 */
import { z } from 'zod';
import { spaceRoleSchema, usernameSchema, type SpaceRole } from './contracts.js';

export const inviteMembershipSchema = z.object({ space: z.string(), role: spaceRoleSchema });

/** The longest an invitation may stay open. */
export const INVITE_MAX_LIFETIME_DAYS = 90;

/** POST /api/invites (instance admin, cookie session): an invitation for one email address, used once. */
export const createInviteBodySchema = z.object({
  /** The memberships the invited person gets. */
  grants: z.array(z.object({ node: z.string(), role: z.enum(['viewer', 'commenter', 'editor', 'manager']) })).default([]),
  /** The invited person becomes an instance administrator. */
  isAdmin: z.boolean().default(false),
  /** Only this address can accept the invitation. */
  email: z.email(),
  /** When the invitation stops working (ISO 8601). Default: 7 days from now; at most INVITE_MAX_LIFETIME_DAYS. */
  expiresAt: z.iso.datetime({ offset: true }).optional(),
});

export interface InviteInfo {
  id: string;
  url: string; // <PUBLIC_URL>/invite/<token>
  grants: { node: string; role: 'viewer' | 'commenter' | 'editor' | 'manager' }[];
  isAdmin: boolean;
  email: string;
  expiresAt: string;
  /** When it was used; an invitation is used once. */
  acceptedAt: string | null;
  createdBy: string;
  createdAt: string;
  revokedAt: string | null;
}

/** GET /api/invite/:token — public, for the acceptance screen. `exhausted` = already used. */
export interface InvitePublicInfo {
  valid: boolean;
  reason?: 'expired' | 'revoked' | 'exhausted' | 'not_found';
  email: string | null;
  spaces: { space: string; name: string; role: SpaceRole }[];
  invitedBy: string;
}

export const acceptInviteBodySchema = z.object({
  name: z.string().min(1),
  email: z.email(),
  password: z.string().min(8),
  /** Optional: the @mention handle can be chosen later in the settings (Entra accounts start without one too). */
  username: usernameSchema.optional(),
});
