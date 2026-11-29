import { describe, expect, it } from "vitest";
import { buildTurndownService, convertPageHtml, type PageConversionContext } from "../confluenceImport.js";
import { WORKFLOW_TABLE, expandMacro } from './fixture16.js';
import { NOOP_CTX } from './common0.js';




export function cases16_0():void {


  describe('the shape itself', () => {
    it('prints the tags verbatim and the body as markdown, one blank line on each side', () => {
      const md = convertPageHtml(buildTurndownService(), expandMacro('Workflows', '<p>Body <strong>text</strong>.</p>'), NOOP_CTX);
      // The blank lines are the whole point: CommonMark ends an HTML block at
      // the first of them, so what follows parses as markdown, and the bare
      // `</details>` line opens a second HTML block that closes the element.
      expect(md).toBe('<details><summary>Workflows</summary>\n\nBody **text**.\n\n</details>');
    });

    it('writes the same one-line opening fragment the editor\'s own /expand command does', () => {
      // web/src/editor/block-commands.ts `insertExpand`, and what
      // live-decorations.ts `parseDetailsOpen` reads back: `<details>` and the
      // whole `<summary>…</summary>` on the opening line, nothing else on it.
      const md = convertPageHtml(buildTurndownService(), expandMacro('Heading', '<p>body</p>'), NOOP_CTX);
      const [first, ...rest] = md.split('\n');
      expect(first).toBe('<details><summary>Heading</summary>');
      expect(rest[0]).toBe('');
      expect(rest[rest.length - 1]).toBe('</details>');
    });

    it('keeps `open` and any other attribute on the tag, and the summary\'s own escaping', () => {
      const md = convertPageHtml(buildTurndownService(), '<details open><summary>A &amp; B &lt;c&gt;</summary><p>body</p></details>', NOOP_CTX);
      expect(md).toBe('<details open=""><summary>A &amp; B &lt;c&gt;</summary>\n\nbody\n\n</details>');
    });

    it('an expand with nothing in it is still a well-formed pair of fragments', () => {
      const md = convertPageHtml(buildTurndownService(), expandMacro('Nothing', '<p>&nbsp;</p>'), NOOP_CTX);
      expect(md).toBe('<details><summary>Nothing</summary>\n\n</details>');
    });

    it('a stray <summary> with no <details> around it still keeps its own markup', () => {
      const md = convertPageHtml(buildTurndownService(), '<p>x</p><summary>orphan</summary>', NOOP_CTX);
      expect(md).toContain('<summary>orphan</summary>');
    });
  });


  describe('what this unblocks', () => {
    it('a simple table inside an expand is finally a pipe table (13 of them on page 2440233005 alone)', () => {
      const md = convertPageHtml(buildTurndownService(), expandMacro('General Pre-Sale Flow', WORKFLOW_TABLE), NOOP_CTX);
      expect(md).toContain('| **General PreSale** | **Demand Generation** |');
      expect(md).toContain('| --- | --- |');
      expect(md).toContain('| **BDM / Sales** | Builds the lead flow<br>Organizes Discovery |');
      expect(md).not.toContain('<table'); // nothing frozen, nothing left of the Confluence markup
      expect(md).not.toContain('confluenceTd');
      // Round 16b's background metadata rides along, one blank line above the
      // table, which is where readTableSource (web/src/markdown/
      // tableExtensions.ts) looks for it.
      expect(md).toMatch(/\[\/\/\]: # \(sotai-table: bg=A1:blue,B1:green\)\n\n\| \*\*General PreSale\*\*/);
    });

    it('links inside an expand are rewritten — the leak round 16 left open', () => {
      const ctx: PageConversionContext = {
        resolveLink: (href) => (href.includes('pageId=777') ? './target/index.md' : undefined),
        resolveImage: () => undefined,
      };

      const body =
        '<p><a href="https://wiki.example/wiki/pages/viewpage.action?pageId=777">Imported page</a>, ' +
        '<a href="https://docs.google.com/document/d/abc/edit">external</a>, ' +
        '<a class="confluence-userlink" href="/wiki/display/~jane@example.com">Jane</a></p>';

      const md = convertPageHtml(buildTurndownService(), expandMacro('Links', body), ctx);
      expect(md).toContain('[Imported page](./target/index.md)'); // rewritten to the imported page
      expect(md).toContain('[external](https://docs.google.com/document/d/abc/edit)'); // genuinely external, left alone
      expect(md).toContain('Jane'); // @mention reduced to the display name
      expect(md).not.toContain('display/~jane@example.com'); // …and the corporate address is gone
      expect(md).not.toContain('<a '); // NOTHING inside the block is raw HTML any more
    });

    it('images inside an expand are rewritten too (same rule, same reason)', () => {
      const ctx: PageConversionContext = {
        resolveLink: () => undefined,
        resolveImage: (src) => (src.includes('diagram.png') ? '/a/sha256/diagram.png' : undefined),
      };

      const body = '<p><img src="/wiki/download/attachments/1/diagram.png" alt="Diagram"/></p>';
      const md = convertPageHtml(buildTurndownService(), expandMacro('Picture', body), ctx);
      expect(md).toContain('![Diagram](/a/sha256/diagram.png)');
    });

    it('headings, lists and code inside an expand convert like anywhere else', () => {
      const body =
        '<h2>Head</h2><ul><li><p>one</p></li><li><p>two</p></li></ul>' +
        '<pre class="syntaxhighlighter-pre" data-syntaxhighlighter-params="brush: js">const x = 1;</pre>';

      const md = convertPageHtml(buildTurndownService(), expandMacro('Rich', body), NOOP_CTX);
      expect(md).toContain('## Head'); // a real heading, so it reaches the page outline
      expect(md).toContain('-   one');
      expect(md).toContain('```js\nconst x = 1;\n```');
    });
  });


  describe('what deliberately did NOT change', () => {
    it('a table too complex for pipes still comes out as clean HTML, on its own line inside the block', () => {
      const body = '<table><tbody><tr><td><table><tr><td>nested</td></tr></table></td><td>x</td></tr></tbody></table>';
      const md = convertPageHtml(buildTurndownService(), expandMacro('Complex', body), NOOP_CTX);
      expect(md).toMatch(/<details><summary>Complex<\/summary>\n\n<table>/);
      expect(md).toMatch(/<\/table>\n\n<\/details>/);
      expect(md).toContain('<td>nested</td>'); // the nesting a pipe table cannot express is preserved
    });

    it('an expand inside a TABLE CELL is still frozen verbatim with its table', () => {
      // COMPLEX_CELL_TAGS has DETAILS, so the cell's table takes the raw-HTML
      // branch and `sotai-raw-table` prints its outerHTML — the details never
      // gets a rule of its own. Unchanged by round 28b, and it has to be:
      // half a `<details>` inside a table cell would be neither.
      const cell = expandMacro('In cell', '<p>body</p>');
      const md = convertPageHtml(buildTurndownService(), `<table><tbody><tr><td>${cell}</td><td>plain</td></tr></tbody></table>`, NOOP_CTX);
      expect(md).toContain('<td><details><summary>In cell</summary><p>body</p></details></td>');
      expect(md).not.toContain('\n\n<details>');
    });

    it('nested expands still nest, outer body and all', () => {
      const inner = expandMacro('Inner', `<p>Inner body.</p>${WORKFLOW_TABLE}`, 2);
      const md = convertPageHtml(buildTurndownService(), `<p>Before.</p>${expandMacro('Outer', `<p>Outer body.</p>${inner}`)}<p>After.</p>`, NOOP_CTX);
      expect(md).toMatch(/Before\.\n\n<details><summary>Outer<\/summary>\n\nOuter body\.\n\n<details><summary>Inner<\/summary>/);
      expect(md).toMatch(/<\/details>\n\n<\/details>\n\nAfter\./); // inner closes, then outer
      expect((md.match(/<details>/g) ?? []).length).toBe(2);
      expect((md.match(/<\/details>/g) ?? []).length).toBe(2);
    });
  });
}
