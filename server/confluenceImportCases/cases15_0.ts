import { describe, expect, it } from "vitest";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";
import { buildTurndownService, convertPageHtml, type PageConversionContext } from "../confluenceImport.js";
import { NOOP_CTX } from './common0.js';
import { cellOf } from './fixture15.js';











export function cases15_0():void {


  it('a one-level bullet list becomes `• ` lines joined by <br>, and the table becomes a real pipe table', () => {
    const html =
      '<table><tbody><tr><td>What to do</td><td>Who</td></tr>' +
      '<tr><td><ul><li>collect requirements</li><li>agree with the client</li></ul></td><td>BA</td></tr></tbody></table>';

    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).not.toContain('<table');
    expect(md).not.toContain('<ul>');
    expect(md).toContain('| • collect requirements<br>• agree with the client | BA |');
  });


  it('a nested list keeps its level: two spaces per level, before the marker', () => {
    const html =
      '<table><tbody><tr><td>H</td></tr><tr><td><ul>' +
      '<li>collect requirements<ul><li>by email<ul><li>with a copy</li></ul></li><li>on a call</li></ul></li>' +
      '<li>agree</li></ul></td></tr></tbody></table>';

    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).not.toContain('<table');
    expect(cellOf(md)).toBe('| • collect requirements<br>  • by email<br>    • with a copy<br>  • on a call<br>• agree |');
  });


  it('an <ol> is numbered consecutively, a bullet nested under it keeps its own marker, and the outer count survives the nesting', () => {
    const html =
      '<table><tbody><tr><td>H</td></tr><tr><td><ol>' +
      '<li>First<ul><li>detail</li></ul></li><li>Second</li><li>Third</li></ol></td></tr></tbody></table>';

    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).not.toContain('<table');
    // Never `1\.` -- turndown's own escaping would make the line unreadable to
    // parseCellLines, which is why the marker travels as a token, not as text.
    expect(md).not.toContain('1\\.');
    expect(cellOf(md)).toBe('| 1. First<br>  • detail<br>2. Second<br>3. Third |');
  });


  it('a nested <ol> starts its own count at 1 while the outer one keeps counting', () => {
    const html =
      '<table><tbody><tr><td>H</td></tr><tr><td><ol>' +
      '<li>First<ol><li>Inner A</li><li>Inner B</li></ol></li><li>Second</li></ol></td></tr></tbody></table>';

    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(cellOf(md)).toBe('| 1. First<br>  1. Inner A<br>  2. Inner B<br>2. Second |');
  });


  it('a Confluence inline task list becomes `[ ]`/`[x]` lines, not bullets — the same construct the confluence-tasks rule writes outside a table', () => {
    // The real export_view shape from .qa/imp/1000000003 and 1000000008,
    // inlined verbatim (that directory is git-excluded, so a test may not read
    // from it). `li.checked` is the completed state.
    const html =
      '<table><tbody><tr><td>Channels</td></tr><tr><td>' +
      '<ul class="inline-task-list" data-inline-tasks-content-id="1000000003">' +
      '<li class="checked" data-inline-task-id="1"><span class="placeholder-inline-tasks">telegram </span></li>' +
      '<li class="checked" data-inline-task-id="2"><span class="placeholder-inline-tasks">viber </span></li>' +
      '<li data-inline-task-id="3"><span class="placeholder-inline-tasks">whatsapp </span></li>' +
      '</ul></td></tr></tbody></table>';

    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).not.toContain('<table');
    // Never `\[` -- turndown escapes a literal bracket, which is the third
    // reason the marker travels as a token rather than as its final text.
    expect(md).not.toContain('\\[');
    expect(cellOf(md)).toBe('| [x] telegram<br>[x] viber<br>[ ] whatsapp |');
  });


  it('a list next to paragraphs in the same cell: each paragraph is its own marker-less line, separated by <br>', () => {
    const html =
      '<table><tbody><tr><td>H</td></tr><tr><td>' +
      '<p>Intro</p><ul><li>one</li><li>two</li></ul><p>Summary</p>' +
      '</td></tr></tbody></table>';

    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).not.toContain('<table');
    expect(cellOf(md)).toBe('| Intro<br>• one<br>• two<br>Summary |');
  });


  it('inline markup inside an item survives the conversion — bold, link, code', () => {
    const html =
      '<table><tbody><tr><td>H</td></tr><tr><td><ul>' +
      '<li>Take <strong>all</strong> contacts</li>' +
      '<li>See <a href="/wiki/spaces/ENG/pages/222/Other">another page</a></li>' +
      '<li>Run <code>npm run build</code></li>' +
      '</ul></td></tr></tbody></table>';

    const ctx: PageConversionContext = {
      resolveLink: (href) => (href.includes('/pages/222/') ? '../other.md' : undefined),
      resolveImage: () => undefined,
    };

    const md = convertPageHtml(buildTurndownService(), html, ctx);
    expect(cellOf(md)).toBe('| • Take **all** contacts<br>• See [another page](../other.md)<br>• Run `npm run build` |');
  });


  it('an empty <li> (Confluence\'s `<li><p><br/></p></li>` filler) does not become a bullet with no text', () => {
    const html =
      '<table><tbody><tr><td>H</td></tr><tr><td><ul>' +
      '<li><p>one</p></li><li><p><br/></p></li><li><p>two</p></li></ul></td></tr></tbody></table>';

    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(cellOf(md)).toBe('| • one<br>• two |');
  });


  it('a table that is complex for a reason OTHER than its lists keeps them nested in the clean-HTML branch', () => {
    // Nothing is gained by flattening a list into a table that is going to
    // the raw branch anyway (real fixture: page 1786478593, ragged 5/2 with a
    // colspan AND a rowspan AND lists) -- there a real <ul> renders better.
    const html = '<table><tbody><tr><td colspan="2"><ul><li>Alpha</li><li>Beta</li></ul></td></tr></tbody></table>';
    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).toContain('<table');
    expect(md).toContain('<li>Alpha</li>');
    expect(md).not.toContain('•');
  });


  /**
   * Round 17's IRON RULE, applied to round 28's output: whatever we write must
   * still be a valid GFM pipe table to a renderer that knows none of our
   * extensions. The pipeline below is deliberately plugin-free apart from
   * remark-gfm — the same shape as plainGfm() in
   * web/src/markdown/tableExtensions.test.ts.
   */
  describe('GFM compatibility gate (round 17 iron rule)', () => {
    const plainGfm = (markdown: string): string =>
      String(unified().use(remarkParse).use(remarkGfm).use(remarkRehype).use(rehypeStringify).processSync(markdown));

    const SOURCE =
      '<table><tbody>' +
      '<tr><td>What to do</td><td>Who</td></tr>' +
      '<tr><td><p>Intro</p><ul><li>collect requirements<ul><li>by email</li><li>on a call</li></ul></li><li>agree</li></ul></td><td>BA</td></tr>' +
      '<tr><td><ol><li>First</li><li>Second</li></ol></td><td>PM</td></tr>' +
      '</tbody></table>';

    const html = plainGfm(`${convertPageHtml(buildTurndownService(), SOURCE, NOOP_CTX)}\n\nafter\n`);

    it('parses as ONE table with the same rows and columns, and nothing leaks out of it', () => {
      expect((html.match(/<table>/g) ?? []).length).toBe(1);
      expect((html.match(/<tr>/g) ?? []).length).toBe(3); // header + two body rows

      for (const row of html.split('<tr>').slice(1)) expect((row.match(/<t[dh][ >]/g) ?? []).length).toBe(2);
      expect(html).toContain('<p>after</p>'); // the table ends where it should
    });

    it('every item of every list is still readable text in the cell, bullets and all', () => {
      for (const text of ['Intro', 'collect requirements', 'by email', 'on a call', 'agree', 'First', 'Second']) {
        expect(html).toContain(text);
      }

      expect(html).toContain('•');
      expect(html).toContain('1.');
      expect(html).not.toContain('¶'); // no internal marker survives into the file
    });
  });
}
