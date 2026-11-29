/**
 * The member's assistant settings (/api/assistant/settings, /models) and the
 * Cursor key routes (personal key, space key). Cookie session only.
 *
 * The settings answer depends on the instance runtime (runtimePolicy.ts):
 * Off says so and nothing else; Bedrock reports the configured model and the
 * AWS credential readiness, never a key; the agent service keeps its own model
 * and credentials; Cursor reports its key resolution.
 * Every Cursor-only change or check refuses (409) unless Cursor is selected,
 * before any key is decrypted or Cursor is contacted. Deleting a stored key
 * stays available under every runtime.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { AssistantConnectionCheck, AssistantModelsResponse, AssistantSettings, User } from '../../shared/contracts.js';
import { AGENT_SERVICE_MODEL, BEDROCK_MODELS, saveAssistantKeyBodySchema, updateAssistantModelBodySchema } from '../../shared/contracts.js';
import * as session from '../auth/session.js';
import { assertNotDemo } from '../demo.js';
import { badRequest, conflict, forbidden, notFound, HttpError } from '../errors.js';
import { parseBody } from '../validate.js';
import { hasSecretConfigured } from '../secretCrypto.js';
import * as storage from '../storage.js';
import { recordAudit } from '../audit.js';
import { assistantNoKeyMessage } from './messages.js';
import * as assistantStore from './store.js';
import { cursorRuntimeAvailable, listCursorModels, verifyCursorApiKey } from './cursorRuntime.js';
import { authorizedKeySpace, resolveApiKey, resolveKeySource } from './cursorKeys.js';
import { credentialReadiness } from './bedrock/failures.js';
import { currentPolicy, requireCursorRuntime, requireRuntimeOn } from './runtimePolicy.js';
import * as sharedKeys from './sharedKeys.js';

async function buildSettingsResponse(userId: string, space: string | null): Promise<AssistantSettings> {
  const policy = await currentPolicy();

  if (policy.runtime === 'off') return { runtime: 'off' };

  if (policy.runtime === 'agent') return { runtime: 'agent', model: AGENT_SERVICE_MODEL, credentialSource: 'agent-service', credentialReadiness: 'unchecked' };

  if (policy.runtime === 'bedrock') {
    return { runtime: 'bedrock', model: policy.bedrockModelId, credentialSource: 'aws-default-chain', credentialReadiness: credentialReadiness(policy.revision) };
  }

  const settings = await assistantStore.getSettings(userId);
  const picked = await resolveKeySource(userId, space, settings);

  return {
    runtime: 'cursor',
    model: settings.modelId,
    apiKeyConfigured: picked.source !== 'none',
    apiKeySource: picked.source,
    apiKeyName: picked.apiKeyName,
    personalKeysAllowed: picked.personalKeysAllowed,
    encryptionAvailable: hasSecretConfigured(),
    runtimeAvailable: cursorRuntimeAvailable(),
  };
}

/**
 * Gate of the space-key routes: 404 `space not found` for a slug that does not
 * exist, 403 unless the caller administers the space (an instance admin or an
 * explicit `admin` member — session.canAdministerSpace, the same rule as the
 * rest of the space administration). The key is operational data in
 * PostgreSQL, so a plain member never reads even its name.
 */
async function requireSpaceKeyAdmin(request: FastifyRequest, space: string): Promise<User> {
  const user = request.authUser!;

  if (!(await storage.spaceExists(space))) throw notFound('space');

  if (!(await session.canAdministerSpace(user, space))) throw forbidden('requires space admin');

  return user;
}

