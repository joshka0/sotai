import { describe, expect, it } from "vitest";
import { applyStorageRepairs, buildTurndownService, convertPageHtml, extractJiraIssueKeys } from "../confluenceImport.js";
import { EMOTICON_EXPORT_HTML, EMOTICON_STORAGE_XML, JIRA_EXPORT_HTML, JIRA_STORAGE_XML, NOOP_CTX } from './common0.js';



export function cases10_0():void {

  describe('jira macros (245 pages of the reference space)', () => {
    it('extracts every issue key from the storage source, in document order', () => {
      expect(extractJiraIssueKeys(JIRA_STORAGE_XML)).toEqual(['PROJ-37']);
      expect(extractJiraIssueKeys(JIRA_STORAGE_XML + JIRA_STORAGE_XML.replace('PROJ-37', 'DEMO-1243'))).toEqual(['PROJ-37', 'DEMO-1243']);
      expect(extractJiraIssueKeys('<p>no macros here</p>')).toEqual([]);
    });

    it('replaces the rendered error sentence with the issue key the author actually wrote', () => {
      const md = convertPageHtml(buildTurndownService(), JIRA_EXPORT_HTML, { ...NOOP_CTX, storageXml: JIRA_STORAGE_XML });
      expect(md).not.toContain('Unable to render Jira issues macro');
      expect(md).toContain('multi-scenario widget PROJ-37'); // and not glued onto the last word
    });

    it('links the key when the caller knows where this instance\'s Jira lives', () => {
      const md = convertPageHtml(buildTurndownService(), JIRA_EXPORT_HTML, {
        ...NOOP_CTX,
        storageXml: JIRA_STORAGE_XML,
        jiraBrowseUrl: (key) => `https://jira.example.com/browse/${key}`,
      });

      expect(md).toContain('[PROJ-37](https://jira.example.com/browse/PROJ-37)');
    });

    it('drops the error sentence rather than guessing when the macro/error counts disagree', () => {
      // Two error spans, one macro: the Nth-span-is-the-Nth-macro pairing this
      // relies on cannot hold, so nothing is paired — but the error text still
      // must not survive into the page.
      const md = convertPageHtml(buildTurndownService(), JIRA_EXPORT_HTML + JIRA_EXPORT_HTML, { ...NOOP_CTX, storageXml: JIRA_STORAGE_XML });
      expect(md).not.toContain('Unable to render Jira issues macro');
      expect(md).not.toContain('PROJ-37');
    });

    it('leaves the HTML untouched when no storage was fetched at all', () => {
      expect(applyStorageRepairs(JIRA_EXPORT_HTML, '')).toBe(JIRA_EXPORT_HTML);
    });
  });


  describe('classic <ac:emoticon> the on-prem renderer drops (>300 pages of the reference space)', () => {
    it('puts an atlassian-* emoticon back exactly where its author wrote it', () => {
      const md = convertPageHtml(buildTurndownService(), EMOTICON_EXPORT_HTML, { ...NOOP_CTX, storageXml: EMOTICON_STORAGE_XML });
      expect(md).toBe('**⚠️ Problems the team sees (and proposed solutions)**');
    });

    it('places each of several emoticons against its own anchor text, in order', () => {
      const exportHtml = '<ul><li>First list item</li><li>Second list item</li><li>Third list item</li></ul>';

      const storageXml =
        '<ul><li><ac:emoticon ac:name="tick" ac:emoji-id="atlassian-check_mark" />First list item</li>' +
        '<li><ac:emoticon ac:name="cross" ac:emoji-id="atlassian-cross_mark" />Second list item</li>' +
        '<li><ac:emoticon ac:name="question" ac:emoji-id="atlassian-question_mark" />Third list item</li></ul>';

      const md = convertPageHtml(buildTurndownService(), exportHtml, { ...NOOP_CTX, storageXml });
      expect(md).toContain('-   ✅ First list item');
      expect(md).toContain('-   ❌ Second list item');
      expect(md).toContain('-   ❓ Third list item');
    });

    it('never duplicates an emoticon the renderer DID emit (unicode codepoint ids)', () => {
      // 1651081222's own shape: ac:emoji-id="2b50" renders as an <img>, so the
      // storage pass must leave it alone. Measured across the ten fixtures:
      // unicode-id emoticons in storage == <img class="emoticon"> in export, on
      // every page.
      const exportHtml = '<p>Rating <img class="emoticon emoticon-2b50" data-emoji-id="2b50" alt="star" src="/x.png"/> high</p>';
      const storageXml = '<p>Rating <ac:emoticon ac:name="blue-star" ac:emoji-id="2b50" /> high</p>';
      const md = convertPageHtml(buildTurndownService(), exportHtml, { ...NOOP_CTX, storageXml });
      expect(md).toBe('Rating ⭐ high');
    });

    it('skips an emoticon whose surrounding text is nowhere in the render, rather than misplacing it', () => {
      const md = convertPageHtml(buildTurndownService(), '<p>A completely different text</p>', {
        ...NOOP_CTX,
        storageXml: EMOTICON_STORAGE_XML,
      });

      expect(md).toBe('A completely different text');
    });
  });
}
