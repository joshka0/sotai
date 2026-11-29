/**
 * Round 24 tests. The converter is a pure function, so the bulk of this file
 * runs offline against a SYNTHETIC whiteboard document written here — one
 * that deliberately contains every node type the prototype handles
 * (sticky / shape / text / connector+association / pathLabel / section /
 * smartLink / stamp), plus the two shapes that caused real bugs: a section
 * with ZEROED `geometry` whose real box lives in `legacyGeometry`, and a
 * connector whose endpoints must be recomputed from its anchors rather than
 * taken from the stale start/end in the export.
 *
 * No real board data lives in this repo: the real exports are not published
 * company content. The port itself was validated against them out-of-tree
 * (the produced scene is element-for-element identical to the Python
 * prototype's, same order, same appState) — what is pinned HERE is behaviour,
 * not one company's board.
 */
import { expect, it } from "vitest";
import { looksLikeWhiteboardUrl, parseWhiteboardUrl } from "../confluenceWhiteboard.js";
import { resolveImportTarget } from "../confluenceImport.js";






export function cases3_0():void {

  it('recognises a Cloud whiteboard URL and pulls out the site + numeric id', () => {
    const target = parseWhiteboardUrl('https://example-team.atlassian.net/wiki/spaces/DOCS/whiteboard/1000000006');
    expect(target).toEqual({
      siteBase: 'https://example-team.atlassian.net',
      hostname: 'example-team.atlassian.net',
      whiteboardId: '1000000006',
      sourceUrl: 'https://example-team.atlassian.net/wiki/spaces/DOCS/whiteboard/1000000006',
    });
  });


  it('recognises the short /wiki/whiteboard/<id> form, and one with a trailing query', () => {
    expect(parseWhiteboardUrl('https://example-team.atlassian.net/wiki/whiteboard/1234')!.whiteboardId).toBe('1234');
    expect(parseWhiteboardUrl('https://example-team.atlassian.net/wiki/spaces/DOCS/whiteboard/1234?atlOrigin=x')!.whiteboardId).toBe('1234');
  });


  it('an ordinary page URL is not a whiteboard at all (the normal page import path)', () => {
    expect(looksLikeWhiteboardUrl('https://example-team.atlassian.net/wiki/spaces/DOCS/pages/123/Title')).toBe(false);
    expect(parseWhiteboardUrl('https://example-team.atlassian.net/wiki/spaces/DOCS/pages/123/Title')).toBeNull();
    expect(resolveImportTarget('https://wiki.example.org/wiki/spaces/ENG/pages/1/X', { kind: 'pat', token: 't' })).toEqual({ kind: 'page' });
  });


  it('an ON-PREM whiteboard URL gets an explicit "Cloud only" error, not a silent fallback to the page importer', () => {
    expect(() => parseWhiteboardUrl('https://wiki.example.org/wiki/spaces/ENG/whiteboard/999')).toThrow(/Cloud/);
    expect(() => parseWhiteboardUrl('https://wiki.example.org/wiki/spaces/ENG/whiteboard/999')).toThrow(/wiki\.example\.org/);
  });


  it('a Cloud whiteboard with a PAT is rejected up front — Cloud wants email + API token', () => {
    const url = 'https://example-team.atlassian.net/wiki/spaces/DOCS/whiteboard/1000000006';
    expect(() => resolveImportTarget(url, { kind: 'pat', token: 't' })).toThrow(/email \+ API token/);
    expect(resolveImportTarget(url, { kind: 'basic', token: 't', email: 'a@b.c' })).toEqual({
      kind: 'whiteboard',
      target: expect.objectContaining({ whiteboardId: '1000000006' }),
    });
  });
}
