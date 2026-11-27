/**
 * Shared Sotai AI keys: which key a request resolves to, in the order personal ->
 * space -> instance -> environment, and the personal-key policy
 * (db/migrations/037_assistant_shared_keys.sql).
 *
 * Real PostgreSQL (per-file schema), the real routes via Fastify inject and the
 * real encryption (SOTAI_SECRET). Only the Cursor SDK is mocked: `Cursor.me`
 * accepts any key that starts with `good-` and names it `name-of-<rest of the key>`, and
 * `Cursor.models.list` / `Agent.create` record which key they were called with,
 * so "which key a run uses" is a plain assertion on the mock.
 * The environment and the fixture are in sharedKeys.testApp.ts.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AssistantSettings, SharedAssistantKeyInfo, User } from '../../shared/contracts.js';
import { assistantStore, resolveApiKey, runs, setUpSharedKeysFixture, sharedKeys, tearDownSharedKeysFixture, waitUntil } from './sharedKeys.testApp.js';

// --- Mocks (hoisted above the imports below) ---------------------------------

const sdkMock = vi.hoisted(() => {
  const run = {
    supports: () => false,
    wait: async () => ({ status: 'finished', result: 'Stub reply' }),
    cancel: async () => {},
  };

  const agent = {
    reload: async () => {},
    send: vi.fn(async () => run),
    close: async () => {},
  };

  return {
    modelsListKeys: [] as string[],
    meKeys: [] as string[],
    agentKeys: [] as string[],
    me: vi.fn(async (options: { apiKey: string }) => {
      sdkMock.meKeys.push(options.apiKey);

      if (!options.apiKey.startsWith('good-')) throw new Error('invalid api key');

      // The name must not contain the key itself, or "the response never contains the key" could not be asserted.
      return { apiKeyName: `name-of-${options.apiKey.slice('good-'.length)}`, userEmail: 'owner@cursor.test' };
    }),
    modelsList: vi.fn(async (options: { apiKey: string }) => {
      sdkMock.modelsListKeys.push(options.apiKey);

      return [{ id: 'auto', displayName: 'Auto', description: null }];
    }),
    resume: vi.fn(async (_id: string, options: { apiKey: string }) => {
      sdkMock.agentKeys.push(options.apiKey);

      return agent;
    }),
    create: vi.fn(async (options: { apiKey: string }) => {
      sdkMock.agentKeys.push(options.apiKey);

      return agent;
    }),
    configure: vi.fn(),
  };
});

vi.mock('@cursor/sdk', () => ({
  Cursor: { configure: sdkMock.configure, me: sdkMock.me, models: { list: sdkMock.modelsList } },
  JsonlLocalAgentStore: class {},
  Agent: { resume: sdkMock.resume, create: sdkMock.create },
}));

// Writes ~/.cursor/cli-config.json — must never run from a test.
vi.mock('./cursorCliConfig.js', () => ({ ensureAssistantCursorPermissions: vi.fn() }));

describe('shared Sotai AI keys (real PG, fastify inject, mocked Cursor SDK)', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  const stamp = Date.now();

  let owner: User; // instance admin
  let spaceAdmin: User; // explicit admin of space 1 only
  let member: User; // editor in space 1
  let ownerHeaders: Record<string, string>;
  let spaceAdminHeaders: Record<string, string>;
  let memberHeaders: Record<string, string>;
  let outsiderHeaders: Record<string, string>;
  let slug1: string;
  let slug2: string;

  const createdSpaces: string[] = [];

  const req = (method: 'GET' | 'PUT' | 'DELETE' | 'POST', url: string, cookie: Record<string, string>, payload?: unknown) =>
    app.inject({ method, url, headers: { ...cookie }, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) });

  beforeAll(async () => {
    ({ teardownSchema, app, owner, spaceAdmin, member, ownerHeaders, spaceAdminHeaders, memberHeaders, outsiderHeaders, slug1, slug2 } = await setUpSharedKeysFixture(stamp, createdSpaces));
  });

  afterAll(async () => {
    await tearDownSharedKeysFixture({ app, teardownSchema }, createdSpaces);
  });

  // -------------------------------------------------------------------------
  // (a) Resolution order: personal -> space -> instance -> environment
  // -------------------------------------------------------------------------

  it('with no key anywhere: nothing resolves, settings say "none", a run is refused with the generic 409', async () => {
    expect(await resolveApiKey(member.id, slug1)).toBeNull();
    const settings = (await req('GET', `/api/assistant/settings?space=${slug1}`, memberHeaders)).json() as AssistantSettings;
    expect(settings).toMatchObject({ apiKeyConfigured: false, apiKeySource: 'none', apiKeyName: null, personalKeysAllowed: true });

    const run = await req('POST', '/api/assistant/runs', memberHeaders, { message: 'hello', runMode: 'ask', startNew: true, space: slug1 });
    expect(run.statusCode).toBe(409);
    expect(run.json().error).toBe('No Sotai AI key is configured — add your own key in account settings or ask an administrator');
  });

  it('the operator environment key is the last resort', async () => {
    process.env.CURSOR_API_KEY = 'env-key';

    try {
      expect(await resolveApiKey(member.id, slug1)).toEqual({ apiKey: 'env-key', source: 'environment', apiKeyName: null });
      const settings = (await req('GET', '/api/assistant/settings', memberHeaders)).json() as AssistantSettings;
      expect(settings).toMatchObject({ apiKeyConfigured: true, apiKeySource: 'environment', apiKeyName: null });
    } finally {
      delete process.env.CURSOR_API_KEY;
    }
  });

  it('personal -> space -> instance -> environment, and the space level only applies inside that space', async () => {
    process.env.CURSOR_API_KEY = 'env-key';

    try {
      // instance admin sets the instance key; it beats the environment
      const setInstance = await req('PUT', '/api/admin/assistant/key', ownerHeaders, { apiKey: 'good-instance' });
      expect(setInstance.statusCode).toBe(200);
      expect(await resolveApiKey(member.id, null)).toEqual({ apiKey: 'good-instance', source: 'instance', apiKeyName: 'name-of-instance' });

      // a space admin sets the key of space 1; it beats the instance key in space 1 only
      const setSpace = await req('PUT', `/api/spaces/${slug1}/assistant-key`, spaceAdminHeaders, { apiKey: 'good-space' });
      expect(setSpace.statusCode).toBe(200);
      expect(await resolveApiKey(member.id, slug1)).toEqual({ apiKey: 'good-space', source: 'space', apiKeyName: 'name-of-space' });
      expect((await resolveApiKey(member.id, slug2))?.source).toBe('instance');
      expect((await resolveApiKey(member.id, null))?.source).toBe('instance');

      // the settings endpoint reports the same, per space
      const inSpace = (await req('GET', `/api/assistant/settings?space=${slug1}`, memberHeaders)).json() as AssistantSettings;
      expect(inSpace).toMatchObject({ apiKeySource: 'space', apiKeyName: 'name-of-space', apiKeyConfigured: true });
      const elsewhere = (await req('GET', `/api/assistant/settings?space=${slug2}`, memberHeaders)).json() as AssistantSettings;
      expect(elsewhere).toMatchObject({ apiKeySource: 'instance', apiKeyName: 'name-of-instance' });

      // a personal key beats both
      await assistantStore.saveCursorKey(member.id, 'good-personal', 'name-of-personal', null);
      expect(await resolveApiKey(member.id, slug1)).toEqual({ apiKey: 'good-personal', source: 'personal', apiKeyName: 'name-of-personal' });
      const personal = (await req('GET', `/api/assistant/settings?space=${slug1}`, memberHeaders)).json() as AssistantSettings;
      expect(personal).toMatchObject({ apiKeySource: 'personal', apiKeyName: 'name-of-personal' });

      // the model list and a run use the resolved key (observed at the SDK)
      sdkMock.modelsListKeys.length = 0;
      expect((await req('GET', `/api/assistant/models?space=${slug1}`, memberHeaders)).statusCode).toBe(200);
      expect(sdkMock.modelsListKeys).toEqual(['good-personal']);

      // removing the personal key falls back to the space key; removing that, to the instance key; then to the environment
      expect((await req('DELETE', '/api/assistant/settings/key', memberHeaders)).statusCode).toBe(204);
      sdkMock.modelsListKeys.length = 0;
      await req('GET', `/api/assistant/models?space=${slug1}`, memberHeaders);
      expect(sdkMock.modelsListKeys).toEqual(['good-space']);

      expect((await req('DELETE', `/api/spaces/${slug1}/assistant-key`, spaceAdminHeaders)).statusCode).toBe(204);
      expect((await resolveApiKey(member.id, slug1))?.source).toBe('instance');

      expect((await req('DELETE', '/api/admin/assistant/key', ownerHeaders)).statusCode).toBe(204);
      expect(await resolveApiKey(member.id, slug1)).toEqual({ apiKey: 'env-key', source: 'environment', apiKeyName: null });
    } finally {
      delete process.env.CURSOR_API_KEY;
    }
  });

  it('a run in a space starts with that space\'s key', async () => {
    await req('PUT', `/api/spaces/${slug1}/assistant-key`, spaceAdminHeaders, { apiKey: 'good-space-run' });
    sdkMock.agentKeys.length = 0;
    const run = await req('POST', '/api/assistant/runs', memberHeaders, { message: 'hello', runMode: 'ask', startNew: true, space: slug1 });
    expect(run.statusCode).toBe(202);
    const { runId } = run.json() as { runId: string };
    await waitUntil(() => runs.peek(runId)?.status === 'done');
    expect(sdkMock.agentKeys.length).toBeGreaterThan(0);
    expect(new Set(sdkMock.agentKeys)).toEqual(new Set(['good-space-run']));
    await req('DELETE', `/api/spaces/${slug1}/assistant-key`, spaceAdminHeaders);
  });

  it('personalKeysAllowed=false skips the personal key, refuses a new one (403) but still lets it be removed', async () => {
    await sharedKeys.saveInstanceKey('good-instance-2', 'name-of-instance-2', null, owner.id);
    await assistantStore.saveCursorKey(member.id, 'good-personal', 'name-of-personal', null);
    expect((await resolveApiKey(member.id, null))?.source).toBe('personal');

    const policy = await req('PUT', '/api/admin/assistant/key-policy', ownerHeaders, { personalKeysAllowed: false });
    expect(policy.statusCode).toBe(200);
    expect((policy.json() as SharedAssistantKeyInfo).personalKeysAllowed).toBe(false);
    expect(await sharedKeys.getPersonalKeysAllowed()).toBe(false);

    // the stored personal key is ignored: instance key wins, and so does the space key inside its space
    expect(await resolveApiKey(member.id, null)).toEqual({ apiKey: 'good-instance-2', source: 'instance', apiKeyName: 'name-of-instance-2' });
    await sharedKeys.saveSpaceKey(slug1, 'good-space-2', 'name-of-space-2', null, spaceAdmin.id);
    expect((await resolveApiKey(member.id, slug1))?.source).toBe('space');
    const settings = (await req('GET', `/api/assistant/settings?space=${slug1}`, memberHeaders)).json() as AssistantSettings;
    expect(settings).toMatchObject({ personalKeysAllowed: false, apiKeySource: 'space' });

    const put = await req('PUT', '/api/assistant/settings/key', memberHeaders, { apiKey: 'good-another' });
    expect(put.statusCode).toBe(403);
    expect(put.json().error).toBe('Personal AI keys are disabled on this instance');
    expect((await req('DELETE', '/api/assistant/settings/key', memberHeaders)).statusCode).toBe(204);

    // switching the policy back brings personal keys back
    await req('PUT', '/api/admin/assistant/key-policy', ownerHeaders, { personalKeysAllowed: true });
    expect((await req('PUT', '/api/assistant/settings/key', memberHeaders, { apiKey: 'good-another' })).statusCode).toBe(200);
    expect((await resolveApiKey(member.id, slug1))?.source).toBe('personal');

    await sharedKeys.deleteSpaceKey(slug1);
    await sharedKeys.deleteInstanceKey();
    await assistantStore.deleteCursorKey(member.id);
  });

  it('?space= does not leak: a space the caller cannot read, or an unknown one, is just "no space level"', async () => {
    await sharedKeys.saveInstanceKey('good-instance-3', 'name-of-instance-3', null, owner.id);
    await sharedKeys.saveSpaceKey(slug1, 'good-space-3', 'name-of-space-3', null, spaceAdmin.id);

    try {
      const secretSpace = await req('GET', `/api/assistant/settings?space=${slug1}`, outsiderHeaders);
      const unknownSpace = await req('GET', `/api/assistant/settings?space=no-such-space-${stamp}`, outsiderHeaders);
      expect(secretSpace.statusCode).toBe(200);
      expect(secretSpace.json()).toEqual(unknownSpace.json());
      expect(secretSpace.json()).toMatchObject({ apiKeySource: 'instance', apiKeyName: 'name-of-instance-3' });
      // and a member does see the space level
      expect((await req('GET', `/api/assistant/settings?space=${slug1}`, memberHeaders)).json()).toMatchObject({ apiKeySource: 'space' });
      // an overlong value is a 400, not a lookup
      expect((await req('GET', `/api/assistant/settings?space=${'x'.repeat(201)}`, memberHeaders)).statusCode).toBe(400);
    } finally {
      await sharedKeys.deleteSpaceKey(slug1);
      await sharedKeys.deleteInstanceKey();
    }
  });
});
