import { z } from 'zod';
import type { SpaceKind } from './personalSpaces.js';

export const accessBatchChangeSchema = z.object({
  space: z.string().min(1),
  subject: z.object({ type: z.enum(['user', 'group', 'agent', 'anonymous']), id: z.string().min(1) }),
  role: z.string(),
});

export const accessBatchBodySchema = z.object({ changes: z.array(accessBatchChangeSchema) });

export type AccessBatchChange = z.infer<typeof accessBatchChangeSchema>;

export type AccessBatchResult = { ok: true } | { ok: false; refusals: { index: number; reason: string }[] };

export type AccessMatrix = {
  groups: { id: string; name: string }[];
  /** `kind` and, for a personal space, `owner` (its owner's user id, kept after the owner is removed: removal disables the person) let the screen group personal spaces apart. */
  spaces: { id: string; name: string; kind: SpaceKind; owner?: string; grants: { type: 'user' | 'group'; id: string; role: 'viewer' | 'commenter' | 'editor' | 'manager' }[] }[];
};
