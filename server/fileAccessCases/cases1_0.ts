import { expect, it } from "vitest";
import { referencedFiles } from "../fileAccess.js";
import { normalizeFilePath } from "../content/filePath.js";



export function cases1_0():void {

  it('normalizeFilePath refuses dot segments, .sotai metadata, NUL and backslashes; collapses empty segments', () => {
    expect(normalizeFilePath('guide/diagram.png')).toBe('guide/diagram.png');
    expect(normalizeFilePath('guide//diagram.png')).toBe('guide/diagram.png');

    for (const bad of ['.git/config', 'a/../b.png', './x.png', '.agent/rules.md', 'notes/.env', 'acme.sotai', 'a\\b.png', 'a\0b', '', '/']) {
      expect(normalizeFilePath(bad), bad).toBeUndefined();
    }
  });


  it('referencedFiles resolves relative links/images, reference definitions, HTML src and app-absolute /files URLs of this space only', () => {
    const text = [
      '---',
      'cover: /files/acme/assets/cover.png',
      '---',
      '![shot](img/shot.png "Title") and [doc](../files/manual.pdf#page=2)',
      '![spaced](<my file.png>) [encoded](my%20other.png?x=1)',
      '[ref]: ../shared/logo.svg',
      '<img src="raw/html.png"> <a href=\'raw/link.zip\'>zip</a>',
      '![upload](/files/acme/assets/upload.png) ![foreign](/files/other-space/x.png)',
      '[outside](https://example.com/x.png) [escape](../../../etc/passwd) [git](.git/config) [anchor](#top)',
    ].join('\n');

    expect([...referencedFiles(text, 'docs/page.md', 'acme')].sort()).toEqual(
      [
        'assets/cover.png',
        'assets/upload.png',
        'docs/img/shot.png',
        'docs/my file.png',
        'docs/my other.png',
        'docs/raw/html.png',
        'docs/raw/link.zip',
        'files/manual.pdf',
        'shared/logo.svg',
      ].sort(),
    );
  });
}
