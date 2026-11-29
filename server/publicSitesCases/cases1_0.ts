import { expect, it } from "vitest";
import type { PublicPagePayload, PublicSiteInfo, SearchHit, TreeNode } from "../../shared/contracts.js";
import * as authStore from "../fixture.js";
import * as session from "../auth/session.js";
import { __resetRateLimitsForTests } from "../rateLimit.js";
import { updatePublicSettings } from "../publicSiteRoutes.js";
import * as storage from "../fixture.js";
import { agentRules, get, guide, hidden, inst, instPage, other, part, port, priv, privPage, pub, secret, spaceAdmin, template } from './fixture1.js';
import { flatten, wsAdmits } from './common0.js';






export function cases1_0():void {


  it('only a public space answers anonymously; a public space is also an implicit viewer space for signed-in users', async () => {
    expect((await get(`/api/public/spaces/${priv}`)).statusCode).toBe(404);
    expect((await get(`/api/public/spaces/${inst}`)).statusCode).toBe(404);
    expect((await get('/api/public/spaces/no-such-space')).statusCode).toBe(404);

    for (const tail of ['/tree', `/pages/${privPage.id}`, `/pages/${instPage.id}`, '/search?q=text', '/resolve?path=index.md']) {
      expect((await get(`/api/public/spaces/${priv}${tail}`)).statusCode, `private ${tail}`).toBe(404);
      expect((await get(`/api/public/spaces/${inst}${tail}`)).statusCode, `instance ${tail}`).toBe(404);
    }

    const res = await get(`/api/public/spaces/${pub}`);
    expect(res.statusCode).toBe(200);
    const info = res.json<PublicSiteInfo>();
    expect(info).toMatchObject({ space: pub, mode: 'path', allowDownload: false, allowAssistant: false, instanceUrl: 'https://sotai.example.com' });
    expect(info.homePageId).toBe((await storage.resolve(pub, '')).id);
    expect(res.headers['x-robots-tag']).toBeUndefined(); // a public site is meant to be indexed

    // public ⊇ instance: a user with no membership reads it as a viewer
    const stranger = await authStore.createUser({ email: `pub-stranger-${Date.now()}@example.com`, name: 'Stranger', isAdmin: false });
    expect(await session.effectiveRole(stranger, pub)).toBe('viewer');
    expect(await session.effectiveRole(stranger, priv)).toBeUndefined();
  });


  it('tree, page, resolve and search leave out restricted pages, .agent/** and _templates/', async () => {
    const tree = (await get(`/api/public/spaces/${pub}/tree`)).json<{ tree: TreeNode[] }>().tree;
    const ids = new Set(flatten(tree).map((n) => n.id));
    const paths = flatten(tree).map((n) => n.path);

    for (const open of [guide.id, part.id]) expect(ids.has(open), open).toBe(true);

    for (const closed of [secret.id, hidden.id, agentRules.id, template.id]) expect(ids.has(closed), closed).toBe(false);
    expect(paths.some((p) => p.startsWith('.agent') || p.startsWith('_templates'))).toBe(false);

    const ok = await get(`/api/public/spaces/${pub}/pages/${guide.id}`);
    expect(ok.statusCode).toBe(200);
    const payload = ok.json<PublicPagePayload>();
    expect(payload.page.markdown).toContain('zebrafish guide');
    expect(payload.spaceName).toContain('Pub Docs');

    for (const closed of [secret, hidden, agentRules, template, privPage, instPage]) {
      expect((await get(`/api/public/spaces/${pub}/pages/${closed.id}`)).statusCode, closed.relPath).toBe(404);
    }

    expect((await get(`/api/public/spaces/${pub}/pages/dir:guide`)).statusCode).toBe(404);

    expect((await get(`/api/public/spaces/${pub}/resolve?path=guide.md`)).json<{ id: string }>().id).toBe(guide.id);

    for (const closed of ['secret.md', '.agent/rules.md', '_templates/weekly.md']) {
      expect((await get(`/api/public/spaces/${pub}/resolve?path=${encodeURIComponent(closed)}`)).statusCode, closed).toBe(404);
    }

    const hits = (await get(`/api/public/spaces/${pub}/search?q=zebrafish`)).json<{ hits: SearchHit[] }>().hits;
    expect(hits.map((h) => h.id)).toEqual([guide.id]);
    expect((await get(`/api/public/spaces/${pub}/search?q=%20%20`)).json<{ hits: SearchHit[] }>().hits).toEqual([]);
    expect((await get(`/api/public/spaces/${pub}/search?q=${'x'.repeat(500)}`)).statusCode).toBe(200);
    expect((await get(`/api/public/spaces/${other}/search?q=zebrafish`)).json<{ hits: SearchHit[] }>().hits).toEqual([]); // this space only
  });


  it('GET /files/<space>/... without a session: a public space\'s public pages and what they reference; 401 for a private space', async () => {
    const shot = await get(`/files/${pub}/img/shot.png`);
    expect(shot.statusCode).toBe(200);
    expect(shot.body).toBe('SHOT');
    expect((await get(`/files/${pub}/${guide.relPath}`)).statusCode).toBe(200); // a public page's own file

    for (const closed of ['misc/unreferenced.txt', secret.relPath, hidden.relPath, template.relPath]) {
      expect((await get(`/files/${pub}/${closed}`)).statusCode, closed).toBe(403);
    }

    expect((await get(`/files/${pub}/.agent/rules.md`)).statusCode).toBe(404); // dot segments are never served
    expect((await get(`/files/${priv}/img/shot.png`)).statusCode).toBe(401);
    expect((await get(`/files/${inst}/${instPage.relPath}`)).statusCode).toBe(401);
  });


  it('export is 404 until the space allows downloads; then a public page exports and a restricted child never does', async () => {
    const url = `/api/public/spaces/${pub}/pages/${guide.id}/export.md`;
    expect((await get(url)).statusCode).toBe(404);

    await updatePublicSettings(spaceAdmin, pub, { subdomain: null, domain: null, allowDownload: true, allowAssistant: false }, 'https://sotai.example.com');
    const single = await get(url);
    expect(single.statusCode).toBe(200);
    expect(single.headers['content-type']).toContain('text/markdown');
    expect(single.body).toContain('zebrafish guide');

    const withChildren = await get(`${url}?children=1`);
    expect(withChildren.body).toContain('Part text.');
    expect(withChildren.body).not.toContain('Hidden child text.');

    // docx costs CPU: limited per IP (PUBLIC_EXPORT_PER_MINUTE), 429 with Retry-After when over
    const savedLimit = process.env.PUBLIC_EXPORT_PER_MINUTE;
    process.env.PUBLIC_EXPORT_PER_MINUTE = '2';
    __resetRateLimitsForTests();

    try {
      const docx = `/api/public/spaces/${pub}/pages/${guide.id}/export.docx`;
      expect((await get(docx)).statusCode).toBe(200);
      expect((await get(docx)).statusCode).toBe(200);
      const limited = await get(docx);
      expect(limited.statusCode).toBe(429);
      expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    } finally {
      if (savedLimit === undefined) delete process.env.PUBLIC_EXPORT_PER_MINUTE;
      else process.env.PUBLIC_EXPORT_PER_MINUTE = savedLimit;
      __resetRateLimitsForTests();
    }

    expect((await get(`/api/public/spaces/${pub}/pages/${secret.id}/export.md`)).statusCode).toBe(404);
    expect((await get(`/api/public/spaces/${pub}/pages/${agentRules.id}/export.md`)).statusCode).toBe(404);
    expect((await get(`/api/public/spaces/${priv}/pages/${privPage.id}/export.md`)).statusCode).toBe(404);
    expect((await get(`/api/public/spaces/${other}/pages/${guide.id}/export.md`)).statusCode).toBe(404); // other space's slug, this page
  });


  it('the collab socket admits an anonymous visitor to a public page and refuses restricted pages and private spaces', async () => {
    expect(await wsAdmits(port, guide.id)).toBe(true);

    for (const closed of [secret.id, hidden.id, agentRules.id, template.id, privPage.id, instPage.id]) {
      expect(await wsAdmits(port, closed), closed).toBe(false);
    }
  });
}
