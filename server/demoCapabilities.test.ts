import { REMOVED_ROUTES } from './demoFixture.js';
import { describe, expect, it } from 'vitest';
import * as authStore from './fixture.js';
import { __resetDemoLimitsForTests } from './demoLimits.js';
import { __resetDemoConfigForTests } from './demo.js';
import { listPersonalTokens } from './auth/tokens.js';
import { getAuth } from './auth/betterAuth.js';
import { ACCOUNTS, setDemoEnv, app, demoEditorHeaders, demoAdminHeaders, realAdminHeaders, demoEditorId, realUserId, state, DISABLED } from './demoFixture.js';
import { httpFixture } from './demoFixture.js';

describe('demo mode over HTTP',()=>{httpFixture();


  it('GET /api/auth/state carries the demo block for a signed-out visitor only in demo mode', async () => {
    const on = await state();
    expect(on.demo?.accounts.map((a) => a.name)).toEqual(['Dana Editor', 'Alex Admin']);
    expect(on.demo?.resetHours).toBe(6);

    setDemoEnv({ accounts: JSON.stringify(ACCOUNTS) });
    const raw = await app.inject({ method: 'GET', url: '/api/auth/state' });
    expect(raw.json()).not.toHaveProperty('demo');
    expect(raw.body).not.toContain('demo-secret');
  });


  it('a signed-in session gets the interval for the banner but no passwords', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/auth/state', headers: { ...demoEditorHeaders } });
    expect(res.json().demo).toEqual({ accounts: [], resetHours: 6 });
    expect(res.body).not.toContain('demo-secret');
  });


  it.each(REMOVED_ROUTES)('removed surface: $name returns 404 for demo and admin users', async ({method,url}) => {
    for (const cookie of [demoEditorHeaders,realAdminHeaders]) {
      expect((await app.inject({method,url,headers:{ ...cookie },payload:{}})).statusCode).toBe(404);
    }
  });

  it.each(DISABLED)('demo mode: cannot $name — 403 for a demo account and for the instance admin', async ({ method, url, payload }) => {
    for (const cookie of [demoEditorHeaders, realAdminHeaders]) {
      const res = await app.inject({ method, url, headers: { ...cookie }, payload: payload ?? {} });
      expect(res.statusCode).toBe(403);
      expect(res.json().error).toMatch(/is disabled in the public demo$/);
    }
  });


  it.each(DISABLED)('outside demo mode: $name is not refused by the demo guard', async ({ method, url, payload }) => {
    setDemoEnv({});
    const res = await app.inject({ method, url, headers: { ...realAdminHeaders }, payload: payload ?? {} });
    expect(res.body).not.toMatch(/disabled in the public demo/);
  });


  it('demo mode: no PAT is minted, and an ordinary preference (language) still saves', async () => {
    const refused = await app.inject({ method: 'POST', url: '/api/me/tokens', headers: { ...demoEditorHeaders }, payload: { name: 'cli', scopes: ['read'] } });
    expect(refused.statusCode).toBe(403);
    expect((await listPersonalTokens(demoEditorId)).length).toBe(0);

    const lang = await app.inject({ method: 'PATCH', url: '/api/me/preferences', headers: { ...demoEditorHeaders }, payload: { lang: 'de' } });
    expect(lang.statusCode).toBe(200);
    expect(lang.json().lang).toBe('de');
  });


  it('outside demo mode a PAT can be minted', async () => {
    setDemoEnv({});
    const res = await app.inject({ method: 'POST', url: '/api/me/tokens', headers: { ...demoEditorHeaders }, payload: { name: 'cli', scopes: ['read'] } });
    expect(res.statusCode).toBe(201);
  });


  it('PATCH /api/users/:id: a demo admin cannot set a password (its own, a demo account\'s or anyone\'s)', async () => {
    const credential = async (id: string) => (await (await getAuth().$context).internalAdapter.findCredentialAccount(id))?.password ?? null;
    const before = await credential(demoEditorId);

    for (const id of [demoEditorId, realUserId]) {
      const res = await app.inject({ method: 'PATCH', url: `/api/users/${id}`, headers: { ...demoAdminHeaders }, payload: { password: 'brand-new-password' } });
      expect(res.statusCode).toBe(403);
    }

    expect(await credential(demoEditorId)).toBe(before);
  });


  it('PATCH /api/users/:id: a demo admin cannot disable or demote a demo account, but can rename an ordinary user', async () => {
    const disable = await app.inject({ method: 'PATCH', url: `/api/users/${demoEditorId}`, headers: { ...demoAdminHeaders }, payload: { disabled: true } });
    expect(disable.statusCode).toBe(403);
    expect((await authStore.findUserById(demoEditorId))!.disabled).toBe(false);

    const rename = await app.inject({ method: 'PATCH', url: `/api/users/${realUserId}`, headers: { ...demoAdminHeaders }, payload: { name: 'Renamed' } });
    expect(rename.statusCode).toBe(200);
  });


  it('PATCH /api/users/:id: the real instance admin (not a demo account) is unaffected', async () => {
    const res = await app.inject({ method: 'PATCH', url: `/api/users/${realUserId}`, headers: { ...realAdminHeaders }, payload: { password: 'brand-new-password' } });
    expect(res.statusCode).toBe(200);
  });
});
