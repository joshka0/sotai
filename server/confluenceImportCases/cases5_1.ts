import { describe, expect, it } from "vitest";
import { buildTurndownService, convertPageHtml, preprocessConfluenceDom } from "../confluenceImport.js";
import { NOOP_CTX } from './common0.js';



export function cases5_1():void {


    // What keeps every table in this block on the COMPLEX branch is the
    // `<details>` in a cell (round 16's shape for an expand macro inside a
    // table -- a real Confluence page shape, and one of the two structures a
    // pipe cell still genuinely cannot hold). It used to be a `<ul>`; round 28
    // gave lists a pipe representation, so a list no longer freezes a table
    // and would send these through the metadata-line branch instead. The
    // colours, the assertions and the code path under test are unchanged.
    describe('preprocessConfluenceDom: a complex table gets sotai-bg-<token> classes on its cells', () => {
      it('reads data-highlight-colour and writes the class, stripping the original attribute', () => {
        const html = '<table><tr><td data-highlight-colour="#FFFAE6"><details><summary>Item</summary></details></td></tr></table>';
        const out = preprocessConfluenceDom(html, NOOP_CTX);
        expect(out).toContain('class="sotai-bg-yellow"');
        expect(out).not.toContain('data-highlight-colour');
      });

      it('reads an inline style="background-color: #rrggbb" and writes the class, stripping the style', () => {
        const html = '<table><tr><td style="background-color: #DEEBFF"><details><summary>Item</summary></details></td></tr></table>';
        const out = preprocessConfluenceDom(html, NOOP_CTX);
        expect(out).toContain('class="sotai-bg-blue"');
        expect(out).not.toContain('style=');
        expect(out).not.toContain('background-color');
      });

      it('reads a highlight-<hex> class and replaces it with the sotai-bg-<token> class', () => {
        const html = '<table><tr><td class="highlight-FFEBE6"><details><summary>Item</summary></details></td></tr></table>';
        const out = preprocessConfluenceDom(html, NOOP_CTX);
        expect(out).toContain('class="sotai-bg-red"');
        expect(out).not.toContain('highlight-FFEBE6');
      });

      it('reads a highlightColour<hex>-shaped class too (defensive form named in DEV-PLAN)', () => {
        const html = '<table><tr><td class="highlightColourABF5D1"><details><summary>Item</summary></details></td></tr></table>';
        const out = preprocessConfluenceDom(html, NOOP_CTX);
        expect(out).toContain('class="sotai-bg-green"');
      });

      it('an unrecognized colour value leaves the cell with no class at all -- never throws, never guesses', () => {
        const html = '<table><tr><td data-highlight-colour="chartreuse"><details><summary>Item</summary></details></td></tr></table>';
        expect(() => preprocessConfluenceDom(html, NOOP_CTX)).not.toThrow();
        const out = preprocessConfluenceDom(html, NOOP_CTX);
        expect(out).not.toContain('sotai-bg');
        expect(out).not.toContain('data-highlight-colour');
        expect(out).not.toContain('class=');
      });

      it("each of 5 columns in a card-layout row gets its own colour, matching the owner's reference case shape", () => {
        const html = `
          <table><tbody><tr>
            <td data-highlight-colour="#FFFAE6"><details><summary>A</summary></details></td>
            <td data-highlight-colour="#E3FCEF"><details><summary>B</summary></details></td>
            <td data-highlight-colour="#DEEBFF"><details><summary>C</summary></details></td>
            <td data-highlight-colour="#FFEBE6"><details><summary>D</summary></details></td>
            <td data-highlight-colour="#EAE6FF"><details><summary>E</summary></details></td>
          </tr></tbody></table>
        `;

        const out = preprocessConfluenceDom(html, NOOP_CTX);

        for (const token of ['yellow', 'green', 'blue', 'red', 'purple']) {
          expect(out).toContain(`class="sotai-bg-${token}"`);
        }
      });

      it('a row-level colour (style on <tr>) fills every cell that has none of its own; a cell with its own colour keeps it', () => {
        const html = `
          <table><tr style="background-color:#E3FCEF">
            <td><details><summary>Inherits the row</summary></details></td>
            <td data-highlight-colour="#FFEBE6"><details><summary>Keeps its own</summary></details></td>
          </tr></table>
        `;

        const out = preprocessConfluenceDom(html, NOOP_CTX);
        const cells = out.match(/<td[^>]*>/g) ?? [];
        expect(cells).toHaveLength(2);
        expect(cells[0]).toContain('sotai-bg-green');
        expect(cells[1]).toContain('sotai-bg-red');
      });

      it('a table with no colour anywhere gets no sotai-bg class (regression: matches the existing no-class-at-all assertion for a plain complex table)', () => {
        const html = '<table><tr><td class="confluenceTd"><details><summary>Plain</summary></details></td></tr></table>';
        const out = preprocessConfluenceDom(html, NOOP_CTX);
        expect(out).not.toContain('sotai-bg');
      });
    });


    describe('convertPageHtml: a simple table gets the sotai-table bg metadata line', () => {
      it('one coloured cell -> a metadata line directly above the table, exactly one blank line between', () => {
        const td = buildTurndownService();

        const html =
          '<table><tr><td>Name</td><td>Status</td></tr>' +
          '<tr><td data-highlight-colour="#FFFAE6">Alpha</td><td style="background-color:#E3FCEF">OK</td></tr></table>';

        const md = convertPageHtml(td, html, NOOP_CTX);

        expect(md).toContain('[//]: # (sotai-table: bg=A2:yellow,B2:green)');
        const lines = md.split('\n');
        const markerIdx = lines.findIndex((l) => l.includes('sotai-table: bg='));
        expect(markerIdx).toBeGreaterThanOrEqual(0);
        expect(lines[markerIdx + 1]).toBe(''); // exactly one blank line
        expect(lines[markerIdx + 2]).toMatch(/\|\s*Name\s*\|\s*Status\s*\|/); // table starts right after
        expect(md).not.toContain('¶SOTAI-TABLE-BG'); // marker never leaks
        expect(md).not.toContain('data-highlight-colour');
        expect(md).not.toContain('background-color');
      });

      it('no coloured cells -> no metadata line and no marker at all (regression: unchanged from pre-round-16b output)', () => {
        const td = buildTurndownService();
        const html = '<table><tr><td>Column A</td><td>Column B</td></tr><tr><td>Row1 A</td><td>Row1 B</td></tr></table>';
        const md = convertPageHtml(td, html, NOOP_CTX);
        expect(md).toMatch(/\|\s*Column A\s*\|\s*Column B\s*\|/);
        expect(md).toMatch(/\|\s*---\s*\|\s*---\s*\|/);
        expect(md).toMatch(/\|\s*Row1 A\s*\|\s*Row1 B\s*\|/);
        expect(md).not.toContain('sotai-table');
        expect(md).not.toContain('¶SOTAI');
        expect(md.split('\n')).toHaveLength(3); // exactly the 3 pipe-table lines -- nothing extra inserted
      });

      it("a header-row cell's colour survives ensureHeadingRow's td->th rewrite (the case that would silently lose colour if read AFTER it)", () => {
        const td = buildTurndownService();
        // Zero real <th> anywhere -- the "layout table" shape this file's own
        // round-16 module comment calls out as the routine real-world case.
        // Row 0's plain <td> gets rebuilt into a fresh, attribute-less <th> by
        // ensureHeadingRow, so this only passes if colour is read BEFORE that.
        const html = '<table><tr><td data-highlight-colour="#EAE6FF">Header</td></tr><tr><td>Body</td></tr></table>';
        const md = convertPageHtml(td, html, NOOP_CTX);
        expect(md).toContain('[//]: # (sotai-table: bg=A1:purple)');
      });

      it('multiple simple tables on the same page each get their own correctly-matched metadata line', () => {
        const td = buildTurndownService();

        const html = `
          <p>Intro.</p>
          <table><tr><td>H1</td></tr><tr><td data-highlight-colour="#FFFAE6">One</td></tr></table>
          <p>Between.</p>
          <table><tr><td>H2</td></tr><tr><td data-highlight-colour="#DEEBFF">Two</td></tr></table>
        `;

        const md = convertPageHtml(td, html, NOOP_CTX);
        expect(md).toContain('[//]: # (sotai-table: bg=A2:yellow)');
        expect(md).toContain('[//]: # (sotai-table: bg=A2:blue)');
        expect(md.indexOf('bg=A2:yellow')).toBeLessThan(md.indexOf('Two'));
        expect(md.indexOf('bg=A2:blue')).toBeGreaterThan(md.indexOf('One'));
      });
    });
}
