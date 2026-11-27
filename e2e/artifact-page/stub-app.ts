// Self-check target. A tiny server that answers the documented interface
// (docs/adr/0045-html-artifacts-interface.md) so that the gate and its planted faults can run
// before, and apart from, the product. It is not product code and proves nothing about the
// product; the gate's verdict on the product comes from `--target=app`.
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { proxyBase, stubPort } from './env.ts';

const POLICY = (origin: string) =>
  [
    "default-src 'none'",
    "script-src 'unsafe-inline' data: blob:",
    "style-src 'unsafe-inline' data: blob:",
    'img-src data: blob:',
    'media-src data: blob:',
    'font-src data: blob:',
    "connect-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
    'frame-src about: data: blob:',
    `frame-ancestors ${origin}`,
    'sandbox allow-scripts',
  ].join('; ');

const ARTIFACT_HEADERS = (origin: string) => ({
  'content-security-policy': POLICY(origin),
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'cross-origin',
  'cache-control': 'no-store',
});

interface Artifact {
  html: string;
  space: string;
  readers: Set<string>;
}

export function startStub() {
  const sessions = new Map<string, string>();
  const artifacts = new Map<string, Artifact>();

  const body = (req: http.IncomingMessage) =>
    new Promise<any>((ok) => {
      let s = '';
      req.on('data', (c) => (s += c));
      req.on('end', () => ok(s ? JSON.parse(s) : {}));
    });

  const who = (req: http.IncomingMessage) => /(?:^|; )sid=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url ?? '/', 'http://stub');

    const send = (status: number, headers: Record<string, string>, text = '') => {
      res.writeHead(status, headers);
      res.end(req.method === 'HEAD' ? undefined : text);
    };

    if (u.pathname === '/__stub/fixture') {
      const { html } = await body(req);

      const mk = () => {
        const sid = randomUUID();
        sessions.set(sid, sid);

        return sid;
      };

      const [owner, reader, stranger] = [mk(), mk(), mk()];

      const id = randomUUID(),
        space = randomUUID();

      artifacts.set(id, { html, space, readers: new Set([owner, reader]) });

      return send(200, { 'content-type': 'application/json' }, JSON.stringify({ owner, reader, stranger, id, space }));
    }

    if (u.pathname === '/__stub/revoke') {
      const { id, sid } = await body(req);
      artifacts.get(id)?.readers.delete(sid);

      return send(204, {});
    }

    // The ordinary content-addressed route (ADR 0007). An artifact is never written to its store.
    if (/^\/a\/[0-9a-f]{64}\/[^/]+$/.test(u.pathname)) return send(404, { 'content-type': 'text/plain', 'x-content-type-options': 'nosniff' }, 'not found');

    if (u.pathname.startsWith('/a/')) {
      const a = artifacts.get(u.pathname.slice(3));
      const sid = who(req);
      const h = ARTIFACT_HEADERS(proxyBase);

      if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, { ...h, allow: 'GET, HEAD' });

      if (!a || !sid || !a.readers.has(sid)) return send(404, { ...h, 'content-type': 'text/plain' }, 'not found');

      return send(200, { ...h, 'content-type': 'text/html; charset=utf-8' }, a.html);
    }

    if (u.pathname === '/api/auth/get-session') return send(200, { 'content-type': 'application/json' }, JSON.stringify({ user: { id: who(req) ?? null } }));
    const page = /^\/s\/([^/]+)\/p\/([^/]+)$/.exec(u.pathname);

    const shell = (inner: string) =>
      send(
        200,
        { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "frame-ancestors 'self'" },
        `<!doctype html><html><head><meta charset=utf-8><title>stub</title></head><body>${inner}</body></html>`,
      );

    if (page)
      return shell(
        `<p>Sandboxed content, last edited by the owner</p><button>Stop</button><iframe sandbox="allow-scripts" allow="" referrerpolicy="no-referrer" src="/a/${page[2]}"></iframe>`,
      );

    return shell('<ul><li><a href="/s/x/p/y">An artifact</a></li></ul>');
  });

  return new Promise<http.Server>((ok) => server.listen(stubPort, '127.0.0.1', () => ok(server)));
}
