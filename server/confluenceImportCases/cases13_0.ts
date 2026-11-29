import { expect, it } from "vitest";
import { buildTurndownService, convertPageHtml } from "../confluenceImport.js";
import { infoMacro } from './fixture13.js';
import { NOOP_CTX } from './common0.js';






export function cases13_0():void {


  it('maps each Confluence callout kind to its own GFM alert instead of collapsing all of them to NOTE', () => {
    const td = buildTurndownService();
    expect(convertPageHtml(td, infoMacro('note', 'Note', 'The process needs a description!'), NOOP_CTX)).toContain('> [!WARNING]');
    expect(convertPageHtml(td, infoMacro('warning', 'Warning', 'Careful'), NOOP_CTX)).toContain('> [!CAUTION]');
    expect(convertPageHtml(td, infoMacro('information', 'Info', 'For your information'), NOOP_CTX)).toContain('> [!NOTE]');
    expect(convertPageHtml(td, infoMacro('tip', 'Tip', 'A piece of advice'), NOOP_CTX)).toContain('> [!TIP]');
  });


  it('quotes a callout exactly once — the inner -body div must not produce a second nested alert', () => {
    const md = convertPageHtml(buildTurndownService(), infoMacro('note', 'Note', 'The process needs a description!'), NOOP_CTX);
    expect(md.match(/\[!WARNING\]/g)).toHaveLength(1);
    expect(md).not.toContain('> >');
    expect(md).toBe('> [!WARNING]\n> The process needs a description!');
  });


  it('keeps a bare `panel` macro\'s heading as a real heading instead of burying it in a blockquote', () => {
    // 13 of the 14 `panel` macros across the fixtures wrap nothing but a
    // section heading — Confluence's "coloured box", not a callout.
    const html =
      '<div class="panel" style="background-color: #DEEBFF;border-width: 1px;"><div class="panelContent" style="background-color: #DEEBFF;">\n' +
      '<h3 id="x-Prioritization"><strong>Task prioritization and the task flow</strong></h3>\n</div></div>';

    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).toContain('## **Task prioritization and the task flow**');
    expect(md).not.toContain('[!NOTE]');
  });


  it('still treats a bare `panel` holding plain prose as a note', () => {
    const html = '<div class="panel"><div class="panelContent">\n<p>The documentation portal.</p>\n</div></div>';
    expect(convertPageHtml(buildTurndownService(), html, NOOP_CTX)).toBe('> [!NOTE]\n> The documentation portal.');
  });


  it('does not wrap a `code` macro in a callout — its own div carries the class `panel` (93 pages of the reference space)', () => {
    const html =
      '<div class="code panel pdl" style="border-width: 1px;"><div class="codeContent panelContent pdl">\n' +
      '<pre class="syntaxhighlighter-pre" data-syntaxhighlighter-params="brush: jscript; gutter: false">Acme client\n  ▼\n  Product</pre>\n</div></div>';

    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).toBe('```jscript\nAcme client\n  ▼\n  Product\n```');
    expect(md).not.toContain('>');
  });
}
