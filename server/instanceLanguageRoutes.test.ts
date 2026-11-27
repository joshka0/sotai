/**
 * The instance default interface language over HTTP: PUT /api/admin/instance-language (who may set it), GET
 * /api/auth/state (who reads it), and the rule that a default never becomes a person's saved choice.
 * Fastify inject on a real PostgreSQL schema with real Better Auth sessions.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { AuthState } from '../shared/contracts.js';
import { uiLanguageSchema } from '../shared/uiLanguage.js';
import { setUpTestSchema } from './db/testSchema.js';
import { HttpError } from './errors.js';
import * as authStore from './fixture.js';
import { requireIdentity } from './auth/identity.js';
import { registerProtectedAuthRoutes, registerPublicAuthRoutes } from './auth/routes.js';
import { sessionHeadersFor } from './auth/testSessions.js';
import { createPersonalToken } from './auth/tokens.js';
import { __resetDemoConfigForTests } from './demo.js';
import { registerInstanceLanguageRoutes } from './instanceLanguageRoutes.js';

describe('the instance default interface language', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let pool: ReturnType<typeof import('./db/pool.js').getPool>;
  let admin: Record<string, string>;
  let spaceAdmin: Record<string, string>;
  let person: Record<string, string>;
  let readPat: string;
  let writePat: string;
  let personId: string;

  const put = (headers: Record<string, string>, payload?: unknown) =>
    app.inject({ method: 'PUT', url: '/api/admin/instance-language', headers: { ...headers, ...(payload === undefined ? {} : { 'content-type': 'application/json' }) }, payload: payload === undefined ? undefined : JSON.stringify(payload) });

  const rawState = async (headers: Record<string, string> = {}) => {
    const res = await app.inject({ method: 'GET', url: '/api/auth/state', headers });
    expect(res.statusCode).toBe(200);

    return res.json() as AuthState;
  };

  const stored = async () => (await pool.query('SELECT ui_lang FROM instance_settings WHERE id = 1')).rows[0].ui_lang as string | null;
  const asAdmin = () => ({ ...admin });

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    pool = (await import('./db/pool.js')).getPool();
    const adminUser = await authStore.createUser({ email: 'admin@instance-language.test', name: 'Admin', isAdmin: true });
    const spaceAdminUser = await authStore.createUser({ email: 'space-admin@instance-language.test', name: 'Space Admin', isAdmin: false });
    const personUser = await authStore.createUser({ email: 'person@instance-language.test', name: 'Person', isAdmin: false });
    personId = personUser.id;
    const space = await authStore.createSpace('Language Space', adminUser.id);
    await authStore.setMembership(space.slug, spaceAdminUser.id, 'admin');
    admin = await sessionHeadersFor(adminUser.id);
    spaceAdmin = await sessionHeadersFor(spaceAdminUser.id);
    person = await sessionHeadersFor(personUser.id);
    readPat = (await createPersonalToken(adminUser.id, 'read', ['read'])).token;
    writePat = (await createPersonalToken(adminUser.id, 'write', ['read', 'write'])).token;

    const app_ = Fastify();
    app_.decorateRequest('authUser', null);
    app_.setErrorHandler((err, _request, reply) => {
      if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

      return reply.status((err as { statusCode?: number }).statusCode ?? 500).send({ error: err instanceof Error ? err.message : 'internal error' });
    });
    await app_.register(fastifyCookieModule.default);
    registerPublicAuthRoutes(app_);
    await app_.register(async (protectedScope) => {
      protectedScope.addHook('onRequest', requireIdentity);
      registerProtectedAuthRoutes(protectedScope);
      registerInstanceLanguageRoutes(protectedScope);
    });
    await app_.ready();
    app = app_;
  });
  afterAll(async () => {
    await app?.close();
    await teardownSchema();
  });
  afterEach(async () => {
    delete process.env.SOTAI_DEMO_MODE;
    __resetDemoConfigForTests();
    await pool.query('UPDATE instance_settings SET ui_lang = NULL WHERE id = 1');
  });

  describe('GET /api/auth/state', () => {
    it('has no instanceLanguage key while none is set, and the language once an administrator sets it', async () => {
      expect(await rawState()).not.toHaveProperty('instanceLanguage');
      await pool.query(`UPDATE instance_settings SET ui_lang = 'ru' WHERE id = 1`);
      expect((await rawState()).instanceLanguage).toBe('ru');
      expect((await rawState({ ...person })).instanceLanguage).toBe('ru');
    });
  });

  describe('PUT /api/admin/instance-language', () => {
    it('an instance administrator on a cookie session sets it; the state shows it; null clears it and the key leaves the state', async () => {
      const set = await put(asAdmin(), { lang: 'ru' });
      expect(set.statusCode).toBe(200);
      expect(set.json()).toEqual({ lang: 'ru' });
      expect(await stored()).toBe('ru');
      expect((await rawState()).instanceLanguage).toBe('ru');

      const cleared = await put(asAdmin(), { lang: null });
      expect(cleared.statusCode).toBe(200);
      expect(cleared.json()).toEqual({ lang: null });
      expect(await stored()).toBeNull();
      expect(await rawState()).not.toHaveProperty('instanceLanguage');
    });

    it('accepts each of the twelve languages', async () => {
      for (const lang of uiLanguageSchema.options) {
        const res = await put(asAdmin(), { lang });
        expect(res.statusCode, lang).toBe(200);
        expect(await stored(), lang).toBe(lang);
      }
    });

    it.each([
      ['an unsupported language', { lang: 'pl' }],
      ['an empty object', {}],
      ['an extra key', { lang: 'de', theme: 'dark' }],
      ['a non-string language', { lang: 7 }],
      ['an upper-case code', { lang: 'DE' }],
    ])('refuses %s with 400 and changes nothing', async (_name, body) => {
      await pool.query(`UPDATE instance_settings SET ui_lang = 'fr' WHERE id = 1`);
      const res = await put(asAdmin(), body);
      expect(res.statusCode).toBe(400);
      expect(await stored()).toBe('fr');
    });

    it('refuses a missing body with 400', async () => {
      const res = await put(asAdmin());
      expect(res.statusCode).toBe(400);
      expect(await stored()).toBeNull();
    });

    it('refuses a space administrator and an ordinary person with 403, and changes nothing', async () => {
      for (const cookie of [spaceAdmin, person]) {
        const res = await put({ ...cookie }, { lang: 'de' });
        expect(res.statusCode).toBe(403);
      }

      expect(await stored()).toBeNull();
    });

    it('refuses a read token and a write token with 403, and changes nothing', async () => {
      for (const pat of [readPat, writePat]) {
        const res = await put({ authorization: `Bearer ${pat}` }, { lang: 'de' });
        expect(res.statusCode).toBe(403);
      }

      expect(await stored()).toBeNull();
    });

    it('refuses a request with no session with 401', async () => {
      const res = await put({}, { lang: 'de' });
      expect(res.statusCode).toBe(401);
      expect(await stored()).toBeNull();
    });

    it('is refused for everyone in public demo mode, and changes nothing', async () => {
      process.env.SOTAI_DEMO_MODE = '1';
      __resetDemoConfigForTests();
      const res = await put(asAdmin(), { lang: 'de' });
      expect(res.statusCode).toBe(403);
      expect(res.json().error).toMatch(/public demo/);
      expect(await stored()).toBeNull();
    });

    it('writes an audit row instance.language with the language in meta', async () => {
      await pool.query(`DELETE FROM audit_log WHERE action = 'instance.language'`);
      await put(asAdmin(), { lang: 'sv' });
      let rows: { meta: { lang: string } }[] = [];

      for (let attempt = 0; attempt < 50 && rows.length === 0; attempt++) {
        rows = (await pool.query(`SELECT meta FROM audit_log WHERE action = 'instance.language'`)).rows;

        if (rows.length === 0) await new Promise((resolve) => setTimeout(resolve, 20));
      }

      expect(rows).toHaveLength(1);
      expect(rows[0].meta).toEqual({ lang: 'sv' });
    });

    it('answers 500 naming the migrations when the settings row is missing, never a default', async () => {
      await pool.query('DELETE FROM instance_settings');

      try {
        const res = await put(asAdmin(), { lang: 'de' });
        expect(res.statusCode).toBe(500);
        expect(res.json().error).toMatch(/migrations/);
        expect((await app.inject({ method: 'GET', url: '/api/auth/state' })).statusCode).toBe(500);
      } finally {
        await pool.query('INSERT INTO instance_settings (id) VALUES (1)');
      }
    });
  });

  describe('the default is not a person\'s saved choice', () => {
    it('setting it leaves every user\'s own language untouched; a person who chose sv keeps it, one who did not has none', async () => {
      const chose = await authStore.createUser({ email: 'chose-sv@instance-language.test', name: 'Chose sv', isAdmin: false });
      await authStore.updateUserLang(chose.id, 'sv');
      await put(asAdmin(), { lang: 'de' });

      const langs = (await pool.query('SELECT email, lang FROM users WHERE email LIKE $1 ORDER BY email', ['%@instance-language.test'])).rows;
      expect(langs.find((u) => u.email === 'chose-sv@instance-language.test').lang).toBe('sv');
      expect(langs.filter((u) => u.email !== 'chose-sv@instance-language.test').every((u) => u.lang === null)).toBe(true);

      const state = await rawState({ ...person });
      expect(state.instanceLanguage).toBe('de');
      expect(state.user?.lang).toBeUndefined();
      expect((await authStore.findUserById(personId))?.lang).toBeUndefined();
    });
  });

  describe('PATCH /api/me/preferences', () => {
    it('stores each of the twelve languages as the person\'s choice and refuses pl', async () => {
      for (const lang of uiLanguageSchema.options) {
        const res = await app.inject({ method: 'PATCH', url: '/api/me/preferences', headers: { ...person, 'content-type': 'application/json' }, payload: JSON.stringify({ lang }) });
        expect(res.statusCode, lang).toBe(200);
        expect((await authStore.findUserById(personId))?.lang, lang).toBe(lang);
      }

      const refused = await app.inject({ method: 'PATCH', url: '/api/me/preferences', headers: { ...person, 'content-type': 'application/json' }, payload: JSON.stringify({ lang: 'pl' }) });
      expect(refused.statusCode).toBe(400);
      expect((await authStore.findUserById(personId))?.lang).toBe('et');
      await pool.query('UPDATE users SET lang = NULL WHERE id = $1', [personId]);
    });
  });
});
