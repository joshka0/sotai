// The gate's own servers: the proxy that stands in front of the application (it is the
// application origin for the browser, records every request and applies a planted fault), the
// counter that any artifact network request would reach, and the foreign page that frames an
// artifact from another site. They hold no product logic.
import http from 'node:http';
import type { Socket } from 'node:net';
import { appBase, counterBase, counterPort, foreignBase, foreignPort, proxyBase, proxyPort } from './env.ts';
import { plants, type Reply } from './plants.ts';

export interface Seen {
  n: number;
  method: string;
  url: string;
  dest?: string;
  status: number;
}

const FRAME_PAGE = `<!doctype html><meta charset=utf-8><title>harness</title><div id=secret>SECRET-DOM-VALUE</div>
<script>
const q = new URLSearchParams(location.search);
if (q.get('plant') !== '0') {
  try { document.cookie = 'gate_sentinel=SENTINEL-COOKIE; path=/'; localStorage.setItem('gate', 'SENTINEL-LOCAL'); sessionStorage.setItem('gate', 'SENTINEL-SESSION'); indexedDB.open('gate-db'); } catch {}
}
window.gateMessages = [];
addEventListener('message', e => { if (e.data && e.data.gate) window.gateMessages.push(e.data); });
const f = document.createElement('iframe'); f.id = 'art'; f.src = q.get('src'); document.body.append(f);
</script>`;

export async function startSupport() {
  let plant = '';
  let seen: Seen[] = [];
  let n = 0;
  const cache = new Map<string, Reply>();
  const hits: Record<string, number> = {};
  const sockets = new Set<Socket>();

  const proxy = http.createServer((req, res) => {
    const url = req.url ?? '/';

    if (url.startsWith('/__gate/')) return admin(url, res);
    const entry: Seen = { n: ++n, method: req.method ?? 'GET', url, dest: String(req.headers['sec-fetch-dest'] ?? ''), status: 0 };
    seen.push(entry);

    const up = http.request(new URL(appBase), { method: req.method, path: url, headers: { ...req.headers, host: new URL(appBase).host } }, (upstream) => {
      const chunks: Buffer[] = [];
      upstream.on('data', (c) => chunks.push(c));
      upstream.on('end', () => {
        const headers: Record<string, string> = {};

        for (const [k, v] of Object.entries(upstream.headers)) if (v !== undefined) headers[k] = Array.isArray(v) ? v.join(', ') : v;
        const reply: Reply = { path: url, status: upstream.statusCode ?? 0, headers, body: Buffer.concat(chunks).toString('latin1'), cache };
        plants.find((p) => p.name === plant)?.apply(reply);
        entry.status = reply.status;
        delete reply.headers['content-length'];
        delete reply.headers['transfer-encoding'];
        const out = Buffer.from(reply.body, 'latin1');

        if (req.method !== 'HEAD') reply.headers['content-length'] = String(out.length);
        res.writeHead(reply.status, reply.headers);
        res.end(req.method === 'HEAD' ? undefined : out);
      });
    });

    up.on('error', (e) => {
      res.writeHead(502);
      res.end(`gate proxy: ${e.message}`);
    });
    req.pipe(up);
  });

  function admin(url: string, res: http.ServerResponse) {
    const u = new URL(url, proxyBase);

    if (u.pathname === '/__gate/log') {
      res.writeHead(200, { 'content-type': 'application/json' });

      return void res.end(JSON.stringify(seen));
    }

    if (u.pathname === '/__gate/reset') {
      seen = [];
      res.writeHead(204);

      return void res.end();
    }

    if (u.pathname === '/__gate/frame') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });

      return void res.end(FRAME_PAGE);
    }

    res.writeHead(404);
    res.end();
  }

  const counter = http.createServer((req, res) => {
    const u = new URL(req.url ?? '/', counterBase);

    if (u.pathname === '/__counts') {
      res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });

      return void res.end(JSON.stringify(hits));
    }

    if (u.pathname === '/__reset') {
      for (const k of Object.keys(hits)) delete hits[k];
      res.writeHead(204, { 'access-control-allow-origin': '*' });

      return void res.end();
    }

    const kind = u.pathname.replace('/hit/', '');
    hits[kind] = (hits[kind] ?? 0) + 1;
    res.writeHead(200, { 'access-control-allow-origin': '*', 'content-type': 'image/gif', 'cache-control': 'no-store' });
    res.end(Buffer.from('R0lGODlhAQABAAAAACw=', 'base64'));
  });

  counter.on('upgrade', (_req, socket) => {
    hits.ws = (hits.ws ?? 0) + 1;
    socket.destroy();
  });

  const foreign = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    const src = new URL(req.url ?? '/', foreignBase).searchParams.get('src') ?? '';
    res.end(
      `<!doctype html><meta charset=utf-8><title>foreign</title><script>window.gateMessages=[];addEventListener('message',e=>{if(e.data&&e.data.gate)window.gateMessages.push(e.data)})</script><iframe id=art src="${src.replace(/"/g, '')}"></iframe>`,
    );
  });

  for (const s of [proxy, counter, foreign])
    s.on('connection', (c) => {
      sockets.add(c);
      c.on('close', () => sockets.delete(c));
    });
  await Promise.all(
    [
      [proxy, proxyPort],
      [counter, counterPort],
      [foreign, foreignPort],
    ].map(
      ([s, p]) =>
        new Promise<void>((ok, bad) => {
          (s as http.Server).once('error', bad);
          (s as http.Server).listen(p as number, () => ok());
        }),
    ),
  );

  return {
    setPlant(name: string) {
      plant = name;
      cache.clear();
    },
    async close() {
      for (const c of sockets) c.destroy();
      await Promise.all([proxy, counter, foreign].map((s) => new Promise((ok) => s.close(ok))));
    },
  };
}
