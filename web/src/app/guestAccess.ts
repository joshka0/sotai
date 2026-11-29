import { Schema } from 'effect';
import { nodeRoleSchema, type GuestEntry as GuestEntryContract } from '@shared/spaceAccess';

/** One top-level entry of a guest's view of a space (GET /api/spaces/:space/my-access, ADR 0038 "Guest view"). */
export const GuestEntry = Schema.Struct({
  id: Schema.String,
  kind: Schema.Literals(['folder', 'page']),
  path: Schema.String,
  title: Schema.String,
  role: Schema.Literals(nodeRoleSchema.options),
  canCreate: Schema.Boolean,
}) satisfies Schema.Schema<GuestEntryContract>;

export type GuestEntry = typeof GuestEntry.Type;

/**
 * The query key of `my-access`. It sits under `['tree', space]`, so every refresh of the space's tree (a write, a live
 * signal, a reconnect) refreshes it too: a revoked grant leaves the notice and the labels with the tree.
 */
export const myAccessKey = (space: string): ReadonlyArray<string> => ['tree', space, 'my-access'];

/** A guest's entries from the server's answer, or null when the answer is not shaped as the contract says. */
export const guestEntriesOf = (data: unknown): GuestEntry[] | null => {
  if (typeof data !== 'object' || data === null || !('entries' in data) || !Array.isArray(data.entries)) return null;

  return data.entries.filter(Schema.is(GuestEntry));
};

/** The bundle key of a role's word: View, Comment, Edit, Manage. */
export const guestRoleKey = (role: GuestEntry['role']): string => `guestAccess.role.${role}`;
