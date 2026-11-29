import { z } from 'zod';

// ---------- access & permissions (round 27) ----------

/**
 * `private` — explicit members only; `instance` — plus every active user as an
 * implicit viewer; `public` (13.10.2026, published space) — everything `instance`
 * gives PLUS anonymous visitors read it as a public site (see "Public sites"
 * below). An implicit viewer never writes; restricted pages (page_access) and
 * `.agent/**` stay hidden from implicit viewers and from the public alike.
 */
export const spaceVisibilitySchema = z.enum(['private', 'instance', 'public']);

export type SpaceVisibility = z.infer<typeof spaceVisibilitySchema>;

/** True for the visibilities that grant every active user an implicit viewer role (`instance` and `public`). Use this instead of `=== 'instance'`. */
export function spaceOpenToInstance(visibility: SpaceVisibility | string | null | undefined): boolean {
  return visibility === 'instance' || visibility === 'public';
}


// ---------- auth, roles, stars (round 2) ----------

export const spaceRoleSchema = z.enum(['admin', 'editor', 'viewer']);

export type SpaceRole = z.infer<typeof spaceRoleSchema>;

export const spaceAccessRoleSchema = z.enum(['guest', 'viewer', 'editor', 'admin']);

export type SpaceAccessRole = z.infer<typeof spaceAccessRoleSchema>;

export const updateSpaceVisibilityBodySchema = z.object({ visibility: spaceVisibilitySchema });

/**
 * Where pasted/uploaded images of a space go: 'store' = Sotai's content-addressed
 * object storage (default), 'repo' = logical `assets/` paths in the page tree.
 * Both modes store bytes in the immutable asset store.
 */
export const spaceAssetModeSchema = z.enum(['store', 'repo']);

export type SpaceAssetMode = z.infer<typeof spaceAssetModeSchema>;

/** PUT /api/spaces/:space/asset-mode (space admin). */
export const updateSpaceAssetModeBodySchema = z.object({ assetMode: spaceAssetModeSchema });

export type UpdateSpaceAssetModeBody = z.infer<typeof updateSpaceAssetModeBodySchema>;

// ---------- guest view of a space (lane B, guest UX; ADR 0038) ----------

/** A grant role on a folder or page (the kernel's roles without 'none'). */
export const nodeRoleSchema = z.enum(['viewer', 'commenter', 'editor', 'manager']);

export type NodeRole = z.infer<typeof nodeRoleSchema>;

/**
 * One top-level entry of a guest's view of a space: the same nodes, ids, paths and titles as the top level of
 * GET /api/spaces/:space/tree for that guest.
 */
export const guestEntrySchema = z.object({
  id: z.string(),
  kind: z.enum(['folder', 'page']),
  path: z.string(),
  title: z.string(),
  /** The caller's effective role on this node (direct and group grants together). */
  role: nodeRoleSchema,
  /** True when the caller may create a page directly in this folder. Always false for a page. */
  canCreate: z.boolean(),
});

export type GuestEntry = z.infer<typeof guestEntrySchema>;

/**
 * GET /api/spaces/:space/my-access: what the caller can do in this space. 404, as for an unknown space, when the
 * caller cannot read the space. Read from current authorization state on each request.
 */
export const spaceMyAccessSchema = z.object({
  /** The caller's space role, or null for a guest. */
  spaceRole: spaceRoleSchema.nullable(),
  /** True when the caller reads the space only through folder or page grants. */
  guest: z.boolean(),
  /** For a guest: their top-level entries, ordered as in the tree. For a member: []. */
  entries: z.array(guestEntrySchema),
});

export type SpaceMyAccess = z.infer<typeof spaceMyAccessSchema>;
