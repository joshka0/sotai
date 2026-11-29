import { describe, expect, it } from "vitest";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";
import { buildTurndownService, convertPageHtml } from "../confluenceImport.js";
import { WORKFLOW_TABLE, expandMacro } from './fixture16.js';
import { NOOP_CTX } from './common0.js';


export function cases16_1():void {


  /**
   * Round 17's IRON RULE for the new shape. `allowDangerousHtml` is the one
   * difference from plainGfm() in web/src/markdown/tableExtensions.test.ts, and
   * it has to be: without it remark-rehype DROPS every html node, so the
   * `<details>` would not be in the output to assert about. Everything else is
   * the same plugin-free chain — no rehype-raw, none of Sotai's own passes.
   */
  describe('GFM compatibility gate (round 17 iron rule)', () => {
    const plainGfmRaw = (markdown: string): string =>
      String(
        unified()
          .use(remarkParse)
          .use(remarkGfm)
          .use(remarkRehype, { allowDangerousHtml: true })
          .use(rehypeStringify, { allowDangerousHtml: true })
          .processSync(markdown),
      );

    const md = convertPageHtml(buildTurndownService(), `${expandMacro('General Pre-Sale Flow', WORKFLOW_TABLE)}<p>after</p>`, NOOP_CTX);
    const html = plainGfmRaw(md);

    it('is still ONE <details>, opened and closed', () => {
      expect((html.match(/<details[ >]/g) ?? []).length).toBe(1);
      expect((html.match(/<\/details>/g) ?? []).length).toBe(1);
      expect(html).toContain('<summary>General Pre-Sale Flow</summary>');
    });

    it('the table inside it is a real table to a renderer that knows none of our extensions', () => {
      const inside = html.slice(html.indexOf('<details'), html.indexOf('</details>'));
      expect((inside.match(/<table>/g) ?? []).length).toBe(1);
      expect((inside.match(/<tr>/g) ?? []).length).toBe(2); // header + one body row
      expect(inside).toContain('<th>');
      expect(inside).toContain('Builds the lead flow');
      expect(inside).not.toContain('[//]'); // the metadata line stays invisible
      expect(inside).not.toContain('¶');
    });

    it('does not eat what follows the block', () => {
      expect(html).toContain('<p>after</p>');
      expect(html.indexOf('<p>after</p>')).toBeGreaterThan(html.indexOf('</details>'));
    });
  });
}
