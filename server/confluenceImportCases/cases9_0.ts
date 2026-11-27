import { expect, it } from "vitest";
import { extractConfluenceContentId } from "../confluenceImport.js";


export function cases9_0():void {

  it('handles pages, edit-v2, folder, whiteboard, database and viewpage forms', () => {
    expect(extractConfluenceContentId('https://x.atlassian.net/wiki/spaces/DOCS/pages/123/T?atlOrigin=abc')).toEqual({ id: '123', kind: 'page' });
    expect(extractConfluenceContentId('https://x.atlassian.net/wiki/spaces/DOCS/pages/edit-v2/456')).toEqual({ id: '456', kind: 'page' });
    expect(extractConfluenceContentId('https://x.atlassian.net/wiki/spaces/DOCS/folder/789?a=1')).toEqual({ id: '789', kind: 'folder' });
    expect(extractConfluenceContentId('https://x.atlassian.net/wiki/spaces/DOCS/whiteboard/321?atl_f=PAGETREE')).toEqual({ id: '321', kind: 'whiteboard' });
    expect(extractConfluenceContentId('https://x.atlassian.net/wiki/spaces/DOCS/database/654')).toEqual({ id: '654', kind: 'database' });
    expect(extractConfluenceContentId('https://tracker.example/wiki/pages/viewpage.action?pageId=999&x=1')).toEqual({ id: '999', kind: 'page' });
    expect(extractConfluenceContentId('https://x.atlassian.net/wiki/spaces/DOCS/overview')).toBeNull();
  });
}
