import { treeFile } from '../content/fixture.js';
/**
 * Public sites (13.10.2026): a space whose visibility is 'public' is readable
 * by anonymous visitors. Driven through app.inject against the real route
 * registrations (registerPublicSiteRoutes + registerFileRoutes), a real PG
 * schema, real files, and — for the collab door — a real http server with
 * real WS clients (same pattern as export/shareScopeAcl.test.ts).
 *
 * Fixture, in the public space (`pub`):
 *   index.md                  the space root (the site's home page)
 *   guide.md                  open; embeds img/shot.png; says "zebrafish"
 *   guide/part.md             open child of guide
 *   guide/hidden.md           RESTRICTED child of guide (page_access row)
 *   secret.md                 RESTRICTED; says "zebrafish"
 *   .agent/rules.md           admin-only assistant rules; says "zebrafish"
 *   _templates/weekly.md      a template; says "zebrafish"
 * and a private space and an instance-visible space with a page each.
 */
import * as http from "node:http";
import * as path from "node:path";
import { type FastifyInstance } from "fastify";
import { afterAll, beforeAll } from "vitest";
import type { User } from "../../shared/contracts.js";
import * as authStore from "../fixture.js";
import * as collab from "../collab.js";
import { setUpTestSchema, deleteTestSpace } from "../db/testSchema.js";
import * as pageAccess from "../fixture.js";
import * as storage from "../fixture.js";
import { buildApp } from './common0.js';

  export const savedEnv = { url: process.env.PUBLIC_URL, sites: process.env.PUBLIC_SITES_DOMAIN };

  export let teardownSchema: () => Promise<void>;

  export let app: FastifyInstance;

  export let server: http.Server;

  export let port: number;


  export let spaceAdmin: User;

  export let editor: User;

  export let instanceAdmin: User;

  export let pub: string;

  export let other: string;

 // a second public space
  export let priv: string;

  export let inst: string;

  export let pubDir: string;


  export let guide: storage.PageIndexEntry;

  export let part: storage.PageIndexEntry;

  export let hidden: storage.PageIndexEntry;

  export let secret: storage.PageIndexEntry;

  export let agentRules: storage.PageIndexEntry;

  export let template: storage.PageIndexEntry;

  export let privPage: storage.PageIndexEntry;

  export let instPage: storage.PageIndexEntry;


  export async function doc(space: string, parentPath: string, title: string, body: string): Promise<storage.PageIndexEntry> {
    const meta = await storage.createPage({ space, parentPath, title, kind: 'doc' });
    await storage.writeDocBody(meta.id, `# ${title}\n\n${body}\n`);

    return storage.requireEntry(meta.id);
  }


  export function get(url: string, headers: Record<string, string> = {}) {
    return app.inject({ method: 'GET', url, headers });
  }


export function fixture1():void {


  beforeAll(async () => {
    process.env.PUBLIC_URL = 'https://sotai.example.com';
    process.env.PUBLIC_SITES_DOMAIN = 'sites.example.com';
    teardownSchema = await setUpTestSchema();
    collab.initCollab();
    server = http.createServer();
    collab.attachToServer(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    port = typeof addr === 'object' && addr ? addr.port : 0;

    const stamp = Date.now();
    spaceAdmin = await authStore.createUser({ email: `pub-admin-${stamp}@example.com`, name: 'Space Admin', isAdmin: false });
    editor = await authStore.createUser({ email: `pub-editor-${stamp}@example.com`, name: 'Editor', isAdmin: false });
    instanceAdmin = await authStore.createUser({ email: `pub-root-${stamp}@example.com`, name: 'Root', isAdmin: true });

    pub = (await storage.createSpace(`Pub Docs ${stamp}`, spaceAdmin.id)).slug;
    other = (await storage.createSpace(`Pub Other ${stamp}`, spaceAdmin.id)).slug;
    priv = (await storage.createSpace(`Priv Docs ${stamp}`, spaceAdmin.id)).slug;
    inst = (await storage.createSpace(`Inst Docs ${stamp}`, spaceAdmin.id)).slug;

    for (const space of [pub, other, priv, inst]) {
      await authStore.setMembership(space, spaceAdmin.id, 'admin');
      await authStore.setMembership(space, editor.id, 'editor');
    }

    guide = await doc(pub, '', 'Guide', 'The zebrafish guide.\n\n![shot](img/shot.png)');
    part = await doc(pub, 'guide', 'Part', 'Part text.');
    hidden = await doc(pub, 'guide', 'Hidden', 'Hidden child text.');
    secret = await doc(pub, '', 'Secret', 'Secret zebrafish text.');
    agentRules = await doc(pub, '.agent', 'Rules', 'Agent zebrafish rules.');
    template = await doc(pub, '_templates', 'Weekly', 'Template zebrafish.');
    privPage = await doc(priv, '', 'Private Page', '![shot](img/shot.png)');
    instPage = await doc(inst, '', 'Instance Page', 'Instance text.');

    await treeFile(pub,'img/shot.png','SHOT');
    await treeFile(pub,'misc/unreferenced.txt','NOBODY-LINKS-HERE');
    await treeFile(priv,'img/shot.png','PRIVATE-SHOT');

    await pageAccess.setAccess(spaceAdmin, secret, 'restricted', []);
    await pageAccess.setAccess(spaceAdmin, hidden, 'restricted', []);

    await authStore.setSpaceVisibility(pub, 'public');
    await authStore.setSpaceVisibility(other, 'public');
    await authStore.setSpaceVisibility(inst, 'instance');

    app = await buildApp();
  });


  afterAll(async () => {
    await app?.close();
    await new Promise<void>((resolve) => server?.close(() => resolve()));

    for (const space of [pub, other, priv, inst]) await deleteTestSpace(space).catch(() => {});
    await teardownSchema();

    if (savedEnv.url === undefined) delete process.env.PUBLIC_URL;
    else process.env.PUBLIC_URL = savedEnv.url;

    if (savedEnv.sites === undefined) delete process.env.PUBLIC_SITES_DOMAIN;
    else process.env.PUBLIC_SITES_DOMAIN = savedEnv.sites;
  });
}
