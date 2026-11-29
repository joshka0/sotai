import * as http from "node:http";
import * as zlib from "node:zlib";
import type { AddressInfo } from "node:net";
import { type ExcalidrawElement, type ExcalidrawScene } from "../confluenceWhiteboard.js";


/** `child.position === host.position - host.size/2 + offset`, the export's own rule. */
export function expectedChildTopLeft(
  host: { position: { x: number; y: number }; size: { x: number; y: number } },
  offset: { x: number; y: number },
  childSize: { x: number; y: number },
): { x: number; y: number } {
  return {
    x: host.position.x - host.size.x / 2 + offset.x - childSize.x / 2,
    y: host.position.y - host.size.y / 2 + offset.y - childSize.y / 2,
  };
}


export function byId(scene: ExcalidrawScene): Map<string, ExcalidrawElement> {
  return new Map(scene.elements.map((e) => [e.id, e]));
}


/** Re-encodes a (deliberately corrupted) scene the same way the module does. */
export function encodeSceneForTest(scene: ExcalidrawScene): string {
  const deflated = zlib.deflateSync(Buffer.from(JSON.stringify(scene), 'utf8'));
  const wrapper = JSON.stringify({ version: '1', encoding: 'bstring', compressed: true, encoded: deflated.toString('latin1') });

  return Buffer.from(wrapper, 'latin1').toString('base64');
}


// ---------------------------------------------------------------------------
// Network path -- a real local mock server, same pattern as the page
// importer's own happy-path test in confluenceImport.test.ts.
// ---------------------------------------------------------------------------

export interface MockWhiteboardServer {
  base: string;
  server: http.Server;
  authHeaders: string[];
  graphqlOperations: string[];
}


export function startMockWhiteboardSite(boardId: string, title: string, doc: unknown, opts: { representation?: string } = {}): Promise<MockWhiteboardServer> {
  return new Promise((resolve) => {
    const authHeaders: string[] = [];
    const graphqlOperations: string[] = [];

    const server = http.createServer((req, res) => {
      authHeaders.push(req.headers.authorization ?? '');
      const url = new URL(req.url ?? '/', 'http://internal');
      res.setHeader('Content-Type', 'application/json');

      if (url.pathname === `/wiki/api/v2/whiteboards/${boardId}`) {
        res.end(JSON.stringify({ id: boardId, title, parentId: '555', parentType: 'page', spaceId: '77', position: 3 }));

        return;
      }

      if (url.pathname === '/gateway/api/graphql') {
        let raw = '';
        req.on('data', (c) => {
          raw += c;
        });
        req.on('end', () => {
          const body = JSON.parse(raw || '{}') as { query?: string; variables?: Record<string, unknown> };
          graphqlOperations.push(body.query ?? '');

          if ((body.query ?? '').includes('tenantContexts')) {
            res.end(JSON.stringify({ data: { tenantContexts: [{ cloudId: 'cloud-id-abc' }] } }));

            return;
          }

          res.end(
            JSON.stringify({
              data: {
                confluence: {
                  whiteboard: {
                    title,
                    body: { whiteboardDocFormat: { representation: opts.representation ?? 'WHITEBOARD_DOC_FORMAT', value: JSON.stringify(doc) } },
                  },
                },
              },
            }),
          );
        });

        return;
      }

      res.statusCode = 404;
      res.end(JSON.stringify({ message: `mock: no handler for ${url.pathname}` }));
    });

    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({ base: `http://127.0.0.1:${port}`, server, authHeaders, graphqlOperations });
    });
  });
}

