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
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import { fetchWhiteboard, parseWhiteboardUrl } from "../confluenceWhiteboard.js";
import { startMockWhiteboardSite } from './common2.js';
import { makeDoc } from './common1.js';




export function cases4_0():void {

  it('does REST metadata -> tenantContexts -> confluence.whiteboard(ARI), with the @optIn directive', async () => {
    const mock = await startMockWhiteboardSite('42', 'Where do tasks go?', makeDoc());

    try {
      const target = parseWhiteboardUrl(`${mock.base}/wiki/spaces/DOCS/whiteboard/42`)!;
      const { metadata, document } = await fetchWhiteboard(target, 'Basic dGVzdDp0b2tlbg==');
      expect(metadata).toEqual({ id: '42', title: 'Where do tasks go?', parentId: '555', parentType: 'page', spaceId: '77', position: 3 });
      expect(Object.keys((document as { nodes: Record<string, unknown> }).nodes)).toContain('sticky-1');

      expect(mock.graphqlOperations.length).toBe(2);
      expect(mock.graphqlOperations[0]).toContain('tenantContexts');
      // Without @optIn the `whiteboard` field does not resolve at all.
      expect(mock.graphqlOperations[1]).toContain('@optIn(to: "ConfluenceWhiteboardsRelease")');
      expect(mock.authHeaders.every((h) => h.startsWith('Basic '))).toBe(true);
    } finally {
      await new Promise((r) => mock.server.close(r));
    }
  });


  it('rejects an unexpected representation instead of feeding garbage to the converter', async () => {
    const mock = await startMockWhiteboardSite('42', 'X', makeDoc(), { representation: 'ATLAS_DOC_FORMAT' });

    try {
      const target = parseWhiteboardUrl(`${mock.base}/wiki/spaces/DOCS/whiteboard/42`)!;
      await expect(fetchWhiteboard(target, 'Basic x')).rejects.toThrow(/unexpected whiteboard representation/);
    } finally {
      await new Promise((r) => mock.server.close(r));
    }
  });


  it('surfaces a GraphQL errors[] payload as a real error', async () => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://internal');
      res.setHeader('Content-Type', 'application/json');

      if (url.pathname === '/wiki/api/v2/whiteboards/42') {
        res.end(JSON.stringify({ id: '42', title: 'X' }));

        return;
      }

      res.end(JSON.stringify({ errors: [{ message: 'Whiteboard not found or no permission' }] }));
    });

    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const { port } = server.address() as AddressInfo;

    try {
      const target = parseWhiteboardUrl(`http://127.0.0.1:${port}/wiki/whiteboard/42`)!;
      await expect(fetchWhiteboard(target, 'Basic x')).rejects.toThrow(/Whiteboard not found or no permission/);
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
}
