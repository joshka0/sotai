import JSZip from 'jszip';
import { Document, Packer, Paragraph } from 'docx';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import neutral from '../../themes/sotai/theme.json';
import type { PageIndexEntry } from '../storage.js';

const state = vi.hoisted(() => {
  const value: { font?: { family: string; file: string } } = {};

  return value;
});

vi.mock('../theme/index.js', () => ({ activeTheme: () => ({ theme: { ...neutral, font: state.font } }), productName: () => 'Sotai' }));

import { renderDocx } from './docx.js';

const entry: PageIndexEntry = {
  id: 'page',
  space: 'space',
  relPath: 'page.md',
  dirPath: '',
  kind: 'doc',
  isIndex: false,
  title: 'Page',
  order: 0,
  status: 'published',
  updatedAt: '2026-10-26T00:00:00Z',
};

async function defaults(bytes: Buffer) {
  const zip = await JSZip.loadAsync(bytes);
  const xml = await zip.file('word/styles.xml')!.async('string');

  return xml.match(/<w:docDefaults>[\s\S]*?<\/w:docDefaults>/)?.[0];
}

beforeEach(() => {
  delete state.font;
});

describe('DOCX theme typography', () => {
  it('keeps the library body defaults when the theme has no font', async () => {
    const baseline = await defaults(Buffer.from(await Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph('Body')] }] }))));
    const actual = await defaults(await renderDocx({ markdown: 'Body', entry, baseUrl: 'https://example.com' }));
    expect(actual).toBe(baseline);
  });
  it('sets only an explicitly configured font without fixing the body text colour', async () => {
    state.font = { family: 'Example Sans', file: '/font.woff2' };
    const actual = await defaults(await renderDocx({ markdown: 'Body', entry, baseUrl: 'https://example.com' }));
    expect(actual).toContain('Example Sans');
    expect(actual).not.toContain('<w:color');
  });
});
