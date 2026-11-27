/**
 * Shared piece of collab-awareness identity: editor/collab.ts,
 * diagrams/boardCollab.ts and tables/collab/useTableCollab.ts each open a
 * y-websocket session and publish `{ name, color, colorLight }` into that
 * session's awareness under the `user` field — that shape is what a
 * neighbour's cursor/selection renders. Historically all three only ever
 * minted a random anonymous identity (`anonUser()`), stored per-browser in
 * localStorage, with no idea a signed-in user could exist — hence a logged-in
 * person showing up to collaborators as "Gentle Lynx". This module is the
 * ONE place that decides what a signed-in user's identity looks like there,
 * so the three call sites stay in sync instead of drifting.
 *
 * Lives in app/ rather than editor/ specifically so diagrams/boardCollab.ts
 * can use it too: that module's own docblock explains why it refuses to
 * import from editor/ (editor/ already imports diagrams/, so the reverse
 * edge would be a cycle). app/auth/AuthProvider.tsx's own import chain
 * (api.ts, i18n, roles, LoginScreen) never reaches editor/ or
 * diagrams/, and editor/ and diagrams/ already import other app/ modules
 * elsewhere — so this adds no cycle in either direction.
 */
import type { User } from '@shared/contracts';
import { useSessionProjection } from './fk/session/projection';

/**
 * Round (page presence): `id` and `username` are ADDITIONS to this shape,
 * not a replacement — every existing reader of a peer's awareness `user`
 * field (board cursors in diagrams/boardCollab.ts, cell highlights in
 * tables/collab/awareness.ts) only ever looked at `name`/`color`/
 * `colorLight`, so those two keep working unmodified against a neighbour on
 * either the old or the new bundle. Both new fields are OPTIONAL: an
 * anonymous guest (anonUser() in editor/collab.ts and diagrams/boardCollab.ts)
 * has neither a real `id` nor a `username` and simply omits them — see
 * app/presence.ts's reducePagePresence for how that absence is handled
 * (dedup falls back to the awareness clientId).
 */
export interface CollabIdentity {
  /** Signed-in user's id — absent for an anonymous share-link guest. */
  id?: string;
  name: string;
  /** @handle, when the signed-in user has set one. */
  username?: string;
  color: string;
  colorLight: string;
}

/**
 * Tiny, stable string hash (djb2 variant) — not for security, just needs to
 * spread ordinary user ids reasonably evenly across a small palette and, for
 * the same input, always land on the same index.
 */
function hashToIndex(input: string, modulo: number): number {
  let hash = 5381;

  for (let i = 0; i < input.length; i++) {
    hash = (hash * 33) ^ input.charCodeAt(i);
  }

  return Math.abs(hash) % modulo;
}

/**
 * The awareness identity for a SIGNED-IN user: their real `name`, falling
 * back to `@username` when `name` is empty (and to the empty name itself if
 * even that isn't set — schema requires a non-empty name on creation, so
 * this only matters for odd historical data). The colour is derived
 * deterministically from `user.id` rather than randomised — unlike the
 * anonymous identity, a real person should be the same colour to every
 * collaborator, in every browser, even after clearing localStorage.
 *
 * `palette` is the CALLER's own PALETTE array — editor/collab.ts and
 * diagrams/boardCollab.ts each keep an independent copy of the same colours
 * (see boardCollab.ts's docblock for why), and tables/collab/useTableCollab.ts
 * reuses editor's. Taking it as a parameter means this module doesn't need
 * its own third copy, and the colour always comes from the palette actually
 * in use at that call site.
 */
export function resolveAuthedIdentity(user: Pick<User, 'id' | 'name' | 'username'>, palette: readonly string[]): CollabIdentity {
  const name = user.name.trim() ? user.name : user.username ? `@${user.username}` : user.name;
  const color = palette[hashToIndex(user.id, palette.length)];

  return { id: user.id, name, username: user.username || undefined, color, colorLight: `${color}33` };
}

/** Returns undefined while session identity is unresolved, null for a guest, or the confirmed user. */
export function useOptionalSessionUser(): User | null | undefined {
  const { model } = useSessionProjection();

  if (model.phase._tag === 'Failed') return null;

  return model.phase._tag === 'Authenticated' || model.phase._tag === 'Guest' ? model.phase.state.user : undefined;
}
