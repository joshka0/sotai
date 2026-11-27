/**
 * F07: an attachment path that the index resolved is a raw logical path. Both
 * renderers must encode it when they build its /files URL, so `#` and `%`
 * in a file name stay part of the requested path.
 */
import { describe, expect, it } from 'vitest';
import type { Root } from 'hast';
import { resolveAssetSrc } from '../editor/paths';
import { rehypeRelativeLinks } from './relativeLinks';
import type { WikilinkContext } from './wikilinks';

const RAW = 'assets/diagram#1 50%.png';

const ENCODED = '/files/docs/assets/diagram%231%2050%25.png';

const lookup = (path: string) => (path === '../assets/diagram%231%2050%25.png' ? RAW : undefined);

describe('URLs of index-resolved attachments', () => {
  it('encode the resolved path in Live edit', () => {
    const src = resolveAssetSrc('../assets/diagram%231%2050%25.png', 'docs', 'guides/setup.md', undefined, lookup);
    expect(new URL(src, 'https://sotai.example').pathname).toBe(ENCODED);
  });

  it('encode the resolved path in Reading for images and file links', () => {
    const wikilinks = { status: 'ready', resolve: () => undefined, resolveAttachment: lookup } as unknown as WikilinkContext;

    const tree: Root = { type: 'root', children: [
      { type: 'element', tagName: 'img', properties: { src: '../assets/diagram%231%2050%25.png' }, children: [] },
      { type: 'element', tagName: 'a', properties: { href: '../assets/diagram%231%2050%25.png' }, children: [] },
    ] };

    rehypeRelativeLinks({ space: 'docs', pagePath: 'guides/setup.md', wikilinks })(tree);
    const [img, a] = tree.children as Array<{ properties: { src?: string; href?: string } }>;
    expect(new URL(img.properties.src!, 'https://sotai.example').pathname).toBe(ENCODED);
    expect(new URL(a.properties.href!, 'https://sotai.example').pathname).toBe(ENCODED);
  });
});
