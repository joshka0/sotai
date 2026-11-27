import { describe, expect, it } from "vitest";
import { buildTurndownService, convertPageHtml, parseConfluenceUrl, stripConfluenceCruft, type PageConversionContext } from "../confluenceImport.js";





export function cases1_0():void {

  describe('parseConfluenceUrl', () => {
    it('extracts the numeric page id from a spaces/.../pages/NNNN URL', () => {
      const parsed = parseConfluenceUrl('https://wiki.example.org/wiki/spaces/ENG/pages/1000000007/Onboarding');
      expect(parsed.base).toBe('https://wiki.example.org/wiki');
      expect(parsed.pageId).toBe('1000000007');
      expect(parsed.spaceKey).toBe('ENG');
    });

    it('extracts the numeric page id from a viewpage.action?pageId= URL', () => {
      const parsed = parseConfluenceUrl('https://old.example.com/wiki/pages/viewpage.action?pageId=42');
      expect(parsed.base).toBe('https://old.example.com/wiki');
      expect(parsed.pageId).toBe('42');
    });

    it('falls back to a title guess for a "pretty" URL with no numeric id', () => {
      const parsed = parseConfluenceUrl('https://x.atlassian.net/wiki/spaces/ENG/pages/onboarding-guide');
      expect(parsed.pageId).toBeUndefined();
      expect(parsed.spaceKey).toBe('ENG');
      expect(parsed.titleGuess).toBe('onboarding guide');
    });

    it('rejects a URL with no /wiki segment at all', () => {
      expect(() => parseConfluenceUrl('https://example.com/not-confluence/page/1')).toThrow();
    });
  });


  describe('stripConfluenceCruft', () => {
    it('removes CDATA leftovers and rbtoc anchor-TOC divs', () => {
      const html = '<![CDATA[junk]]><div class="rbtoc12345"><ul><li>ignored toc entry</li></ul></div><p>Real content.</p>';
      const out = stripConfluenceCruft(html);
      expect(out).not.toContain('CDATA');
      expect(out).not.toContain('ignored toc entry');
      expect(out).toContain('Real content.');
    });

    it('removes anchor-only TOC target paragraphs', () => {
      const html = '<p><a name="anchor-1"></a></p><p>Kept paragraph.</p>';
      const out = stripConfluenceCruft(html);
      expect(out).not.toContain('name="anchor-1"');
      expect(out).toContain('Kept paragraph.');
    });
  });


  describe('convertPageHtml: the full fixture (table + panel + code + anchor-TOC + CDATA + image + internal link)', () => {
    const fixtureHtml = `
      <![CDATA[stray]]>
      <div class="rbtoc99"><ul><li>fake toc</li></ul></div>
      <div class="confluence-information-macro confluence-information-macro-information">
        <p>Heads up: read this first.</p>
      </div>
      <p>Some intro text with an <a href="/wiki/spaces/ENG/pages/222/Other-Page">internal link</a>
      and an external one <a href="https://example.com/x">external link</a>.</p>
      <table>
        <tr><th>Name</th><th>Notes</th></tr>
        <tr><td>Alpha</td><td>Line one.<br>Line two.</td></tr>
      </table>
      <pre class="syntaxhighlighter" data-syntaxhighlighter-params="brush: js">const x = 1;</pre>
      <p><img src="/wiki/download/attachments/111/diagram.png?version=1" alt="Diagram" /></p>
    `;

    function convertFixture() {
      const td = buildTurndownService();

      const ctx: PageConversionContext = {
        resolveLink: (href) => (href.includes('/pages/222/') ? '../other-page.md' : undefined),
        resolveImage: (src) => (src.includes('diagram.png') ? '/a/deadbeef/diagram.png' : undefined),
      };

      return convertPageHtml(td, fixtureHtml, ctx);
    }

    it('produces a GFM alert for the Confluence panel', () => {
      const md = convertFixture();
      expect(md).toContain('> [!NOTE]');
      expect(md).toContain('> Heads up: read this first.');
    });

    it('rewrites the internal link relative and leaves the external link untouched', () => {
      const md = convertFixture();
      expect(md).toContain('[internal link](../other-page.md)');
      expect(md).toContain('[external link](https://example.com/x)');
    });

    it('produces a valid GFM table with the <br>-joined cell collapsed to one line', () => {
      // Round 16: a <p>/<p> cell is now classified "complex" (see the
      // dedicated describe block below) and would emit a clean HTML table
      // instead of a pipe row -- this fixture uses a literal <br> instead,
      // which stays "inline-simple" and exercises the exact same
      // marker-then-restore mechanism (neutralizeBreaksForPipeTable).
      const md = convertFixture();
      expect(md).toMatch(/\|\s*Name\s*\|\s*Notes\s*\|/);
      expect(md).toMatch(/\|\s*---\s*\|\s*---\s*\|/); // GFM separator row, whatever turndown-plugin-gfm's exact spacing is
      const alphaLine = md.split('\n').find((l) => l.includes('Alpha'));
      expect(alphaLine).toBeDefined();
      expect(alphaLine).toContain('Line one.');
      expect(alphaLine).toContain('Line two.');
      expect(alphaLine?.includes('\n')).toBe(false); // the whole row is genuinely one line -- a real GFM table row
    });

    it('converts the syntaxhighlighter block to a fenced code block with the right language', () => {
      const md = convertFixture();
      expect(md).toContain('```js');
      expect(md).toContain('const x = 1;');
      expect(md).toContain('```');
    });

    it('resolves the image through the asset store and drops the CDATA/rbtoc cruft entirely', () => {
      const md = convertFixture();
      expect(md).toContain('![Diagram](/a/deadbeef/diagram.png)');
      expect(md).not.toContain('CDATA');
      expect(md).not.toContain('fake toc');
    });

    it('drops an image that could not be resolved, keeping only its alt text', () => {
      const td = buildTurndownService();
      const html = '<img src="/wiki/download/attachments/1/missing.png" alt="Missing" />';
      const md = convertPageHtml(td, html, { resolveLink: () => undefined, resolveImage: () => undefined });
      expect(md).toContain('Missing');
      expect(md).not.toContain('missing.png');
    });
  });
}