export function registerAssistantSettingsRoutes(app: FastifyInstance): void {
  app.get('/api/assistant/settings', async (request) => {
    session.requireCookieAuth(request);
    const user = request.authUser!;

    return buildSettingsResponse(user.id, await authorizedKeySpace(request, user));
  });

  app.get('/api/assistant/models', async (request) => {
    session.requireCookieAuth(request);
    const user = request.authUser!;
    const policy = await requireRuntimeOn();

    if (policy.runtime === 'agent') return { items: [{ id: AGENT_SERVICE_MODEL, label: 'Agent service', description: null }], error: null } satisfies AssistantModelsResponse;

    if (policy.runtime === 'bedrock') {
      // The configured profile only: no catalog request, and no effect on credential readiness.
      const items = BEDROCK_MODELS.filter((model) => model.id === policy.bedrockModelId).map((model) => ({ id: model.id, label: model.label, description: null }));

      return { items, error: null } satisfies AssistantModelsResponse;
    }

    const space = await authorizedKeySpace(request, user);
    const [resolved, current] = await Promise.all([resolveApiKey(user.id, space), assistantStore.getModel(user.id)]);
    let items: AssistantModelsResponse['items'] = [{ id: 'auto', label: 'Auto', description: null }];
    let error: string | null = null;

    if (resolved && cursorRuntimeAvailable()) {
      try {
        items = await listCursorModels(resolved.apiKey);
      } catch (err) {
        if (err instanceof HttpError) throw err;
        // The settings screen must stay usable even if Cursor's catalog is down —
        // but the reason has to be visible (it was silently swallowed before).
        error = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
        request.log.warn({ err }, 'assistant: Cursor model catalog failed');
      }
    } else if (!resolved) {
      error = 'no Cursor API key';
    }

    if (!items.some((item) => item.id === current)) items.push({ id: current, label: current, description: null });

    return { items, error } satisfies AssistantModelsResponse;
  });

  app.put('/api/assistant/settings/model', async (request) => {
    session.requireCookieAuth(request);
    const user = request.authUser!;
    await requireCursorRuntime();
    const body = parseBody(updateAssistantModelBodySchema, request.body);
    const space = await authorizedKeySpace(request, user);

    if (body.model !== 'auto') {
      const resolved = await resolveApiKey(user.id, space);

      if (!resolved) throw conflict(assistantNoKeyMessage());

      if (!cursorRuntimeAvailable()) throw new HttpError(503, 'Cursor SDK requires Node.js 22.13 or newer');
      const models = await listCursorModels(resolved.apiKey);

      if (!models.some((item) => item.id === body.model)) throw badRequest('Cursor model is not available');
    }

    await assistantStore.saveModel(user.id, body.model);

    return buildSettingsResponse(user.id, space);
  });

  app.post('/api/assistant/settings/check', async (request) => {
    session.requireCookieAuth(request);
    const user = request.authUser!;
    await requireCursorRuntime();
    const supplied = (request.body as { apiKey?: string } | undefined)?.apiKey?.trim();
    const apiKey = supplied || (await resolveApiKey(user.id, await authorizedKeySpace(request, user)))?.apiKey;

    if (!apiKey || !cursorRuntimeAvailable()) return { ok: false, apiKeyName: null } satisfies AssistantConnectionCheck;

    try {
      const identity = await verifyCursorApiKey(apiKey);

      return { ok: true, apiKeyName: identity.apiKeyName } satisfies AssistantConnectionCheck;
    } catch (err) {
      if (err instanceof HttpError) throw err;

      return { ok: false, apiKeyName: null } satisfies AssistantConnectionCheck;
    }
  });

  app.put('/api/assistant/settings/key', async (request) => {
    assertNotDemo('Connecting an AI key');
    session.requireCookieAuth(request);
    const user = request.authUser!;
    await requireCursorRuntime();

    // The instance policy: an admin who switched personal keys off means the shared key is the only one in use, so a new personal key could never be used.
    if (!(await sharedKeys.getPersonalKeysAllowed())) throw forbidden('Personal AI keys are disabled on this instance');

    if (!hasSecretConfigured()) throw conflict('FOLIO_SECRET is not configured on this server — Cursor API keys cannot be stored securely.');

    if (!cursorRuntimeAvailable()) throw new HttpError(503, 'Cursor SDK requires Node.js 22.13 or newer');
    const body = parseBody(saveAssistantKeyBodySchema, request.body);
    let identity: Awaited<ReturnType<typeof verifyCursorApiKey>>;

    try {
      identity = await verifyCursorApiKey(body.apiKey);
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw badRequest('Cursor API key was not accepted');
    }

    await assistantStore.saveCursorKey(user.id, body.apiKey, identity.apiKeyName, identity.email);
    recordAudit(user.id, 'user.cursor_connected', user.id, { source: 'assistant' });

    return { ok: true, apiKeyName: identity.apiKeyName } satisfies AssistantConnectionCheck;
  });

  app.delete('/api/assistant/settings/key', async (request, reply) => {
    session.requireCookieAuth(request);
    const user = request.authUser!;
    await assistantStore.deleteCursorKey(user.id);
    recordAudit(user.id, 'user.cursor_disconnected', user.id, { source: 'assistant' });
    reply.status(204);

    return null;
  });

  // --- Space-wide shared key (/api/spaces/:space/assistant-key) -------------
  // One Cursor key for a whole space: set by a space admin (or an instance
  // admin), used by every member's runs in that space unless they have their
  // own key (and the instance policy allows it). Never returned, only the name.

  app.get('/api/spaces/:space/assistant-key', async (request) => {
    session.requireCookieAuth(request);
    const { space } = request.params as { space: string };
    await requireSpaceKeyAdmin(request, space);

    return sharedKeys.buildSpaceKeyInfo(space);
  });

  app.put('/api/spaces/:space/assistant-key', async (request) => {
    assertNotDemo('Connecting an AI key');
    session.requireCookieAuth(request);
    const { space } = request.params as { space: string };
    const user = await requireSpaceKeyAdmin(request, space);
    await requireCursorRuntime();
    const verified = await sharedKeys.verifySharedKeyBody(request.body);
    await sharedKeys.saveSpaceKey(space, verified.apiKey, verified.apiKeyName, verified.email, user.id);
    recordAudit(user.id, 'assistant.space_key_set', space, { keyName: verified.apiKeyName });

    return sharedKeys.buildSpaceKeyInfo(space);
  });

  app.delete('/api/spaces/:space/assistant-key', async (request, reply) => {
    session.requireCookieAuth(request);
    const { space } = request.params as { space: string };
    const user = await requireSpaceKeyAdmin(request, space);
    await sharedKeys.deleteSpaceKey(space);
    recordAudit(user.id, 'assistant.space_key_removed', space);
    reply.status(204);

    return null;
  });
}
