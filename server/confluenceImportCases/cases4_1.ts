import { expect, it } from "vitest";
import { buildTurndownService, convertPageHtml } from "../confluenceImport.js";
import { NOOP_CTX } from './common0.js';


export function cases4_1():void {


      it('reproduces the real prod symptom (page 01M0GDCYTNF5P63X6T50SK15SN, "BA - Business Analyst"): dangling expand buttons, comment markers, lozenges and a ragged layout table all clean up together', () => {
        // Trimmed to 2 columns then 1 (the real page is 5, then 2, then 2) --
        // same ragged shape, same button/span markup, same missing
        // expander-content container as the real imported page.
        const td = buildTurndownService();

        const html = `<table><tbody><tr><td><strong>Key resources</strong><br>
          <button type="button" id="expand-button-1" class="aui-button aui-button-link aui-button-link-icon-text" aria-expanded="true" aria-controls="expander-content-1">
            <span class="expand-icon aui-icon aui-icon-small aui-iconfont-chevron-down" aria-hidden="true"></span>
            <span class="expand-control-text conf-macro-render">what do we offer?</span>
          </button><br>
          • <span class="inline-comment-marker" data-ref="r1">class A clients</span>
        </td><td><strong>Strength</strong><br>
          software knowledge <span class="status-macro aui-lozenge aui-lozenge-error">MUST HAVE</span>
        </td></tr>
        <tr><td>People</td></tr>
        </tbody></table>`;

        const md = convertPageHtml(td, html, NOOP_CTX);

        for (const junk of ['aui-button', 'expand-control', 'inline-comment-marker', 'status-macro', 'aui-lozenge', 'expander-content', 'data-ref', 'conf-macro-render']) {
          expect(md).not.toContain(junk);
        }

        expect(md).toContain('what do we offer?');
        expect(md).toContain('class A clients');
        expect(md).toContain('MUST HAVE');
        expect(md).toContain('People');
      });
}
