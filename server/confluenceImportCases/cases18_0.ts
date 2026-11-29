import { expect, it } from "vitest";
import { buildTurndownService, composePageBody, convertPageHtml } from "../confluenceImport.js";
import { NOOP_CTX } from './common0.js';







export function cases18_0():void {

  it('turns a pagetree macro into Sotai\'s own ::pagetree directive (26 pages of the reference space, previously silent)', () => {
    const html =
      '<p>Before.</p><div class="plugin_pagetree">\n<div class="plugin_pagetree_children_list"><div class="plugin_pagetree_children">\n</div></div>\n' +
      '<fieldset class="hidden"><input type="hidden" name="treePageId" value="1621655573"></fieldset></div><p>After.</p>';

    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).toBe('Before.\n\n::pagetree\n\nAfter.');
  });


  it('turns an iframe embed into a link to what it framed instead of dropping it', () => {
    const html = '<p><iframe src="https://www.figma.com/embed?url=x" title="Diagram"></iframe></p>';
    expect(convertPageHtml(buildTurndownService(), html, NOOP_CTX)).toBe('[Diagram](https://www.figma.com/embed?url=x)');
  });


  it('demotes body headings by one so composePageBody\'s title stays the only H1', () => {
    const html = '<h1>What widgets do competitors have?</h1><h2>Crisp</h2><h6>A detail</h6>';
    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).toBe('## What widgets do competitors have?\n\n### Crisp\n\n###### A detail');
    expect(composePageBody('Widget 2.0', md).match(/^# /gm)).toHaveLength(1);
  });


  it('leaves a body that already starts at H2 exactly where it is', () => {
    expect(convertPageHtml(buildTurndownService(), '<h2>Section</h2><h3>Subsection</h3>', NOOP_CTX)).toBe('## Section\n\n### Subsection');
  });


  it('renders Confluence\'s <li><p>text</p></li> as a tight list, not one padded with blank lines', () => {
    const html = '<ul><li><p>First</p></li><li><p>Second</p></li></ul>';
    expect(convertPageHtml(buildTurndownService(), html, NOOP_CTX)).toBe('-   First\n-   Second');
  });


  it('keeps a list item that really is two paragraphs as two paragraphs', () => {
    const html = '<ul><li><p>First paragraph</p><p>Second paragraph</p></li></ul>';
    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).toContain('First paragraph');
    expect(md).toContain('Second paragraph');
    expect(md).not.toBe('-   First paragraph Second paragraph');
  });
}
