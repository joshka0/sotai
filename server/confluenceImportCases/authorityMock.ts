/**
 * A local Confluence-shaped server for the import authority tests: a page tree,
 * attachments with their downloads, a status override per attachment and per
 * attachment list, and a gate that holds one page's content fetch open.
 * It listens on 127.0.0.1 only.
 */
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';

export interface MockAttachment {
  title: string;
  mediaType?: string;
  /** The size the attachment list reports; omitted when undefined. */
  fileSize?: number;
  body?: Buffer;
  /** Status of the download; 200 when undefined. */
  status?: number;
}

export interface MockPage {
  id: string;
  title: string;
  html: string;
  parent?: string;
  children?: string[];
  attachments?: MockAttachment[];
  /** Status of the attachment list; 200 when undefined. */
  attachmentListStatus?: number;
}

export interface Gate { reached: Promise<void>; release: () => void }

export interface MockConfluence {
  /** `<origin>/wiki`. */
  base: string;
  pages: Map<string, MockPage>;
  /** Every request path, in arrival order. */
  requests: string[];
  pageUrl: (id: string) => string;
  /** Holds the next content fetch of `pageId` until `release` is called. */
  holdContent: (pageId: string) => Gate;
  close: () => Promise<void>;
}

export const downloadPath = (pageId: string, title: string) => `/download/attachments/${pageId}/${encodeURIComponent(title)}`;

export function startMockConfluence(tree: MockPage[]): Promise<MockConfluence> {
  const pages = new Map(tree.map((page) => [page.id, page]));
  const requests: string[] = [];
  const gates = new Map<string, { reached: () => void; released: Promise<void> }>();

  const json = (res: http.ServerResponse, status: number, body: unknown) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(body));
  };

  const server = http.createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? '/', 'http://internal');
      requests.push(url.pathname);
      const download = url.pathname.match(/^\/wiki\/download\/attachments\/([^/]+)\/(.+)$/);

      if (download) {
        const att = pages.get(download[1])?.attachments?.find((a) => a.title === decodeURIComponent(download[2]));

        if (!att || (att.status ?? 200) !== 200) return json(res, att?.status ?? 404, { message: 'mock: download refused' });
        res.setHeader('Content-Type', att.mediaType ?? 'application/octet-stream');

        return res.end(att.body ?? Buffer.alloc(0));
      }

      const content = url.pathname.match(/^\/wiki\/rest\/api\/content\/([^/]+)(\/child\/page|\/child\/attachment)?$/);
      const page = content ? pages.get(content[1]) : undefined;

      if (!content || !page) return json(res, 404, { message: `mock: no handler for ${url.pathname}` });

      if (content[2] === '/child/page') {
        const children = (page.children ?? []).map((id) => ({ id, title: pages.get(id)!.title }));

        return json(res, 200, { results: children, size: children.length });
      }

      if (content[2] === '/child/attachment') {
        if ((page.attachmentListStatus ?? 200) !== 200) return json(res, page.attachmentListStatus!, { message: 'mock: attachment list refused' });

        return json(res, 200, { results: (page.attachments ?? []).map((att) => ({
          title: att.title,
          metadata: { mediaType: att.mediaType ?? 'application/octet-stream' },
          extensions: att.fileSize === undefined ? {} : { fileSize: att.fileSize },
          _links: { download: downloadPath(page.id, att.title) },
        })) });
      }

      const gate = gates.get(page.id);

      if (gate) {
        gates.delete(page.id);
        gate.reached();
        await gate.released;
      }

      return json(res, 200, { id: page.id, title: page.title, ancestors: page.parent ? [{ id: page.parent }] : [], body: { export_view: { value: page.html } } });
    })();
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      resolve({
        base: `${origin}/wiki`,
        pages,
        requests,
        pageUrl: (id) => `${origin}/wiki/spaces/DOC/pages/${id}/Page`,
        holdContent: (pageId) => {
          let reached!: () => void;
          let release!: () => void;
          const gate: Gate = { reached: new Promise((r) => { reached = r; }), release: () => release() };
          gates.set(pageId, { reached, released: new Promise((r) => { release = r; }) });

          return gate;
        },
        close: () => new Promise((r) => { server.closeAllConnections(); server.close(() => r()); }),
      });
    });
  });
}
