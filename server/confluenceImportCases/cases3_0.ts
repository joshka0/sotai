import { describe, expect, it } from "vitest";
import { preprocessConfluenceDom } from "../confluenceImport.js";
import { NOOP_CTX } from './common0.js';







export function cases3_0():void {

      describe('expand macros -> <details><summary>', () => {
        it('pairs a button[aria-controls] control with its own #expander-content-<id> container', () => {
          const html = `
            <p>Intro.</p>
            <button type="button" class="aui-button aui-button-link" aria-controls="expander-content-99" aria-expanded="true">
              <span class="expand-icon aui-icon aui-iconfont-chevron-down" aria-hidden="true"></span>
              <span class="expand-control-text conf-macro-render">Show details</span>
            </button>
            <div id="expander-content-99" class="expand-content"><p>Hidden content here.</p></div>
          `;

          const out = preprocessConfluenceDom(html, NOOP_CTX);
          expect(out).toContain('<details>');
          expect(out).toContain('<summary>Show details</summary>');
          expect(out).toContain('<p>Hidden content here.</p>');
          expect(out).not.toContain('aui-button');
          expect(out).not.toContain('expand-control');
          expect(out).not.toContain('expander-content-99');
          expect(out).not.toContain('<button');
        });

        it('pairs the classic on-prem .expand-control/.expand-content sibling shape (no aria-controls at all)', () => {
          const html = `
            <div class="expand-container conf-macro output-block" data-hasbody="true" data-macro-name="expand">
              <div class="expand-control">
                <span class="expand-icon aui-icon aui-iconfont-chevron-right"></span>
                <span class="expand-control-text">Click here to expand...</span>
              </div>
              <div class="expand-content"><p>Classic macro body.</p></div>
            </div>
          `;

          const out = preprocessConfluenceDom(html, NOOP_CTX);
          expect(out).toContain('<details>');
          expect(out).toContain('<summary>Click here to expand...</summary>');
          expect(out).toContain('<p>Classic macro body.</p>');
          expect(out).not.toContain('expand-container');
          expect(out).not.toContain('expand-control');
          expect(out).not.toContain('conf-macro');
        });

        it('degrades to a bold label when no paired container exists anywhere (the real "BA - Business Analyst" prod gap)', () => {
          // Reproduces a real imported page: the button's aria-controls id never
          // appears anywhere in export_view -- no container to pair with at all.
          const html = `
            <p><strong>Key resources</strong></p>
            <button type="button" id="expand-button-402043770" class="aui-button aui-button-link aui-button-link-icon-text" aria-expanded="true" aria-controls="expander-content-402043770">
              <span class="expand-icon aui-icon aui-icon-small aui-iconfont-chevron-down" aria-hidden="true"></span>
              <span class="expand-control-text conf-macro-render">what do we offer?</span>
            </button>
            <p>first item, second item</p>
          `;

          const out = preprocessConfluenceDom(html, NOOP_CTX);
          expect(out).not.toContain('<details>');
          expect(out).not.toContain('<button');
          expect(out).not.toContain('aui-');
          expect(out).not.toContain('expander-content');
          expect(out).toContain('<strong>what do we offer?</strong>');
          expect(out).toContain('first item');
        });
      });


      it('unwraps span.inline-comment-marker to bare text, dropping data-ref', () => {
        const html = '<p>See <span class="inline-comment-marker" data-ref="abc-123">the note above</span> for context.</p>';
        const out = preprocessConfluenceDom(html, NOOP_CTX);
        expect(out).toContain('the note above');
        expect(out).not.toContain('inline-comment-marker');
        expect(out).not.toContain('data-ref');
        expect(out).not.toContain('<span');
      });


      it('rebuilds span.status-macro (aui-lozenge) as a status span carrying its colour, dropping the Confluence classes', () => {
        const html = '<p>Level: <span class="status-macro aui-lozenge aui-lozenge-error">MUST HAVE</span></p>';
        const out = preprocessConfluenceDom(html, NOOP_CTX);
        expect(out).toContain('<span class="sotai-status sotai-status--red">MUST HAVE</span>');
        expect(out).not.toContain('status-macro');
        expect(out).not.toContain('aui-lozenge');
      });


      it('keeps each aui-lozenge colour distinguishable — the whole point of a row of status macros', () => {
        const html =
          '<p><span class="status-macro aui-lozenge aui-lozenge-success">DONE</span>' +
          '<span class="status-macro aui-lozenge aui-lozenge-moved">HOLD</span>' +
          '<span class="status-macro aui-lozenge aui-lozenge-current">NOW</span>' +
          '<span class="status-macro aui-lozenge aui-lozenge-new">NEW</span></p>';

        const out = preprocessConfluenceDom(html, NOOP_CTX);
        expect(out).toContain('sotai-status--green">DONE<');
        expect(out).toContain('sotai-status--yellow">HOLD<');
        expect(out).toContain('sotai-status--blue">NOW<');
        expect(out).toContain('sotai-status--purple">NEW<');
      });


      it('maps a colourless (default grey) lozenge to the grey status', () => {
        const html = '<p><span class="status-macro aui-lozenge">STARTER</span></p>';
        const out = preprocessConfluenceDom(html, NOOP_CTX);
        expect(out).toContain('<span class="sotai-status sotai-status--grey">STARTER</span>');
      });


      it('converts a storage-format status macro by its title and colour parameters', () => {
        const html =
          '<p><ac:structured-macro ac:name="status"><ac:parameter ac:name="colour">Green</ac:parameter>' +
          '<ac:parameter ac:name="title">Selected</ac:parameter></ac:structured-macro> ' +
          '<ac:structured-macro ac:name="status"><ac:parameter ac:name="title">Plain</ac:parameter></ac:structured-macro> ' +
          '<ac:structured-macro ac:name="status"><ac:parameter ac:name="colour">Mauve</ac:parameter><ac:parameter ac:name="title">Odd</ac:parameter></ac:structured-macro></p>';

        const out = preprocessConfluenceDom(html, NOOP_CTX);
        expect(out).toContain('<span class="sotai-status sotai-status--green">Selected</span>');
        expect(out).toContain('<span class="sotai-status sotai-status--grey">Plain</span>');
        expect(out).toContain('<span class="sotai-status sotai-status--grey">Odd</span>');
        expect(out).not.toContain('ac:structured-macro');
      });
}
