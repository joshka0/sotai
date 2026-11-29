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
import { get, guide, ownerCookie, putFile, secret, shareToken, space, viewerCookie } from './fixture2.js';


export function cases2_1():void {


  describe('never served: Git internals, dotfiles, .folio metadata, traversal, symlinks', () => {
    it('.git/** and the space .folio file are 404 even for the space admin and for a share of a page that "links" them', async () => {
      await putFile('.git/config','[core]\n');
      await putFile('.git/HEAD','ref: refs/heads/main\n');
      await putFile(`${space}.folio`,'{}');
      const token = await shareToken(guide.id);

      for (const rel of ['.git/config', '.git/HEAD', `${space}.folio`, '.agent/rules.md', '%2Egit/config']) {
        expect((await get(`/files/${space}/${rel}`, ownerCookie)).statusCode, rel).toBe(404);
        expect((await get(`/files/${space}/${rel}?share=${token}`)).statusCode, rel).not.toBe(200);
      }
    });

    it('encoded traversal never leaves the space', async () => {
      for (const rel of ['..%2F..%2Fpackage.json', '%2E%2E/%2E%2E/package.json', 'guide/..%2F..%2F..%2Fpackage.json']) {
        const res = await get(`/files/${space}/${rel}`, ownerCookie);
        expect(res.statusCode, rel).not.toBe(200);
        expect(res.body, rel).not.toContain('"name": "sotai"');
      }
    });



    it('the file sent is the file authorized: a literal percent sequence in a name is not decoded a second time', async () => {
      await putFile('misc/%41.txt', 'LITERAL');
      await putFile('misc/A.txt', 'WRONG FILE');
      const res = await get(`/files/${space}/misc/%2541.txt`, viewerCookie);
      expect(res.statusCode).toBe(200);
      expect(res.body).toBe('LITERAL');
    });
  });
}
