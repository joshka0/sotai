import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import * as authStore from './fixture.js';
import { setDemoEnv, app } from './demoFixture.js';
import { httpFixture } from './demoFixture.js';
import { DEMO_MSG, demoSpaceAdminHeaders, realSpaceAdminHeaders, demoSpaceAdminId, freshSpace } from './demoAdminFixture.js';
import { adminFixture } from './demoAdminFixture.js';

describe('demo mode over HTTP',()=>{httpFixture();
describe('space-admin actions (demo-admin-guards)',()=>{adminFixture();


    describe('publishing is allowed in the demo (owner decision 14.10), except hostnames and the public Ask', () => {
      const HOSTNAMES_MSG = /Subdomains and custom domains are disabled in the public demo/;

      type Visibility = 'public' | 'instance' | 'private';

      type Settings = { subdomain: string | null; domain: string | null; allowDownload: boolean; allowAssistant: boolean };

      const setVisibility = (cookie: Record<string, string>, slug: string, visibility: Visibility) =>
        app.inject({ method: visibility === 'public' ? 'PUT' : 'DELETE', url: `/api/nodes/${slug}/publication`, headers: { ...cookie } });

      const putSettings = (cookie: Record<string, string>, slug: string, over: Partial<Settings> = {}) =>
        app.inject({
          method: 'PUT',
          url: `/api/spaces/${slug}/public-settings`,
          headers: { ...cookie },
          payload: { subdomain: null, domain: null, allowDownload: true, allowAssistant: false, ...over },
        });

      const getSettings = (cookie: Record<string, string>, slug: string) => app.inject({ method: 'GET', url: `/api/spaces/${slug}/public-settings`, headers: { ...cookie } });
      const anonymousSite = (slug: string) => app.inject({ method: 'GET', url: `/api/public/spaces/${slug}` });

      it('a demo account that administers a space can publish it, change the site settings and take it down again', async () => {
        const f = await freshSpace();
        expect((await anonymousSite(f.slug)).statusCode).toBe(404); // private to start with

        const published = await setVisibility(demoSpaceAdminHeaders, f.slug, 'public');
        expect(published.statusCode).toBe(200);
        expect(published.json()).toEqual({ ok: true });

        const saved = await putSettings(demoSpaceAdminHeaders, f.slug, { allowDownload: true });
        expect(saved.statusCode).toBe(200);
        expect(saved.json().visibility).toBe('public');
        expect(saved.json().settings).toMatchObject({ subdomain: null, domain: null, allowDownload: true, allowAssistant: false });
        expect(saved.json().urls.path).toContain(`/public/${f.slug}`);
        expect((await getSettings(demoSpaceAdminHeaders, f.slug)).statusCode).toBe(200);

        const site = await anonymousSite(f.slug);
        expect(site.statusCode).toBe(200);
        expect(site.json()).toMatchObject({ space: f.slug, allowDownload: true, allowAssistant: false, mode: 'path' });

        expect((await putSettings(demoSpaceAdminHeaders, f.slug, { allowDownload: false })).statusCode).toBe(200);
        expect((await anonymousSite(f.slug)).json().allowDownload).toBe(false);

        const down = await setVisibility(demoSpaceAdminHeaders, f.slug, 'instance');
        expect(down.statusCode).toBe(200);
        expect((await anonymousSite(f.slug)).statusCode).toBe(404);
      });

      it('the roles still decide: a demo account that is only an editor of the space cannot publish it', async () => {
        const f = await freshSpace();
        await authStore.setMembership(f.slug, demoSpaceAdminId, 'editor');

        for (const res of [await setVisibility(demoSpaceAdminHeaders, f.slug, 'public'), await putSettings(demoSpaceAdminHeaders, f.slug)]) {
          expect(res.statusCode).toBe(403);
          expect(res.json().error).toMatch(/forbidden|requires instance admin, or admin role in this space/);
          expect(res.json().error).not.toMatch(DEMO_MSG);
        }

        expect((await anonymousSite(f.slug)).statusCode).toBe(404);
      });

      it('a subdomain or a custom domain is refused with 400 for everyone in demo mode (demo account and ordinary admin alike); nothing is saved', async () => {
        const f = await freshSpace();
        expect((await setVisibility(demoSpaceAdminHeaders, f.slug, 'public')).statusCode).toBe(200);

        for (const cookie of [demoSpaceAdminHeaders, realSpaceAdminHeaders]) {
          for (const over of [{ subdomain: 'docs' }, { domain: 'docs.example.com' }, { subdomain: 'docs', domain: 'docs.example.com' }]) {
            const res = await putSettings(cookie, f.slug, over);
            expect(res.statusCode).toBe(400);
            expect(res.json().error).toMatch(HOSTNAMES_MSG);
          }
        }

        const state = (await getSettings(demoSpaceAdminHeaders, f.slug)).json();
        expect(state.settings).toMatchObject({ subdomain: null, domain: null });
        // The same body without hostnames is fine.
        expect((await putSettings(demoSpaceAdminHeaders, f.slug, { allowDownload: false })).statusCode).toBe(200);
      });

      it('outside demo mode the hostname refusal is gone (a custom domain saves) and publishing is unchanged', async () => {
        setDemoEnv({});
        const f = await freshSpace();
        expect((await setVisibility(demoSpaceAdminHeaders, f.slug, 'public')).statusCode).toBe(200);
        const domain = `docs-${randomBytes(4).toString('hex')}.example.com`;
        const res = await putSettings(demoSpaceAdminHeaders, f.slug, { domain });
        expect(res.statusCode).toBe(200);
        expect(res.json().settings.domain).toBe(domain);
        // A subdomain may still fail for the ordinary reason (no PUBLIC_SITES_DOMAIN), never for the demo one.
        expect((await putSettings(demoSpaceAdminHeaders, f.slug, { domain, subdomain: 'docs' })).body).not.toMatch(HOSTNAMES_MSG);
      });

      it('the public Ask stays off in the demo, even on a published space', async () => {
        const f = await freshSpace();
        expect((await setVisibility(demoSpaceAdminHeaders, f.slug, 'public')).statusCode).toBe(200);
        // allowAssistant is forced off in the demo (the runs are refused for everyone there), so the site never shows an Ask button that answers 403.
        const askOn = await putSettings(demoSpaceAdminHeaders, f.slug, { allowAssistant: true });
        expect(askOn.statusCode).toBe(200);
        expect(askOn.json().settings.allowAssistant).toBe(false);
        const ask = await app.inject({ method: 'POST', url: `/api/public/spaces/${f.slug}/assistant/runs`, payload: { question: 'What is this?' } });
        expect(ask.statusCode).toBe(403);
        expect(ask.json().error).toBe('The AI assistant is disabled in the public demo');
      });
    });
});
});
