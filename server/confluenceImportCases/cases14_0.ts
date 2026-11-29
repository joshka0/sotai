import { expect, it } from "vitest";
import { buildTurndownService, convertPageHtml } from "../confluenceImport.js";
import { COLGROUP_TABLE } from './fixture14.js';
import { NOOP_CTX } from './common0.js';





export function cases14_0():void {


  it('converts a colgroup+<p>-in-every-cell table to a real pipe table (was raw HTML on 25 of 44 fixture tables)', () => {
    const md = convertPageHtml(buildTurndownService(), COLGROUP_TABLE, NOOP_CTX);
    expect(md).not.toContain('<table');
    expect(md).toContain('| **Wish** | **Priority** |');
    expect(md).toContain('| Multi-scenario mode | HIGH |');
  });


  it('joins a cell\'s several paragraphs with <br> rather than giving up on the whole table', () => {
    const html =
      '<table><tbody><tr><td><p>Heading</p></td><td><p>First line.</p><p>Second line.</p></td></tr>' +
      '<tr><td><p>More</p></td><td><p>One.</p></td></tr></tbody></table>';

    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).not.toContain('<table');
    expect(md).toContain('| First line.<br>Second line. |');
  });


  it('converts a table with a real list in a cell to a pipe table, the list written as round 28 cell lines (was raw HTML until round 28)', () => {
    const html =
      '<table><tbody><tr><td><p>Responsible</p></td><td><ul><li><p>C-level</p></li><li><p>Customer</p></li></ul></td></tr></tbody></table>';

    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).not.toContain('<table');
    expect(md).toContain('| Responsible | • C-level<br>• Customer |');
  });


  it('converts an emoticon inside a list-bearing table cell to the emoji, not to its English alt text', () => {
    const html =
      '<table><tbody><tr><td><ul><li>Tool <img class="emoticon emoticon-2692" data-emoji-id="2692" alt="hammer and pick" src="/x.png"/></li></ul></td></tr></tbody></table>';

    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).toContain('⚒');
    expect(md).not.toContain('hammer and pick');
  });
}
