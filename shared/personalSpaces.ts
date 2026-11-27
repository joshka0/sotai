// Personal spaces (ADR 0047 "Personal space", JOS-38): the contract between the server and both builds' interfaces.
import { z } from 'zod';

/** A team space is shared by its members. A personal space belongs to one person, its only manager. */
export const spaceKindSchema = z.enum(['team', 'personal']);

export type SpaceKind = z.infer<typeof spaceKindSchema>;

/**
 * The answer of `POST /api/admin/personal-spaces`: the administrator's batch that gives each active person without a
 * personal space one. `created` names each new space; `refused` names each person whose space was not made, with the
 * kernel's reason. Nothing of a refused person's space remains.
 */
export const personalSpacesResultSchema = z.object({
  created: z.array(z.object({ userId: z.string(), slug: z.string() })),
  refused: z.array(z.object({ userId: z.string(), reason: z.string() })),
});

export type PersonalSpacesResult = z.infer<typeof personalSpacesResultSchema>;

/** The answer of `PUT /api/spaces/:space/public-settings` for a personal space: it is never published. */
export const PERSONAL_SPACE_NOT_PUBLISHED = 'a personal space cannot be published';
