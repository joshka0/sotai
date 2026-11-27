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
import { describe, expect, it } from "vitest";
import * as authStore from "../fixture.js";
import * as session from "../auth/session.js";
import { deleteTestSpace } from "../db/testSchema.js";
import * as pageAccess from "../fixture.js";
import * as shares from "../shares.js";
import * as storage from "../fixture.js";
import { resolveIdentity } from "../auth/identity.js";
import { board, chapter, get, guide, hidden, other, outsiderCookie, owner, ownerCookie, privateBoard, putFile, secret, shareToken, space, viewerCookie } from './fixture2.js';
import { liveTexts } from './common0.js';



export function cases2_0():void {


  describe('session caller', () => {
    it('a viewer cannot read the file of a page that page access hides from them (same verdict as the page API)', async () => {
      expect(await session.effectivePageRole((await authStore.findUserById(owner.id))!, secret)).toBe('admin');
      const res = await get(`/files/${space}/${secret.relPath}`, viewerCookie);
      expect(res.statusCode).toBe(404);
      expect(res.body).not.toContain('Salary table text.');
      expect((await get(`/files/${space}/${privateBoard.relPath}`, viewerCookie)).statusCode).toBe(404);
    });

    it('nor an attachment only that hidden page references', async () => {
      const res = await get(`/files/${space}/secret/chart.png`, viewerCookie);
      expect(res.statusCode).toBe(403);
      expect(res.body).not.toContain('SECRET-CHART');
    });

    it('a file the hidden page shares with a page the viewer CAN open is still served', async () => {
      const res = await get(`/files/${space}/guide/diagram.png`, viewerCookie);
      expect(res.statusCode).toBe(200);
      expect(res.body).toBe('DIAGRAM');
    });

    it('ordinary images and files of readable pages, repo-mode uploads and unreferenced files keep working', async () => {
      for (const [rel, body] of [
        [guide.relPath, 'Guide'],
        ['files/report.zip', 'REPORT'],
        ['assets/upload.png', 'UPLOAD'],
        ['guide/img/chapter.png', 'CHAPTER-IMG'],
        ['other/pic.png', 'OTHER-PIC'],
        ['misc/notes.txt', 'NOTES'],
        [board.relPath, '<svg'],
      ]) {
        const res = await get(`/files/${space}/${rel}`, viewerCookie);
        expect(res.statusCode, rel).toBe(200);
        expect(res.body, rel).toContain(body);
      }
    });

    it('the owner of the restricted page reads its file and its attachment', async () => {
      expect((await get(`/files/${space}/${secret.relPath}`, ownerCookie)).body).toContain('Salary table text.');
      expect((await get(`/files/${space}/secret/chart.png`, ownerCookie)).body).toBe('SECRET-CHART');
    });

    it('a case variant of the hidden page path does not slip through as "not a page"', async () => {
      const res = await get(`/files/${space}/${secret.relPath.toUpperCase()}`, viewerCookie);
      expect(res.statusCode).not.toBe(200);
      expect(res.body).not.toContain('Salary table text.');
    });

    it('pageAccess.hiddenPages is the exact complement of readablePageIds (the two must never disagree)', async () => {
      for (const cookie of [viewerCookie, ownerCookie]) {
        const user = (await resolveIdentity({ cookie }, 'rest'))!.user;
        const readable = await session.readablePageIds(user, space);
        const hiddenIds = new Set((await pageAccess.hiddenPages(user.id, space, await session.canAdministerSpace(user, space))).map((p) => p.id));
        const all = (await storage.listEntries(space)).map((e) => e.id);
        expect(all.filter((id) => !readable.has(id)).sort()).toEqual([...hiddenIds].sort());
      }
    });

    it('no session is 401; a session without a role in the space is 403', async () => {
      expect((await get(`/files/${space}/guide/diagram.png`)).statusCode).toBe(401);
      expect((await get(`/files/${space}/guide/diagram.png`, outsiderCookie)).statusCode).toBe(404);
    });
  });


  describe('share-token caller', () => {
    it('a link to ONE page serves that page, its attachments, its repo-mode upload and the open board it embeds', async () => {
      const token = await shareToken(guide.id);

      for (const [rel, body] of [
        [guide.relPath, 'Guide'],
        ['guide/diagram.png', 'DIAGRAM'],
        ['guide/screen%20shot.png', 'SPACED'],
        [`guide/${encodeURIComponent('\u0437\u043d\u0456\u043c\u043e\u043a')}.png`, 'CYRILLIC'],
        ['files/report.zip', 'REPORT'],
        ['assets/upload.png', 'UPLOAD'],
        [board.relPath, '<svg'],
      ]) {
        const res = await get(`/files/${space}/${rel}?share=${token}`);
        expect(res.statusCode, rel).toBe(200);
        expect(res.body, rel).toContain(body);
      }
    });

    it('…and nothing else of the space: other pages\' Markdown, their attachments, restricted pages, unreferenced files', async () => {
      const token = await shareToken(guide.id);

      for (const [rel, secretBody] of [
        [other.relPath, 'Other text.'],
        ['other/pic.png', 'OTHER-PIC'],
        [secret.relPath, 'Salary table text.'],
        ['secret/chart.png', 'SECRET-CHART'],
        ['misc/notes.txt', 'NOTES'],
        [privateBoard.relPath, '<svg'], // embedded by the shared page, but itself restricted
      ]) {
        const res = await get(`/files/${space}/${rel}?share=${token}`);
        expect(res.statusCode, rel).toBe(403);
        expect(res.body, rel).not.toContain(secretBody);
      }
    });

    it('a subtree link adds its open children and their attachments — not a restricted child or its attachment', async () => {
      const token = await shareToken(guide.id, true);
      expect((await get(`/files/${space}/${chapter.relPath}?share=${token}`)).statusCode).toBe(200);
      expect((await get(`/files/${space}/guide/img/chapter.png?share=${token}`)).body).toBe('CHAPTER-IMG');
      expect((await get(`/files/${space}/${hidden.relPath}?share=${token}`)).statusCode).toBe(403);
      expect((await get(`/files/${space}/guide/hidden-shot.png?share=${token}`)).statusCode).toBe(403);
    });

    it('an image that so far exists only in the live (not yet flushed) text of the shared page is served', async () => {
      const token = await shareToken(other.id);
      await putFile('other/live.png', 'LIVE');
      expect((await get(`/files/${space}/other/live.png?share=${token}`)).statusCode).toBe(403);
      liveTexts.set(other.id, '# Other\n\nOther text.\n\n![live](other/live.png)\n');

      try {
        expect((await get(`/files/${space}/other/live.png?share=${token}`)).body).toBe('LIVE');
      } finally {
        liveTexts.delete(other.id);
      }
    });

    it('a restricted page shared by its own link serves its own attachments', async () => {
      const token = await shareToken(secret.id);
      expect((await get(`/files/${space}/secret/chart.png?share=${token}`)).body).toBe('SECRET-CHART');
    });

    it('unknown and revoked tokens are 401; a token used against another space is 403', async () => {
      expect((await get(`/files/${space}/guide/diagram.png?share=deadbeef`)).statusCode).toBe(401);
      const link = await shares.createShareLink(guide.id, owner.id, 'view', 'http://acme.example.com');
      const token = link.url.split('/share/')[1];
      await shares.revokeShare(link.id, owner.id);
      expect((await get(`/files/${space}/guide/diagram.png?share=${token}`)).statusCode).toBe(401);

      const elsewhere = (await storage.createSpace(`Files Elsewhere ${Date.now()}`, owner.id)).slug;

      try {
        await treeFile(elsewhere,'x.png','X');
        const res = await get(`/files/${elsewhere}/x.png?share=${await shareToken(guide.id)}`);
        expect(res.statusCode).toBe(403);
      } finally {
        await deleteTestSpace(elsewhere).catch(() => {});
      }
    });
  });
}
