import { expect, it } from "vitest";
import { buildTurndownService, convertPageHtml, stripConfluenceCruft } from "../confluenceImport.js";
import { NOOP_CTX } from './common0.js';



export function cases12_0():void {

  it('removes a single-quoted toc-macro div — the shape on-prem actually writes (175 pages of the reference space)', () => {
    const html =
      "<p>Before.</p><div class='toc-macro rbtoc1788086156812'>\n<ul class='toc-indentation'>\n" +
      "<li><a href='#Widget2.0-Crisp'>Crisp</a></li>\n</ul>\n</div><p>After.</p>";

    expect(stripConfluenceCruft(html)).not.toContain('Crisp');
    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).toBe('Before.\n\nAfter.');
  });


  it('drops the <style> block a toc macro drags along, empty C comment and all (163 pages of the reference space)', () => {
    const html =
      "<p>Before.</p><style type='text/css'>/*<![CDATA[*/\ndiv.rbtoc1788086156812 {padding: 0px;}\n/*]]>*/</style><p>After.</p>";

    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).toBe('Before.\n\nAfter.');
    expect(md).not.toContain('*');
  });
}
