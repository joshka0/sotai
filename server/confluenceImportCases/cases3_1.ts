import { describe, expect, it } from "vitest";
import { preprocessConfluenceDom } from "../confluenceImport.js";
import { NOOP_CTX } from './common0.js';


export function cases3_1():void {


      describe('table classification: simple (inline-only) vs complex', () => {
        it('classifies an evenly-shaped, all-<td>, inline-only table as simple and forces an all-<th> heading row', () => {
          const html = '<table><tr><td>Name</td><td>Notes</td></tr><tr><td>Alpha</td><td>Fine.</td></tr></table>';
          const out = preprocessConfluenceDom(html, NOOP_CTX);
          expect(out).toContain('<th>Name</th><th>Notes</th>');
          expect(out).toContain('<td>Alpha</td><td>Fine.</td>');
          expect(out).not.toContain('data-sotai-raw-table');
        });

        it('classifies a table with a nested <ul> in one cell as SIMPLE (round 28) and rewrites the list as cell lines', () => {
          // Round 16 froze this shape as raw HTML; round 28 gives a list in a
          // cell a pipe-table representation of its own, so the same markup is
          // now a real table. The marker is still in its pre-turndown form
          // here -- convertPageHtml's final string pass renders it (see the
          // round 28 integration tests below for the finished markdown).
          const html = `
            <table class="confluenceTable" data-table-width="800">
              <colgroup><col style="width: 100px;"></colgroup>
              <tbody>
                <tr><td class="junk" style="color:red">
                  <strong>Requirements</strong>
                  <ul><li>First item</li><li>Second item</li></ul>
                  <button type="button" class="aui-button">copy</button>
                </td></tr>
              </tbody>
            </table>
          `;

          const out = preprocessConfluenceDom(html, NOOP_CTX);
          expect(out).not.toContain('data-sotai-raw-table');
          expect(out).not.toContain('<ul>');
          expect(out).not.toContain('<li>');
          expect(out).toContain('First item');
          expect(out).toContain('Second item');
          expect(out).not.toContain('<button');
          expect(out).not.toContain('<colgroup');
        });

        it('a cell whose list sits next to a nested table stays complex, list untouched — the nesting is still real', () => {
          const html =
            '<table><tbody><tr><td class="junk"><ul><li>First item</li></ul>' +
            '<table><tbody><tr><td>Inner</td></tr></tbody></table></td></tr></tbody></table>';

          const out = preprocessConfluenceDom(html, NOOP_CTX);
          expect(out).toContain('data-sotai-raw-table="1"');
          expect(out).toContain('<li>First item</li>');
          expect(out).not.toContain('class=');
        });

        it('classifies a table with a ragged cell count per row as complex, even with zero disqualifying tags', () => {
          // The real prod symptom (see the module doc comment above
          // preprocessConfluenceDom in confluenceImport.ts): a Confluence
          // "layout" table with 5 cells in row 1, then 2 in row 2 -- no
          // colspan/rowspan, no lists, every cell pure inline content.
          const html = '<table><tr><td>A</td><td>B</td><td>C</td></tr><tr><td>D</td><td>E</td></tr></table>';
          const out = preprocessConfluenceDom(html, NOOP_CTX);
          expect(out).toContain('data-sotai-raw-table="1"');
        });

        it('classifies a table with a real colspan as complex, even with a consistent literal cell count per row', () => {
          const html = '<table><tr><td colspan="2">Merged A</td></tr><tr><td colspan="2">Merged B</td></tr></table>';
          const out = preprocessConfluenceDom(html, NOOP_CTX);
          expect(out).toContain('data-sotai-raw-table="1"');
        });
      });
}
