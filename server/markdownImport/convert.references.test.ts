/**
 * Image references and attachment URLs in imported Markdown.
 * R10: a reference-style image follows the inline image rules: a missing
 * local image fails the page, and an image data URL is uploaded.
 * R11: every rewritten attachment target is a valid Markdown destination,
 * whatever characters its URL holds.
 */
import { describe, expect, it } from 'vitest';
import type { UploadAssetResponse } from '../../shared/contracts.js';
import { parseMarkdownAst } from '../markdownAst.js';
import { planPage } from './convert.js';
import type { ManifestEntry } from './manifest.js';
import { SourceIndex } from './resolve.js';
import { PageFailure } from './text.js';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

const page = (path: string, text: string): ManifestEntry => ({ path, bytes: Buffer.from(text), role: 'page' });

const file = (path: string, bytes: Buffer): ManifestEntry => ({ path, bytes, role: 'attachment' });

const plan = (entries: ManifestEntry[]) => Promise.resolve().then(() => planPage(entries[0], new SourceIndex(entries), new AbortController().signal));

describe('reference-style images in an import (R10)', () => {
  it('fail the page when the image is missing, and upload an image data URL', async () => {
    const missing = plan([page('note.md', '# Note\n\n![diagram][img]\n\n[img]: missing.png\n')]);
    await expect(missing).rejects.toBeInstanceOf(PageFailure);
    await expect(missing).rejects.toMatchObject({ reasonCode: 'attachment_missing' });

    const inline = await plan([page('note.md', `# Note\n\n![dot][img]\n\n[img]: data:image/png;base64,${PNG.toString('base64')}\n`)]);
    expect([...inline.needs.values()].map((need) => need.bytes.equals(PNG))).toEqual([true]);
  });
});

describe('reference-style images across a large page (F06)', () => {
  it('fail the page when a far multiline definition names a missing image, and upload a far data image', async () => {
    const filler = Array.from({ length: 400 }, (_, i) => `Paragraph ${i} ${'x'.repeat(100)}.`).join('\n\n');
    const missing = plan([page('note.md', `# Note\n\n![diagram][img]\n\n${filler}\n\n[img]:\n  missing.png\n`)]);
    await expect(missing).rejects.toMatchObject({ reasonCode: 'attachment_missing' });

    const inline = await plan([page('note.md', `# Note\n\n![dot][img]\n\n${filler}\n\n[img]:\n  data:image/png;base64,${PNG.toString('base64')}\n`)]);
    expect([...inline.needs.values()].map((need) => need.bytes.equals(PNG))).toEqual([true]);
  });
});

describe('attachment destinations in an import (R11)', () => {
  it('stay one destination when the URL holds Markdown delimiters', async () => {
    const entries = [
      page('note.md', '# Note\n\n![a](d.png) [b][ref] <img src="d.png"> [[d.png]] ![[d.png]]\n\n[ref]: d.png\n'),
      file('d.png', PNG),
    ];

    const url = "/a/0123/diagram)%20'x'.png";
    const asset = (): UploadAssetResponse => ({ sha256: '0'.repeat(64), size: PNG.length, filename: 'diagram).png', contentType: 'image/png', insertion: 'image', url });
    const body = (await plan(entries)).render(asset);

    const urls: string[] = [];

    const walk = (node: { type: string; url?: string; children?: unknown[] }) => {
      if ((node.type === 'image' || node.type === 'link' || node.type === 'definition') && node.url) urls.push(node.url);

      for (const child of (node.children ?? []) as typeof node[]) walk(child);
    };

    walk(parseMarkdownAst(body) as never);
    expect(urls).toEqual([url, url, url, url]);
    const src = /<img src="([^"]*)">/.exec(body)?.[1];
    expect(src && decodeURIComponent(src)).toBe(decodeURIComponent(url));
  });
});
