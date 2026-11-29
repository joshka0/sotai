/**
 * R11: the Markdown that paste and drop insert for an uploaded file names that
 * file, whatever its name holds. A store-mode URL with `)` and a tree-mode
 * path with `#` or `%` stay one destination that resolves to the stored file.
 */
import { describe, expect, it } from 'vitest';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { assetLinkTarget, markdownFor } from './uploads';
import { resolveAssetSrc } from './paths';

function destination(markdown: string): string {
  const tree = unified().use(remarkParse).parse(markdown) as unknown as { children: Array<{ children: Array<{ type: string; url?: string }> }> };
  const node = tree.children[0]?.children[0];

  if (!node || (node.type !== 'image' && node.type !== 'link')) throw new Error(`not one link: ${markdown}`);

  return node.url!;
}

describe('attachment Markdown inserted by the editor', () => {
  it('keeps a store-mode URL with delimiters as one destination', () => {
    const url = '/a/abc123/diagram).png';
    expect(destination(markdownFor('diagram).png', assetLinkTarget({ url }, 'guides/setup.md'), true))).toBe(url);
  });

  it('encodes a tree-mode path so the browser requests the stored file', () => {
    const uploaded = { url: '/files/docs/assets/diagram%231%25.png', path: 'assets/diagram#1%.png' };
    const markdown = markdownFor('diagram#1%.png', assetLinkTarget(uploaded, 'guides/setup.md'), true);
    const src = resolveAssetSrc(destination(markdown), 'docs', 'guides/setup.md');
    expect(new URL(src, 'https://sotai.example').pathname).toBe(uploaded.url);
  });
});
