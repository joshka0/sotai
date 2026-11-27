import { z } from 'zod';
import { validSharePath } from './sharing.pure.js';

const exactString = z.string().min(1).refine(value => value.trim() === value, 'Surrounding whitespace is not allowed');

export const sharePersonSchema = z.union([
  z.strictObject({ email: z.email() }),
  z.strictObject({ username: exactString }),
]);

export const shareNodeBodySchema = z.strictObject({
  node: z.union([
    z.strictObject({ id: exactString }),
    z.strictObject({ space: exactString, path: z.string().refine(validSharePath, 'Use an exact relative path') }),
  ]),
  people: z.array(sharePersonSchema).min(1).max(100),
  role: z.enum(['none', 'viewer', 'commenter', 'editor', 'manager']),
});

export const shareNodeResultSchema = z.strictObject({
  nodeId: z.string(),
  role: shareNodeBodySchema.shape.role,
  results: z.array(z.union([
    z.strictObject({ person: sharePersonSchema, status: z.enum(['granted', 'revoked']) }),
    z.strictObject({ person: sharePersonSchema, status: z.literal('error'), error: z.enum(['no such user', 'forbidden']) }),
  ])),
  /** Instance admins only: why an email could not resolve, when a required integration check is failing (ADR 0042). */
  notice: z.string().optional(),
});

export type ShareNodeBody = z.infer<typeof shareNodeBodySchema>;

export type ShareNodeResult = z.infer<typeof shareNodeResultSchema>;

/**
 * A person named by a user grant in GET /api/nodes/:id/grants (`people`, guest UX B11): the Access dialog of a manager
 * who has no people directory names them from here. `email` is sent to an instance admin only.
 */
export const grantPersonSchema = z.object({ id: z.string(), name: z.string(), email: z.string().optional() });

export type GrantPerson = z.infer<typeof grantPersonSchema>;
