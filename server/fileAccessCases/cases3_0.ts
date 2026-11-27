import { expect, it } from "vitest";
import { SANDBOX_CSP } from "../safeServe.js";
import { app, board, guide, outsiderCookie, ownerCookie, putFile, secret, shareToken, space } from './fixture2.js';
import { JPEG, PDF, PNG, SCRIPTED_HTML, SCRIPTED_SVG, WEBP, fetchFile, header } from './fixture3.js';












export function cases3_0():void {


    it('a repository SVG is still an image: inline, image/svg+xml, nosniff and the sandbox CSP — scripts in it cannot run when opened directly', async () => {
      await putFile('safe/logo.svg', SCRIPTED_SVG);
      const res = await fetchFile('safe/logo.svg');
      expect(res.statusCode).toBe(200);
      expect(res.body).toBe(SCRIPTED_SVG);
      expect(header(res, 'content-type')).toBe('image/svg+xml');
      expect(header(res, 'content-disposition')).toMatch(/^inline;/);
      expect(header(res, 'x-content-type-options')).toBe('nosniff');
      expect(header(res, 'content-security-policy')).toBe(SANDBOX_CSP);
    });


    it('an SVG saved under a raster name is still recognised by its bytes and sandboxed', async () => {
      await putFile('safe/disguised-svg.png', SCRIPTED_SVG);
      const res = await fetchFile('safe/disguised-svg.png');
      expect(header(res, 'content-type')).toBe('image/svg+xml');
      expect(header(res, 'content-security-policy')).toBe(SANDBOX_CSP);
    });


    it('a board page (its .excalidraw.svg) keeps rendering inline under the sandbox, for a session and for a share link', async () => {
      const res = await fetchFile(board.relPath);
      expect(res.statusCode).toBe(200);
      expect(header(res, 'content-type')).toBe('image/svg+xml');
      expect(header(res, 'content-disposition')).toMatch(/^inline;/);
      expect(header(res, 'content-security-policy')).toBe(SANDBOX_CSP);

      const shared = await app.inject({ method: 'GET', url: `/files/${space}/${board.relPath}?share=${await shareToken(guide.id)}` });
      expect(shared.statusCode).toBe(200);
      expect(header(shared, 'content-type')).toBe('image/svg+xml');
      expect(header(shared, 'content-security-policy')).toBe(SANDBOX_CSP);
      expect(header(shared, 'x-content-type-options')).toBe('nosniff');
    });


    it('an HTML file is a download, never a page of this origin — by its name and under a raster name', async () => {
      await putFile('safe/page.html', SCRIPTED_HTML);
      await putFile('safe/fake.png', SCRIPTED_HTML);
      await putFile('safe/notes.xhtml', SCRIPTED_HTML);

      for (const rel of ['safe/page.html', 'safe/fake.png', 'safe/notes.xhtml']) {
        const res = await fetchFile(rel);
        expect(res.statusCode, rel).toBe(200);
        expect(header(res, 'content-type'), rel).toBe('application/octet-stream');
        expect(header(res, 'content-disposition'), rel).toMatch(/^attachment;/);
        expect(header(res, 'x-content-type-options'), rel).toBe('nosniff');
        expect(header(res, 'content-security-policy'), rel).toBe(SANDBOX_CSP);
      }
    });


    it('real rasters and PDF stay inline images/documents with their true type and no CSP', async () => {
      await putFile('safe/shot.png', PNG);
      await putFile('safe/photo.jpg', JPEG);
      await putFile('safe/anim.webp', WEBP);
      await putFile('safe/manual.pdf', PDF);

      for (const [rel, type] of [
        ['safe/shot.png', 'image/png'],
        ['safe/photo.jpg', 'image/jpeg'],
        ['safe/anim.webp', 'image/webp'],
        ['safe/manual.pdf', 'application/pdf'],
      ]) {
        const res = await fetchFile(rel);
        expect(res.statusCode, rel).toBe(200);
        expect(header(res, 'content-type'), rel).toBe(type);
        expect(header(res, 'content-disposition'), rel).toMatch(/^inline;/);
        expect(header(res, 'x-content-type-options'), rel).toBe('nosniff');
        expect(res.headers['content-security-policy'], rel).toBeUndefined();
      }

      expect((await fetchFile('safe/shot.png')).rawPayload.equals(PNG)).toBe(true);
    });


    it('text, data and unknown files are downloads with a stable type (UTF-8 declared for text)', async () => {
      await putFile('safe/readme.md', '# Title\n');
      await putFile('safe/plain.txt', 'text\n');
      await putFile('safe/data.json', '{"a":1}');
      await putFile('safe/rows.csv', 'a,b\n1,2\n');
      await putFile('safe/scene.excalidraw', '{"type":"excalidraw"}');
      await putFile('safe/blob.bin', Buffer.from([0, 1, 2, 3]));

      for (const [rel, type] of [
        ['safe/readme.md', 'text/markdown; charset=utf-8'],
        ['safe/plain.txt', 'text/plain; charset=utf-8'],
        ['safe/data.json', 'application/json'],
        ['safe/rows.csv', 'text/csv; charset=utf-8'],
        ['safe/scene.excalidraw', 'application/octet-stream'],
        ['safe/blob.bin', 'application/octet-stream'],
      ]) {
        const res = await fetchFile(rel);
        expect(res.statusCode, rel).toBe(200);
        expect(header(res, 'content-type'), rel).toBe(type);
        expect(header(res, 'content-disposition'), rel).toMatch(/^attachment;/);
        expect(header(res, 'x-content-type-options'), rel).toBe('nosniff');
      }
    });


    it('audio and video keep streaming: the type is exact and a Range request is answered 206 with the headers', async () => {
      const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(64, 7)]);
      await putFile('safe/clip.mp4', mp4);
      const res = await fetchFile('safe/clip.mp4', { headers: { range: 'bytes=0-9' } });
      expect(res.statusCode).toBe(206);
      expect(header(res, 'content-type')).toBe('video/mp4');
      expect(header(res, 'content-range')).toBe(`bytes 0-9/${mp4.length}`);
      expect(header(res, 'x-content-type-options')).toBe('nosniff');
      expect(res.rawPayload.equals(mp4.subarray(0, 10))).toBe(true);
    });


    it('a file with a non-ASCII name is served with a well-formed Content-Disposition', async () => {
      const res = await fetchFile(`guide/${encodeURIComponent('\u0437\u043d\u0456\u043c\u043e\u043a')}.png`);
      expect(res.statusCode).toBe(200);
      expect(header(res, 'content-disposition')).toContain("filename*=UTF-8''%D0%B7%D0%BD%D1%96%D0%BC%D0%BE%D0%BA.png");
      expect(header(res, 'content-disposition')).not.toMatch(/[^\x20-\x7e]/);
    });


    it('revalidation (304) and HEAD carry the same policy as the full response', async () => {
      await putFile('safe/cached.svg', SCRIPTED_SVG);
      const first = await fetchFile('safe/cached.svg');
      const etag = header(first, 'etag');
      expect(etag).not.toBe('');

      const revalidated = await fetchFile('safe/cached.svg', { headers: { 'if-none-match': etag } });
      expect(revalidated.statusCode).toBe(304);
      expect(header(revalidated, 'x-content-type-options')).toBe('nosniff');
      expect(header(revalidated, 'content-security-policy')).toBe(SANDBOX_CSP);
      expect(header(revalidated, 'content-type')).toBe('image/svg+xml');

      const head = await fetchFile('safe/cached.svg', { method: 'HEAD' });
      expect(head.statusCode).toBe(200);
      expect(head.body).toBe('');
      expect(header(head, 'content-type')).toBe('image/svg+xml');
      expect(header(head, 'content-security-policy')).toBe(SANDBOX_CSP);
      expect(header(head, 'x-content-type-options')).toBe('nosniff');
    });


    it('refusals carry no file headers: 401, 403 and 404 answer plain JSON errors', async () => {
      await putFile('safe/hidden-by-name.png', PNG);

      const refusals = [
        { res: await app.inject({ method: 'GET', url: `/files/${space}/safe/shot.png` }), status: 401 }, // no session
        { res: await fetchFile('safe/shot.png', { cookie: outsiderCookie }), status: 404 }, // no role in the space
        { res: await fetchFile(secret.relPath), status: 404 }, // hidden page
        { res: await fetchFile('safe/does-not-exist.png'), status: 404 },
        { res: await fetchFile('.git/config', { cookie: ownerCookie }), status: 404 }, // never served
        { res: await fetchFile('safe/%2e%2e/%2e%2e/package.json', { cookie: ownerCookie }), status: 404 },
      ];

      for (const { res, status } of refusals) {
        expect(res.statusCode).toBe(status);
        expect(header(res, 'content-type')).toContain('application/json');
        expect(res.headers['content-disposition']).toBeUndefined();
        expect(res.headers['content-security-policy']).toBeUndefined();
        expect(res.headers['x-content-type-options']).toBeUndefined();
      }

      const badToken = await app.inject({ method: 'GET', url: `/files/${space}/safe/shot.png?share=deadbeef` });
      expect(badToken.statusCode).toBe(401);
      expect(badToken.headers['content-disposition']).toBeUndefined();
    });


    it('the headers describe the file that was authorized: a literal %41 name is not decoded for the type check either', async () => {
      await putFile('safe/%41.png', PNG); // a real PNG at the literal name
      await putFile('safe/A.png', SCRIPTED_HTML); // what a second decoding would land on
      const res = await fetchFile('safe/%2541.png');
      expect(res.statusCode).toBe(200);
      expect(header(res, 'content-type')).toBe('image/png');
      expect(res.rawPayload.equals(PNG)).toBe(true);
    });
}
