import { z } from 'zod';

/**
 * A handle for mentions: 2–32 characters, [a-z0-9._-], starts with a letter
 * or a digit, stored in lower case. In markdown a mention is the plain text
 * `@username` (files stay readable); highlighting happens only when the
 * handle exists and is visible in the space.
 */
/**
 * Normalization before validation (08.09.2026, owner's request: "people
 * sometimes write @username — the at sign must be ignored and removed"): trim
 * spaces, strip ALL leading `@` and lower-case. After that the same format
 * applies, so `@Ivan.K `, `Ivan.K` and `ivan.k` give one and the same stored
 * handle, `ivan.k`.
 */
export function normalizeUsername(input: string): string {
  return input.trim().replace(/^@+/, '').toLowerCase();
}

export const usernameSchema = z
  .string()
  .transform(normalizeUsername)
  .pipe(z.string().min(2).max(32).regex(/^[a-z0-9][a-z0-9._-]*$/));

/** PATCH /api/users/:id (instance admin, cookie session). `password` sets the user's email-and-password credential. */
export const updateUserBodySchema = z.object({
  name: z.string().min(1).optional(),
  username: usernameSchema.nullable().optional(),
  isAdmin: z.boolean().optional(),
  password: z.string().min(8).optional(),
  disabled: z.boolean().optional(),
});

export const removeUserBodySchema = z.object({ confirmSelfRemoval: z.boolean().optional() });

