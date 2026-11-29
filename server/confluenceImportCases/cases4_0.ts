import { expect, it } from "vitest";
import { buildTurndownService, convertPageHtml, type PageConversionContext } from "../confluenceImport.js";
import { NOOP_CTX } from './common0.js';











export function cases4_0():void {

      it('an expand macro converts to a <details><summary> HTML block, blank-line separated from surrounding text', () => {
        const td = buildTurndownService();

        const html = `
          <p>Before.</p>
          <button type="button" class="aui-button" aria-controls="expander-content-1">
            <span class="expand-control-text">More info</span>
          </button>
          <div id="expander-content-1"><p>Extra detail.</p></div>
          <p>After.</p>
        `;

        const md = convertPageHtml(td, html, NOOP_CTX);
        expect(md).toContain('<details><summary>More info</summary>');
        // Round 28b reversed round 16's "the body stays HTML" decision: the
        // TAGS have no markdown equivalent, the body does. `<p>` is gone, the
        // text is a markdown paragraph.
        expect(md).not.toContain('<p>Extra detail.</p>');
        expect(md).toContain('\n\nExtra detail.\n\n');
        expect(md).not.toContain('aui-button');
        expect(md).toMatch(/Before\.\n\n<details>/);
        expect(md).toMatch(/<\/details>\n\nAfter\./);
      });


      it('a status-macro lozenge converts to a :status[TEXT]{color=…} tag when it is plain running text', () => {
        const td = buildTurndownService();

        const html =
          '<p>Priority: <span class="status-macro aui-lozenge aui-lozenge-error">MUST HAVE</span> ' +
          '<span class="status-macro aui-lozenge">Draft</span></p>';

        const md = convertPageHtml(td, html, NOOP_CTX);
        expect(md).toContain('Priority: :status[MUST HAVE]{color=red} :status[Draft]');
        expect(md).not.toContain('status-macro');
        expect(md).not.toContain('aui-lozenge');
      });


      it('keeps the label as Confluence had it and escapes what markdown would read', () => {
        const td = buildTurndownService();
        const html = '<p><span class="status-macro aui-lozenge aui-lozenge-success">Done [v2] *final*</span></p>';
        expect(convertPageHtml(td, html, NOOP_CTX)).toBe(':status[Done \\[v2\\] \\*final\\*]{color=green}');
      });


      it('inside a simple pipe table the tag stays in its cell', () => {
        const td = buildTurndownService();

        const html =
          '<table><tr><th>Item</th><th>State</th></tr>' +
          '<tr><td>A</td><td><span class="status-macro aui-lozenge aui-lozenge-success">DONE</span></td></tr></table>';

        const md = convertPageHtml(td, html, NOOP_CTX);
        expect(md).toContain('| A | :status[DONE]{color=green} |');
      });


      it('inside a table frozen as raw HTML the span itself survives (a directive there would never be parsed)', () => {
        const td = buildTurndownService();

        const html =
          '<table><tr><td colspan="2">Header</td></tr><tr><td>x</td><td>' +
          '<span class="status-macro aui-lozenge aui-lozenge-error">STOP</span></td></tr></table>';

        const md = convertPageHtml(td, html, NOOP_CTX);
        expect(md).toContain('<span class="sotai-status sotai-status--red">STOP</span>');
        expect(md).not.toContain(':status[');
      });


      it('an inline-comment-marker unwraps to bare text in the final markdown', () => {
        const td = buildTurndownService();
        const html = '<p>See <span class="inline-comment-marker" data-ref="xyz">the point above</span>.</p>';
        const md = convertPageHtml(td, html, NOOP_CTX);
        expect(md).toContain('the point above');
        expect(md).not.toContain('inline-comment-marker');
        expect(md).not.toContain('data-ref');
      });


      it('a simple table with NO <th> row at all still produces a proper GFM pipe table (the actual turndown-plugin-gfm root cause)', () => {
        // turndown-plugin-gfm's own `tables` rule `.keep()`s (raw outerHTML
        // passthrough) any table whose first row isn't an all-<th> heading
        // row -- completely unrelated to cell complexity. This is exactly
        // what the real prod symptom hits: its table is 100% <td>, no <th>
        // anywhere, so without ensureHeadingRow it would ALSO have gone raw
        // even after every button/span in it was cleaned up.
        const td = buildTurndownService();
        const html = '<table><tr><td>Column A</td><td>Column B</td></tr><tr><td>Row1 A</td><td>Row1<br>B</td></tr></table>';
        const md = convertPageHtml(td, html, NOOP_CTX);
        expect(md).toMatch(/\|\s*Column A\s*\|\s*Column B\s*\|/);
        expect(md).toMatch(/\|\s*---\s*\|\s*---\s*\|/);
        const dataLine = md.split('\n').find((l) => l.includes('Row1 A'));
        expect(dataLine).toBeDefined();
        expect(dataLine).toContain('Row1<br>B');
        expect(dataLine?.includes('\n')).toBe(false);
        expect(md).not.toContain('<table'); // NOT a raw-HTML passthrough
      });


      it('a table with a nested <ul> in one cell now produces a PIPE table whose cell carries the list as round 28 lines', () => {
        const td = buildTurndownService();

        const html = `
          <table class="confluenceTable"><tbody>
            <tr><td class="x"><strong>Tasks</strong><ul><li>One</li><li>Two</li></ul></td>
            <td><button type="button" class="aui-button">x</button>Other</td></tr>
          </tbody></table>
        `;

        const md = convertPageHtml(td, html, NOOP_CTX);
        expect(md).not.toContain('<table');
        expect(md).toContain('| **Tasks**<br>• One<br>• Two |');
        expect(md).not.toContain('<ul>');
        expect(md).not.toContain('<li>');
        expect(md).not.toContain('<button');
        expect(md).not.toContain('confluenceTable');
        expect(md).not.toContain('data-sotai-raw-table'); // internal marker never leaks into the output
      });


      it('resolves a link and an image inside a complex table (turndown would otherwise never visit them once frozen as raw HTML)', () => {
        const td = buildTurndownService();

        // The colspan is what keeps this table complex: since round 28 a list
        // in a cell no longer does, and this test is about the RAW branch.
        const html = `
          <table><tbody><tr><td colspan="2">
            <ul><li>See <a href="/wiki/spaces/ENG/pages/222/Other-Page">the other page</a></li></ul>
            <img src="/wiki/download/attachments/1/pic.png" alt="Pic">
          </td></tr></tbody></table>
        `;

        const ctx: PageConversionContext = {
          resolveLink: (href) => (href.includes('/pages/222/') ? '../other-page.md' : undefined),
          resolveImage: (src) => (src.includes('pic.png') ? '/a/deadbeef/pic.png' : undefined),
        };

        const md = convertPageHtml(td, html, ctx);
        expect(md).toContain('href="../other-page.md"');
        expect(md).toContain('src="/a/deadbeef/pic.png"');
      });


      it('a heading + complex table + surrounding text keeps converting correctly around the raw HTML table block', () => {
        const td = buildTurndownService();

        const html = `
          <h2>Team Roles</h2>
          <p>Intro paragraph.</p>
          <table><tbody><tr><td colspan="2"><ul><li>Alpha</li><li>Beta</li></ul></td></tr></tbody></table>
          <p>Closing paragraph.</p>
        `;

        const md = convertPageHtml(td, html, NOOP_CTX);
        expect(md).toContain('## Team Roles');
        expect(md).toContain('Intro paragraph.');
        expect(md).toContain('Closing paragraph.');
        expect(md).toContain('<table');
        expect(md).toContain('<li>Alpha</li>');
        const headingIdx = md.indexOf('Team Roles');
        const introIdx = md.indexOf('Intro paragraph.');
        const tableIdx = md.indexOf('<table');
        const closingIdx = md.indexOf('Closing paragraph.');
        expect(headingIdx).toBeLessThan(introIdx);
        expect(introIdx).toBeLessThan(tableIdx);
        expect(tableIdx).toBeLessThan(closingIdx);
      });
}
