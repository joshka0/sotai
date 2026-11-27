/**
 * Cursor key resolution, without and with decryption. Used only while Cursor
 * is the selected runtime (runtimePolicy.ts): under Off or Bedrock no stored
 * key is read, decrypted or checked.
 */
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { AssistantKeySource, User } from '../../shared/contracts.js';
import { HttpError } from '../errors.js';
import { parseBody } from '../validate.js';
import * as assistantStore from './store.js';
import type { AssistantSettingsRow } from './store.js';
import { requireAssistantSpaceAccess } from './access.js';
import * as sharedKeys from './sharedKeys.js';

/** `?space=<slug>` on the settings routes: optional, trimmed, bounded. */
const keySpaceQuerySchema = z.object({ space: z.string().trim().max(200).optional() });

/**
 * The space level of the key lookup for a read-style route: the slug from
 * `?space=` only when the caller may read that space (viewer+, the same gate as
 * a run — requireAssistantSpaceAccess). An unknown slug and a space the caller
 * cannot see are both just "no space level" (null), never an error, so the
 * answer cannot be used to probe which private slugs exist.
 */
export async function authorizedKeySpace(request: FastifyRequest, user: User): Promise<string | null> {
  const { space } = parseBody(keySpaceQuerySchema, request.query ?? {});

  if (!space) return null;

  try {
    await requireAssistantSpaceAccess(user, space);
  } catch (err) {
    if (err instanceof HttpError && err.status === 404) return null;
    throw err;
  }

  return space;
}

type ResolvedKeySource = { source: AssistantKeySource; apiKeyName: string | null; personalKeysAllowed: boolean };

/**
 * Which level supplies the key, WITHOUT decrypting anything (so the settings
 * screen keeps working when SOTAI_SECRET is missing or was changed).
 * Precedence: personal (only while the instance policy allows personal keys) →
 * the current space's shared key → the instance-wide shared key → the operator's
 * CURSOR_API_KEY. `space` must already be authorized by the caller.
 */
export async function resolveKeySource(userId: string, space: string | null, personal?: AssistantSettingsRow): Promise<ResolvedKeySource> {
  const [personalKeysAllowed, settings] = await Promise.all([sharedKeys.getPersonalKeysAllowed(), personal ?? assistantStore.getSettings(userId)]);

  if (personalKeysAllowed && settings.hasKey) return { source: 'personal', apiKeyName: settings.cursorKeyName, personalKeysAllowed };

  if (space) {
    const spaceKey = await sharedKeys.getSpaceKeyInfo(space);

    if (spaceKey.configured) return { source: 'space', apiKeyName: spaceKey.apiKeyName, personalKeysAllowed };
  }

  const instanceKey = await sharedKeys.getInstanceKeyInfo();

  if (instanceKey.configured) return { source: 'instance', apiKeyName: instanceKey.apiKeyName, personalKeysAllowed };

  if (process.env.CURSOR_API_KEY?.trim()) return { source: 'environment', apiKeyName: null, personalKeysAllowed };

  return { source: 'none', apiKeyName: null, personalKeysAllowed };
}

/** Decrypted key for a run / a model list / a check. `space` is the already-authorized space the user is working in, or null. */
export async function resolveApiKey(
  userId: string,
  space: string | null,
): Promise<{ apiKey: string; source: AssistantKeySource; apiKeyName: string | null } | null> {
  const picked = await resolveKeySource(userId, space);
  let apiKey: string | null = null;

  switch (picked.source) {
    case 'personal':
      apiKey = await assistantStore.getDecryptedCursorKey(userId);
      break;
    case 'space':
      apiKey = (await sharedKeys.getDecryptedSpaceKey(space!))?.apiKey ?? null;
      break;
    case 'instance':
      apiKey = (await sharedKeys.getDecryptedInstanceKey())?.apiKey ?? null;
      break;
    case 'environment':
      apiKey = process.env.CURSOR_API_KEY?.trim() || null;
      break;
    case 'none':
      break;
  }

  return apiKey ? { apiKey, source: picked.source, apiKeyName: picked.apiKeyName } : null;
}
