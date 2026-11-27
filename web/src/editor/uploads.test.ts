import { describe, expect, it } from 'vitest';
import {
  altTextFor,
  assetLinkTarget,
  lineInsertEdit,
  linkTextFor,
  markdownFor,
} from './uploads';

/** Apply an edit the way CodeMirror would, so tests assert on the resulting text. */
const apply = (text: string, edit: { from: number; to: number; insert: string }) =>
  text.slice(0, edit.from) + edit.insert + text.slice(edit.to);

describe('altTextFor / linkTextFor', () => {
  it('drops the extension for images and keeps it for links', () => {
    expect(altTextFor('Flow diagram.png')).toBe('Flow diagram');
    expect(linkTextFor('Flow diagram.png')).toBe('Flow diagram.png');
  });

  it('only strips the last extension', () => {
    expect(altTextFor('archive.tar.gz')).toBe('archive.tar');
  });

  it('keeps dotfiles and extensionless names intact', () => {
    expect(altTextFor('README')).toBe('README');
  });

  it('neutralises characters that would break the markdown', () => {
    expect(altTextFor('a[1].png')).toBe('a 1');
    expect(linkTextFor('we\nird ].pdf')).toBe('we ird .pdf');
  });

  it('falls back rather than producing an empty label', () => {
    // stripping the extension would leave nothing — keep the whole name
    expect(altTextFor('.png')).toBe('.png');
    expect(altTextFor('[].png')).toBe('.png');
    // nothing usable at all
    expect(altTextFor('[]')).toBe('image');
    expect(linkTextFor('[]')).toBe('file');
  });
});

describe('markdownFor', () => {
  it('writes an image or a link depending on the file', () => {
    expect(markdownFor('flow.png', '/files/eng/assets/flow.png', true)).toBe(
      '![flow](/files/eng/assets/flow.png)',
    );
    expect(markdownFor('spec.pdf', '/a/abc/spec.pdf', false)).toBe('[spec.pdf](/a/abc/spec.pdf)');
  });

  it('inserts the server URL verbatim, absolute or relative', () => {
    const absolute = 'https://cdn.example.com/a/deadbeef/flow.png?v=1';
    expect(markdownFor('flow.png', absolute, true)).toBe(`![flow](${absolute})`);
  });
});

describe('lineInsertEdit', () => {
  it('adds no newlines on an empty line', () => {
    const edit = lineInsertEdit({ from: 10, text: '' }, 10, 'X');
    expect(edit).toEqual({ from: 10, to: 10, insert: 'X' });
  });

  it('breaks the line when text sits on both sides of the cursor', () => {
    const line = { from: 0, text: 'before after' };
    expect(apply('before after', lineInsertEdit(line, 6, 'X'))).toBe('before\nX\n after');
  });

  it('only opens a new line when there is text before the cursor', () => {
    const line = { from: 0, text: 'tail' };
    expect(apply('tail', lineInsertEdit(line, 4, 'X'))).toBe('tail\nX');
  });

  it('only closes the line when there is text after the cursor', () => {
    const line = { from: 0, text: 'tail' };
    expect(apply('tail', lineInsertEdit(line, 0, 'X'))).toBe('X\ntail');
  });

  it('treats an indented blank line as empty', () => {
    const line = { from: 0, text: '   ' };
    expect(apply('   ', lineInsertEdit(line, 3, 'X'))).toBe('   X');
  });
});

describe('assetLinkTarget', () => {
  it('keeps a store-mode URL exactly as the server returned it', () => {
    expect(assetLinkTarget('/a/abc123/photo.png', 'guides/setup.md')).toBe('/a/abc123/photo.png');
    expect(assetLinkTarget({ url: '/a/abc123/photo.png' }, 'guides/setup.md')).toBe('/a/abc123/photo.png');
  });

  it('writes a repo-mode upload relative to the page, one level up for a nested page', () => {
    const up = { url: '/files/docs/assets/diagram.png', path: 'assets/diagram.png' };
    expect(assetLinkTarget(up, 'guides/setup.md')).toBe('../assets/diagram.png');
    expect(assetLinkTarget(up, 'a/b/c/page.md')).toBe('../../../assets/diagram.png');
  });

  it('needs no prefix for a page at the content root', () => {
    expect(assetLinkTarget({ url: '/files/docs/assets/d.png', path: 'assets/d.png' }, 'index.md')).toBe('assets/d.png');
    expect(assetLinkTarget({ url: '/files/docs/assets/d.png', path: 'assets/d.png' }, '')).toBe('assets/d.png');
  });

  it('wraps targets that markdown cannot take bare', () => {
    expect(assetLinkTarget({ url: '/x', path: 'assets/a(1).png' }, 'guides/setup.md')).toBe('<../assets/a(1).png>');
  });

  it('produces markdown that the live-preview resolver maps back to the stored file', () => {
    const target = assetLinkTarget({ url: '/files/docs/assets/diagram.png', path: 'assets/diagram.png' }, 'guides/setup.md');
    expect(markdownFor('Diagram.png', target, true)).toBe('![Diagram](../assets/diagram.png)');
  });
});
