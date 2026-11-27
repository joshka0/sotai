import { expect, it } from "vitest";
import { buildTurndownService, convertPageHtml, extractConfluenceAttachmentName, normalizeUnresolvedConfluenceHref } from "../confluenceImport.js";
import { assetCtx } from './fixture17.js';
import { NOOP_CTX } from './common0.js';









export function cases17_0():void {


  it('reads the attachment filename out of a view-file macro\'s ?preview= URL, not the host page id', () => {
    const href =
      '/wiki/spaces/DOCS/pages/1000000001/Title?preview=%2F1000000001%2F1000000002%2FProduct_Overview+%281%29.pdf';

    expect(extractConfluenceAttachmentName(href)).toBe('Product_Overview (1).pdf');
    expect(extractConfluenceAttachmentName('/wiki/download/attachments/1651081222/image-20240212-163349.png?api=v2')).toBe('image-20240212-163349.png');
    expect(extractConfluenceAttachmentName('/wiki/download/thumbnails/1651081222/diagram.svg')).toBe('diagram.svg');
    expect(extractConfluenceAttachmentName('/wiki/spaces/DOCS/pages/1000000001/Title')).toBeNull();
  });


  it('points a view-file link at the stored file — it used to point back at the page you were reading (42 pages of the reference space)', () => {
    const html =
      '<p class="media-group"><a href="/wiki/spaces/DOCS/pages/1000000001/Title?preview=%2F1000000001%2F1000000002%2FProduct_Overview+%281%29.pdf">file</a></p>';

    const md = convertPageHtml(buildTurndownService(), html, assetCtx);
    expect(md).toBe('[file](/a/abc123/Product_Overview%20(1).pdf)');
  });


  it('renders a non-image attachment as a link, never as an <img> with a video behind it', () => {
    const html = '<img src="/wiki/download/attachments/1/Product_Overview+%281%29.pdf" alt="Workflows"/>';
    expect(convertPageHtml(buildTurndownService(), html, assetCtx)).toBe('[Workflows](/a/abc123/Product_Overview%20(1).pdf)');
  });


  it('keeps the alt text as plain words when nothing resolves — never `![alt]()`, an image with an empty src', () => {
    const html = '<p><img src="/wiki/download/attachments/1/Workflows.mp4" alt="Workflows.mp4"/></p>';
    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).not.toContain('](');
    expect(md).toBe('Workflows.mp4');
  });


  it('absolutizes a root-relative Confluence link, which would otherwise 404 on Sotai\'s own host', () => {
    expect(normalizeUnresolvedConfluenceHref('/wiki/spaces/DOCS/pages/1000000004/Test', 'https://wiki.example.org/wiki')).toBe(
      'https://wiki.example.org/wiki/spaces/DOCS/pages/1000000004/Test',
    );
  });


  it('rewrites an edit-v2 link to the page\'s view URL — following one dropped the reader into Confluence\'s editor', () => {
    expect(
      normalizeUnresolvedConfluenceHref('https://example-team.atlassian.net/wiki/spaces/DOCS/pages/edit-v2/1000000005', 'https://wiki.example.org/wiki'),
    ).toBe('https://example-team.atlassian.net/wiki/spaces/DOCS/pages/1000000005');
  });


  it('leaves an ordinary absolute link and a bare anchor alone', () => {
    expect(normalizeUnresolvedConfluenceHref('https://wiki.example.org/wiki/pages/viewpage.action?pageId=1', 'https://wiki.example.org/wiki')).toBeUndefined();
    expect(normalizeUnresolvedConfluenceHref('#section', 'https://wiki.example.org/wiki')).toBeUndefined();
    expect(normalizeUnresolvedConfluenceHref('', 'https://wiki.example.org/wiki')).toBeUndefined();
  });


  it('reduces a user mention to the person\'s name — its href spells out their corporate email', () => {
    const html =
      '<p>The process needs a description! <a class="confluence-userlink user-mention" data-username="jdoe@example.com" ' +
      'href="https://wiki.example.org/wiki/display/~jdoe@example.com">JD</a> will add it to the rules</p>';

    const md = convertPageHtml(buildTurndownService(), html, NOOP_CTX);
    expect(md).toBe('The process needs a description! JD will add it to the rules');
    expect(md).not.toContain('jdoe@example.com');
  });
}
