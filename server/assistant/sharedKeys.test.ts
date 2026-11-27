/**
 * Shared Sotai AI keys: an instance-wide key and a per-space key on top of the
 * personal one (db/migrations/037_assistant_shared_keys.sql).
 *
 * Real PostgreSQL (per-file schema), the real routes via Fastify inject and the
 * real encryption (SOTAI_SECRET). Only the Cursor SDK is mocked: `Cursor.me`
 * accepts any key that starts with `good-` and names it `name-of-<rest of the key>`, and
 * `Cursor.models.list` / `Agent.create` record which key they were called with,
 * so "which key a run uses" is a plain assertion on the mock.
 *
 * This file holds what GET returns and the audit trail, the access rules of the
 * space and instance routes and the encryption refusal; the resolution order and the
 * personal-key policy are in sharedKeysResolution.test.ts. The environment and the
 * fixture are in sharedKeys.testApp.ts.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SharedAssistantKeyInfo, User } from '../../shared/contracts.js';
import { deleteTestSpace, query, setUpSharedKeysFixture, sharedKeys, storage, tearDownSharedKeysFixture, waitUntil } from './sharedKeys.testApp.js';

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
  let outsider: User; // no membership anywhere
  let ownerHeaders: Record<string, string>;
  let spaceAdminHeaders: Record<string, string>;
  let memberHeaders: Record<string, string>;
  let outsiderHeaders: Record<string, string>;
  let slug1: string;
  let slug2: string;

  const createdSpaces: string[] = [];

  const req = (method: 'GET' | 'PUT' | 'DELETE' | 'POST', url: string, cookie: Record<string, string>, payload?: unknown) =>
    app.inject({ method, url, headers: { ...cookie }, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) });

  async function auditRows(action: string) {
    return query<{ actor_id: string | null; target: string | null; meta: Record<string, unknown> | null }>(
      'SELECT actor_id, target, meta FROM audit_log WHERE action = $1 ORDER BY at',
      [action],
    );
  }

  beforeAll(async () => {
    ({ teardownSchema, app, owner, spaceAdmin, member, outsider, ownerHeaders, spaceAdminHeaders, memberHeaders, outsiderHeaders, slug1, slug2 } = await setUpSharedKeysFixture(stamp, createdSpaces));
  });

  afterAll(async () => {
    await tearDownSharedKeysFixture({ app, teardownSchema }, createdSpaces);
  });

  // -------------------------------------------------------------------------
  // (b) What GET returns - and what never leaves the server
  // -------------------------------------------------------------------------

  it('GET info carries the key name, email, who/when - never the key - and the stored value is ciphertext', async () => {
    const put = await req('PUT', '/api/admin/assistant/key', ownerHeaders, { apiKey: 'good-secret-instance-key' });
    expect(put.statusCode).toBe(200);
    const putSpace = await req('PUT', `/api/spaces/${slug1}/assistant-key`, spaceAdminHeaders, { apiKey: 'good-secret-space-key' });
    expect(putSpace.statusCode).toBe(200);

    const instance = await req('GET', '/api/admin/assistant/key', ownerHeaders);
    const space = await req('GET', `/api/spaces/${slug1}/assistant-key`, spaceAdminHeaders);

    for (const res of [put, putSpace, instance, space]) {
      expect(res.body).not.toContain('good-secret-instance-key');
      expect(res.body).not.toContain('good-secret-space-key');
      expect(Object.keys(res.json())).not.toContain('apiKey');
    }

    expect(instance.json()).toMatchObject({
      scope: 'instance',
      space: null,
      configured: true,
      apiKeyName: 'name-of-secret-instance-key',
      email: 'owner@cursor.test',
      updatedBy: { id: owner.id, name: owner.name },
      personalKeysAllowed: true,
      encryptionAvailable: true,
      runtimeAvailable: true,
    });
    expect(typeof (instance.json() as SharedAssistantKeyInfo).updatedAt).toBe('string');
    expect(space.json()).toMatchObject({
      scope: 'space',
      space: slug1,
      configured: true,
      apiKeyName: 'name-of-secret-space-key',
      updatedBy: { id: spaceAdmin.id, name: spaceAdmin.name },
      personalKeysAllowed: null,
    });

    // at rest it is AES-GCM ciphertext (iv + tag + data), not the plaintext
    const [inst] = await query<{ cursor_key_enc: Buffer }>('SELECT cursor_key_enc FROM instance_assistant_settings WHERE id = 1');
    const [sp] = await query<{ cursor_key_enc: Buffer }>('SELECT cursor_key_enc FROM space_assistant_settings WHERE space_slug = $1', [slug1]);
    expect(inst!.cursor_key_enc.toString('utf8')).not.toContain('good-secret-instance-key');
    expect(sp!.cursor_key_enc.toString('utf8')).not.toContain('good-secret-space-key');
    expect((await sharedKeys.getDecryptedInstanceKey())?.apiKey).toBe('good-secret-instance-key');
    expect((await sharedKeys.getDecryptedSpaceKey(slug1))?.apiKey).toBe('good-secret-space-key');

    // an unconfigured space reads as "not configured" for its admin
    const empty = (await req('GET', `/api/spaces/${slug2}/assistant-key`, ownerHeaders)).json() as SharedAssistantKeyInfo;
    expect(empty).toMatchObject({ scope: 'space', space: slug2, configured: false, apiKeyName: null, email: null, updatedAt: null, updatedBy: null });
  });

  it('writes are audited without the key, and a rejected key is a 400 that stores nothing', async () => {
    await waitUntil(async () => (await auditRows('assistant.space_key_set')).length > 0 && (await auditRows('assistant.instance_key_set')).length > 0);
    const [spaceSet] = await auditRows('assistant.space_key_set');
    expect(spaceSet).toMatchObject({ actor_id: spaceAdmin.id, target: slug1 });
    const [instanceSet] = await auditRows('assistant.instance_key_set');
    expect(instanceSet).toMatchObject({ actor_id: owner.id, target: 'instance' });
    expect(JSON.stringify([spaceSet, instanceSet])).not.toContain('good-secret');

    const before = await sharedKeys.getInstanceKeyInfo();
    const bad = await req('PUT', '/api/admin/assistant/key', ownerHeaders, { apiKey: 'bad-key' });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error).toBe('Cursor API key was not accepted');
    expect(await sharedKeys.getInstanceKeyInfo()).toEqual(before);
    expect((await req('PUT', '/api/admin/assistant/key', ownerHeaders, { apiKey: '   ' })).statusCode).toBe(400);
  });

  // -------------------------------------------------------------------------
  // (c) Space route access
  // -------------------------------------------------------------------------

  it('space key route: a plain member is 403, a space admin and an instance admin are in, an unknown space is 404', async () => {
    const url = `/api/spaces/${slug1}/assistant-key`;

    for (const [method, payload] of [['GET', undefined], ['PUT', { apiKey: 'good-x' }], ['DELETE', undefined]] as const) {
      expect((await req(method, url, memberHeaders, payload)).statusCode, `member ${method}`).toBe(403);
      expect((await req(method, url, outsiderHeaders, payload)).statusCode, `outsider ${method}`).toBe(403);
    }

    // nothing changed by the refused PUT/DELETE
    expect((await sharedKeys.getDecryptedSpaceKey(slug1))?.apiKey).toBe('good-secret-space-key');

    expect((await req('GET', url, spaceAdminHeaders)).statusCode).toBe(200);
    expect((await req('PUT', url, spaceAdminHeaders, { apiKey: 'good-by-space-admin' })).statusCode).toBe(200);
    expect((await req('PUT', url, ownerHeaders, { apiKey: 'good-by-instance-admin' })).statusCode).toBe(200);
    expect((await sharedKeys.getSpaceKeyInfo(slug1)).updatedBy?.id).toBe(owner.id);

    // a space admin of space 1 has nothing to say about space 2
    expect((await req('GET', `/api/spaces/${slug2}/assistant-key`, spaceAdminHeaders)).statusCode).toBe(403);

    for (const cookie of [spaceAdminHeaders, ownerHeaders, memberHeaders]) {
      expect((await req('GET', `/api/spaces/no-such-space-${stamp}/assistant-key`, cookie)).statusCode).toBe(404);
      expect((await req('PUT', `/api/spaces/no-such-space-${stamp}/assistant-key`, cookie, { apiKey: 'good-x' })).statusCode).toBe(404);
    }

    expect((await req('DELETE', url, spaceAdminHeaders)).statusCode).toBe(204);
    expect((await sharedKeys.getSpaceKeyInfo(slug1)).configured).toBe(false);
    await waitUntil(async () => (await auditRows('assistant.space_key_removed')).some((row) => row.target === slug1 && row.actor_id === spaceAdmin.id));
  });

  it('a space key goes away with its space', async () => {
    const doomed = await storage.createSpace(`Shared Keys Doomed ${stamp}`, owner.id);
    createdSpaces.push(doomed.slug);
    await sharedKeys.saveSpaceKey(doomed.slug, 'good-doomed', 'name-of-doomed', null, owner.id);
    expect((await sharedKeys.getSpaceKeyInfo(doomed.slug)).configured).toBe(true);
    await deleteTestSpace(doomed.slug);
    expect((await sharedKeys.getSpaceKeyInfo(doomed.slug)).configured).toBe(false);
    expect(await sharedKeys.getDecryptedSpaceKey(doomed.slug)).toBeNull();
  });

  // -------------------------------------------------------------------------
  // (d) Instance routes need an instance admin
  // -------------------------------------------------------------------------

  it('instance key routes: a space admin and a member are 403 on every method, the instance admin is in', async () => {
    const calls = [
      ['GET', '/api/admin/assistant/key', undefined],
      ['PUT', '/api/admin/assistant/key', { apiKey: 'good-x' }],
      ['DELETE', '/api/admin/assistant/key', undefined],
      ['PUT', '/api/admin/assistant/key-policy', { personalKeysAllowed: false }],
    ] as const;

    for (const cookie of [spaceAdminHeaders, memberHeaders, outsiderHeaders]) {
      for (const [method, url, payload] of calls) {
        expect((await req(method, url, cookie, payload)).statusCode, `${method} ${url}`).toBe(403);
      }
    }

    // the refused calls changed nothing
    expect((await sharedKeys.getDecryptedInstanceKey())?.apiKey).toBe('good-secret-instance-key');
    expect(await sharedKeys.getPersonalKeysAllowed()).toBe(true);

    expect((await req('GET', '/api/admin/assistant/key', ownerHeaders)).statusCode).toBe(200);
    const bad = await req('PUT', '/api/admin/assistant/key-policy', ownerHeaders, { personalKeysAllowed: 'no' });
    expect(bad.statusCode).toBe(400);

    const policy = await req('PUT', '/api/admin/assistant/key-policy', ownerHeaders, { personalKeysAllowed: false });
    expect(policy.json()).toMatchObject({ scope: 'instance', configured: true, personalKeysAllowed: false });
    // deleting the key leaves the policy alone
    expect((await req('DELETE', '/api/admin/assistant/key', ownerHeaders)).statusCode).toBe(204);
    expect(await sharedKeys.getPersonalKeysAllowed()).toBe(false);
    expect((await req('GET', '/api/admin/assistant/key', ownerHeaders)).json()).toMatchObject({ configured: false, apiKeyName: null, personalKeysAllowed: false });

    await waitUntil(async () => (await auditRows('assistant.key_policy')).length > 0 && (await auditRows('assistant.instance_key_removed')).length > 0);
    expect((await auditRows('assistant.key_policy'))[0]).toMatchObject({ actor_id: owner.id, meta: { personalKeysAllowed: false } });
    await req('PUT', '/api/admin/assistant/key-policy', ownerHeaders, { personalKeysAllowed: true });
  });

  it('refuses to store a key when the server cannot encrypt it (409) - and keeps nothing', async () => {
    const saved = process.env.SOTAI_SECRET;
    // hasSecretConfigured() reads the live env, so removing it is enough to model "SOTAI_SECRET is not set".
    delete process.env.SOTAI_SECRET;

    try {
      const res = await req('PUT', '/api/admin/assistant/key', ownerHeaders, { apiKey: 'good-no-secret' });
      expect(res.statusCode).toBe(409);
      const resSpace = await req('PUT', `/api/spaces/${slug1}/assistant-key`, spaceAdminHeaders, { apiKey: 'good-no-secret' });
      expect(resSpace.statusCode).toBe(409);
    } finally {
      process.env.SOTAI_SECRET = saved;
    }

    expect((await sharedKeys.getInstanceKeyInfo()).configured).toBe(false);
    expect((await sharedKeys.getSpaceKeyInfo(slug1)).configured).toBe(false);
  });
});
