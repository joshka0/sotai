/**
 * safeServe.ts — the policy deciding what a user-supplied file is served as.
 * Pure policy functions and a Fastify byte-response test; no database or files.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, describe, expect, it } from 'vitest';
import { SANDBOX_CSP, classifyForServing, headersFor, serveHeaders, svgRootStatus } from './safeServe.js';

import { sendBytes } from './content/sendBytes.js';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>';

const buf = (s: string) => Buffer.from(s, 'utf8');

describe('svgRootStatus', () => {
  it('finds the root past a BOM, XML declaration, comments and a DOCTYPE with an internal subset', () => {
    const prolog =
      '﻿<?xml version="1.0" encoding="UTF-8"?>\n<!-- a > b ]]> still a comment -->\n' +
      '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" [ <!ENTITY e "x>y"> ]>\n';

    expect(svgRootStatus(buf(prolog + SVG))).toBe('svg');
    expect(svgRootStatus(buf(`  \n${SVG}`))).toBe('svg');
    expect(svgRootStatus(buf('<svg:svg xmlns:svg="http://www.w3.org/2000/svg"/>'))).toBe('svg');
    expect(svgRootStatus(buf('<svg/>'))).toBe('svg');
  });

  it('reads past a very large leading comment, like the scene payload at the top of a board file', () => {
    expect(svgRootStatus(buf(`<!-- sotai-scene: ${'A'.repeat(600_000)} -->${SVG}`))).toBe('svg');
  });

  it('refuses everything that is not an <svg> document element', () => {
    expect(svgRootStatus(buf('<!doctype html><html><body>' + SVG + '</body></html>'))).toBe('not-svg');
    expect(svgRootStatus(buf('<html xmlns="http://www.w3.org/1999/xhtml">' + SVG + '</html>'))).toBe('not-svg');
    expect(svgRootStatus(buf('<svgfoo/>'))).toBe('not-svg');
    expect(svgRootStatus(buf('some text before ' + SVG))).toBe('not-svg');
    expect(svgRootStatus(buf('<!-- never closed ' + SVG))).toBe('not-svg');
    expect(svgRootStatus(buf(''))).toBe('not-svg');
  });

  it('says "unknown" rather than guessing when only the start of a larger file was given', () => {
    expect(svgRootStatus(buf('<!-- cut off'), true)).toBe('unknown');
    expect(svgRootStatus(buf('<?xml version="1.0"?>\n<sv'), true)).toBe('unknown');
    expect(svgRootStatus(buf('<html><body>' + 'x'.repeat(200)), true)).toBe('not-svg');
  });
});

describe('classifyForServing', () => {
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

  it('recognises rasters and PDF by their bytes, whatever the name says', () => {
    expect(classifyForServing('a.svg', png)).toEqual({ contentType: 'image/png', inline: true, sandbox: false });
    expect(classifyForServing('a.png', Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, 0]))).toMatchObject({ contentType: 'image/jpeg', inline: true });
    expect(classifyForServing('a', buf('GIF89a....'))).toMatchObject({ contentType: 'image/gif' });
    expect(classifyForServing('a', Buffer.concat([buf('RIFF'), Buffer.alloc(4), buf('WEBPVP8 ')]))).toMatchObject({ contentType: 'image/webp' });
    expect(classifyForServing('a', Buffer.concat([Buffer.alloc(4), buf('ftypavif'), Buffer.alloc(4)]))).toMatchObject({ contentType: 'image/avif' });
    expect(classifyForServing('a', Buffer.concat([Buffer.alloc(4), buf('ftypheic'), Buffer.alloc(4)]))).toMatchObject({ contentType: 'image/heic' });
    expect(classifyForServing('a', Buffer.from([0x49, 0x49, 0x2a, 0x00, 8, 0, 0, 0]))).toMatchObject({ contentType: 'image/tiff' });
    expect(classifyForServing('a', Buffer.from([0, 0, 1, 0, 1, 0, 16, 16]))).toMatchObject({ contentType: 'image/x-icon' });
    const bmp = Buffer.alloc(30);
    bmp.write('BM', 0, 'latin1');
    bmp.writeUInt32LE(40, 14);
    expect(classifyForServing('a', bmp)).toMatchObject({ contentType: 'image/bmp' });
    expect(classifyForServing('a.txt', buf('%PDF-1.7\n'))).toEqual({ contentType: 'application/pdf', inline: true, sandbox: false });
  });

  it('does not take text that merely starts like a binary format for that format', () => {
    expect(classifyForServing('note.txt', buf('BM is a ticker symbol, not a bitmap'))).toMatchObject({ contentType: 'text/plain', inline: false });
    expect(classifyForServing('note.txt', buf('a long sentence that only mentions %PDF- somewhere in the middle'))).toMatchObject({ contentType: 'text/plain' });
    expect(classifyForServing('x.png', buf('<html>not a png</html>'))).toEqual({ contentType: 'application/octet-stream', inline: false, sandbox: true });
  });

  it('serves SVG inline under the sandbox policy, by content first and by name only when the start is inconclusive', () => {
    expect(classifyForServing('x.svg', buf(SVG))).toEqual({ contentType: 'image/svg+xml', inline: true, sandbox: true });
    expect(classifyForServing('x.png', buf(SVG))).toMatchObject({ contentType: 'image/svg+xml', sandbox: true });
    expect(classifyForServing('board.excalidraw.svg', buf('<!-- cut off'), true)).toMatchObject({ contentType: 'image/svg+xml', sandbox: true });
    expect(classifyForServing('x.bin', buf('<!-- cut off'), true)).toMatchObject({ contentType: 'application/octet-stream', inline: false });
    expect(classifyForServing('x.svg', buf('<html><script>1</script></html>'))).toEqual({ contentType: 'application/octet-stream', inline: false, sandbox: true });
  });

  it('turns every other file into a download: known document types by extension, the rest opaque', () => {
    expect(classifyForServing('r.DOCX', buf('PK'))).toMatchObject({ contentType: expect.stringContaining('wordprocessingml'), inline: false });
    expect(classifyForServing('d.zip', buf('PK'))).toMatchObject({ contentType: 'application/zip', inline: false });

    for (const name of ['p.html', 'p.htm', 'p.xhtml', 'p.xml', 'p.xsl', 'p.js', 'p.mjs', 'p.css', 'p.php', 'p.exe', 'noext', '.hidden', 'p.html.txt.html']) {
      expect(classifyForServing(name, buf('<html></html>')), name).toEqual({ contentType: 'application/octet-stream', inline: false, sandbox: true });
    }
  });
});

describe('headers', () => {
  it('SVG: inline, exact type, nosniff and the sandbox CSP', () => {
    expect(serveHeaders('d.svg', buf(SVG))).toEqual({
      'Content-Type': 'image/svg+xml',
      'Content-Disposition': `inline; filename="d.svg"; filename*=UTF-8''d.svg`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': SANDBOX_CSP,
    });
  });

  it('PNG: inline with nosniff and no CSP (a verified raster has nothing to sandbox)', () => {
    const headers = serveHeaders('p.png', Buffer.from('89504e470d0a1a0a00', 'hex'));
    expect(headers['Content-Type']).toBe('image/png');
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Content-Security-Policy']).toBeUndefined();
  });

  it('unknown: opaque download with the CSP as a second layer', () => {
    const headers = serveHeaders('thing.bin', buf('x'));
    expect(headers['Content-Type']).toBe('application/octet-stream');
    expect(headers['Content-Disposition']).toMatch(/^attachment;/);
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Content-Security-Policy']).toBe(SANDBOX_CSP);
  });

  it('text: the charset is declared on the wire only, the policy keeps the bare type', () => {
    expect(classifyForServing('n.md', buf('# t')).contentType).toBe('text/markdown');
    expect(serveHeaders('n.md', buf('# t'))['Content-Type']).toBe('text/markdown; charset=utf-8');
    expect(serveHeaders('n.txt', buf('t'))['Content-Type']).toBe('text/plain; charset=utf-8');
    expect(serveHeaders('n.csv', buf('a,b'))['Content-Type']).toBe('text/csv; charset=utf-8');
    expect(serveHeaders('n.json', buf('{}'))['Content-Type']).toBe('application/json');
    expect(serveHeaders('n.bin', buf('x'))['Content-Type']).toBe('application/octet-stream');
  });

  it('keeps line breaks and quotes in a file name out of the header', () => {
    const value = headersFor({ contentType: 'text/plain', inline: false, sandbox: true }, 'a"b\r\nSet-Cookie: x=1.txt')['Content-Disposition'];
    expect(value).not.toMatch(/[\r\n]/);
    expect(value).toContain('filename="ab__Set-Cookie: x=1.txt"');
  });
});

describe('serveHeaders with large payloads', () => {
  it('applies the SVG policy to a board with an oversized scene comment', () => {
    const board = buf(`<!-- sotai-scene: ${'A'.repeat(2_000_000)} -->${SVG}`);
    expect(serveHeaders('board.excalidraw.svg', board)['Content-Security-Policy']).toBe(SANDBOX_CSP);
    const html = serveHeaders('page.html', buf(`<!doctype html><html>${'x'.repeat(2_000_000)}</html>`));
    expect(html['Content-Type']).toBe('application/octet-stream');
    expect(html['Content-Disposition']).toMatch(/^attachment;/);
    expect(serveHeaders('fake.svg', buf(`<html>${'x'.repeat(2_000_000)}</html>`))['Content-Type']).toBe('application/octet-stream');
  });
});

describe('serveHeaders with sendBytes', () => {
  let app: FastifyInstance | undefined;
  afterAll(async () => { await app?.close(); });

  it('headers reach the client: type, disposition, nosniff and CSP; a missing file stays a plain 404', async () => {
    const files = new Map([
      ['chart.svg', buf('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>')],
      ['page.html', buf('<html><script>1</script></html>')],
      ['pixel.png', Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')],
    ]);

    app = Fastify();
    app.get<{ Params: { name: string } }>('/f/:name', async (request, reply) => {
      const data = files.get(request.params.name);

      if (!data) return reply.status(404).send();
      reply.headers(serveHeaders(request.params.name, data));

      return sendBytes(request, reply, data);
    });
    await app.ready();

    const svg = await app.inject({ method: 'GET', url: '/f/chart.svg' });
    expect(svg.headers['content-type']).toBe('image/svg+xml');
    expect(svg.headers['content-security-policy']).toBe(SANDBOX_CSP);
    expect(svg.headers['x-content-type-options']).toBe('nosniff');
    expect(String(svg.headers['content-disposition'])).toMatch(/^inline;/);

    const html = await app.inject({ method: 'GET', url: '/f/page.html' });
    expect(html.headers['content-type']).toBe('application/octet-stream');
    expect(String(html.headers['content-disposition'])).toMatch(/^attachment;/);
    expect(html.headers['x-content-type-options']).toBe('nosniff');

    const png = await app.inject({ method: 'GET', url: '/f/pixel.png' });
    expect(png.headers['content-type']).toBe('image/png');
    expect(png.headers['content-security-policy']).toBeUndefined();

    expect((await app.inject({ method: 'GET', url: '/f/missing.png' })).statusCode).toBe(404);

    // A revalidation answered 304 carries the policy as well.
    const etag = String(png.headers.etag ?? '');
    expect(etag).not.toBe('');
    const revalidated = await app.inject({ method: 'GET', url: '/f/pixel.png', headers: { 'if-none-match': etag } });
    expect(revalidated.statusCode).toBe(304);
    expect(revalidated.headers['x-content-type-options']).toBe('nosniff');
  });
});
