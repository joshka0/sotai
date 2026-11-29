import { treeFile } from '../content/fixture.js';
/**
 * Security review F-01: GET /files/<space>/<path> served any file of the
 * space to anyone with a viewer role there, and to anyone holding a share
 * link to ANY one page of it. Driven through app.inject against the exact
 * plugin server/index.ts registers (registerFileRoutes), real PG schema,
 * real files in the space's working tree.
 *
 * Fixture, space-relative:
 *   guide.md                 open; embeds guide/diagram.png, links files/report.zip,
 *                            embeds the repo-mode upload /files/<space>/assets/upload.png,
 *                            and the two boards below
 *   guide/chapter.md         open child of guide; embeds img/chapter.png
 *   guide/hidden.md          RESTRICTED child of guide; embeds hidden-shot.png
 *   secret.md                RESTRICTED (owner only); embeds secret/chart.png
 *                            AND guide/diagram.png (also shown on guide.md)
 *   other.md                 open; embeds other/pic.png
 *   whiteboard.excalidraw.svg        open board page
 *   private-board.excalidraw.svg     RESTRICTED board page
 *   misc/notes.txt           referenced by nothing
 *
 * Security review F-04 (second half): the response headers of a served file
 * come from the byte-derived policy of safeServe.ts — see the last describe.
 */
import * as path from "node:path";
import { type FastifyInstance } from "fastify";
import { afterAll, beforeAll } from "vitest";
import type { User } from "../../shared/contracts.js";
import * as authStore from "../fixture.js";
import { setUpTestSchema, deleteTestSpace } from "../db/testSchema.js";
import * as pageAccess from "../fixture.js";
import * as shares from "../shares.js";
import * as storage from "../fixture.js";
import { sessionCookieFor } from "../auth/testSessions.js";
import { buildApp } from './common0.js';

  export let teardownSchema: () => Promise<void>;

  export let app: FastifyInstance;

  export let space: string;


  export let owner: User;

  export let viewerCookie: string;

  export let ownerCookie: string;

  export let outsiderCookie: string;


  export let guide: storage.PageIndexEntry;

  export let chapter: storage.PageIndexEntry;

  export let hidden: storage.PageIndexEntry;

  export let secret: storage.PageIndexEntry;

  export let other: storage.PageIndexEntry;

  export let board: storage.PageIndexEntry;

  export let privateBoard: storage.PageIndexEntry;


  export async function doc(parentPath: string, title: string, body: string): Promise<storage.PageIndexEntry> {
    const meta = await storage.createPage({ space, parentPath, title, kind: 'doc' });
    await storage.writeDocBody(meta.id, `# ${title}\n\n${body}\n`);

    return storage.requireEntry(meta.id);
  }


  export async function putFile(relPath: string, content: string | Buffer): Promise<void> {
    await treeFile(space,relPath,content);
  }


  export function get(url: string, cookie?: string) {
    return app.inject({ method: 'GET', url, headers: cookie ? { cookie } : {} });
  }


  export async function shareToken(rootId: string, includeChildren = false): Promise<string> {
    const link = await shares.createShareLink(rootId, owner.id, 'view', 'http://acme.example.com', includeChildren);

    return link.url.split('/share/')[1];
  }


export function fixture2():void {


  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const stamp = Date.now();
    owner = await authStore.createUser({ email: `files-owner-${stamp}@example.com`, name: 'Owner', isAdmin: false });
    const viewer = await authStore.createUser({ email: `files-viewer-${stamp}@example.com`, name: 'Viewer', isAdmin: false });
    const outsider = await authStore.createUser({ email: `files-outsider-${stamp}@example.com`, name: 'Outsider', isAdmin: false });
    space = (await storage.createSpace(`Files ACL ${stamp}`, owner.id)).slug;
    await authStore.setMembership(space, owner.id, 'admin');
    await authStore.setMembership(space, viewer.id, 'viewer');
    ownerCookie = await sessionCookieFor(owner.id);
    viewerCookie = await sessionCookieFor(viewer.id);
    outsiderCookie = await sessionCookieFor(outsider.id);

    board = await storage.requireEntry((await storage.createPage({ space, parentPath: '', title: 'Whiteboard', kind: 'board' })).id);
    privateBoard = await storage.requireEntry((await storage.createPage({ space, parentPath: '', title: 'Private Board', kind: 'board' })).id);
    guide = await doc(
      '',
      'Guide',
      [
        '![diagram](guide/diagram.png)',
        '![spaced](<guide/screen shot.png>) ![encoded](guide/%D0%B7%D0%BD%D1%96%D0%BC%D0%BE%D0%BA.png)',
        '[report](files/report.zip)',
        `![upload](/files/${space}/assets/upload.png)`,
        `![board](${board.relPath})`,
        `![private board](${privateBoard.relPath})`,
      ].join('\n\n'),
    );
    chapter = await doc('guide', 'Chapter', '![chapter](img/chapter.png)');
    hidden = await doc('guide', 'Hidden', '![hidden](hidden-shot.png)');
    secret = await doc('', 'Secret', 'Salary table text.\n\n![chart](secret/chart.png)\n\n![logo](guide/diagram.png)');
    other = await doc('', 'Other', 'Other text.\n\n![pic](other/pic.png)');
    await doc('.agent', 'Rules', 'Assistant rules.'); // admin-only: hidden from the viewer, not from the owner

    await putFile('guide/diagram.png', 'DIAGRAM');
    await putFile('guide/screen shot.png', 'SPACED');
    await putFile('guide/\u0437\u043d\u0456\u043c\u043e\u043a.png', 'CYRILLIC');
    await putFile('files/report.zip', 'REPORT');
    await putFile('assets/upload.png', 'UPLOAD');
    await putFile('guide/img/chapter.png', 'CHAPTER-IMG');
    await putFile('guide/hidden-shot.png', 'HIDDEN-SHOT');
    await putFile('secret/chart.png', 'SECRET-CHART');
    await putFile('other/pic.png', 'OTHER-PIC');
    await putFile('misc/notes.txt', 'NOTES');

    await pageAccess.setAccess(owner, secret, 'restricted', []);
    await pageAccess.setAccess(owner, hidden, 'restricted', []);
    await pageAccess.setAccess(owner, privateBoard, 'restricted', []);

    app = await buildApp();
  });


  afterAll(async () => {
    await app?.close();
    await deleteTestSpace(space).catch(() => {});
    await teardownSchema();
  });
}
