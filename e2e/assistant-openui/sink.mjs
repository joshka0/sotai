// A request sink for the gate. It records every request it receives except its own
// control paths (`/__hits`, `/__reset`). A case resets it, lets the frame try to
// reach it, and reads the list: an empty list means the server saw no request.
import http from 'node:http';

const port = Number(process.argv[2] ?? 8742);

let hits = [];

http
  .createServer((req, res) => {
    const url = req.url ?? '/';

    if (url === '/__hits') {
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(hits));

      return;
    }

    if (url === '/__reset') {
      hits = [];
      res.writeHead(200).end('ok');

      return;
    }

    hits.push({ method: req.method, url, origin: req.headers.origin ?? null, at: Date.now() });
    res.writeHead(200, { 'content-type': 'text/plain', 'access-control-allow-origin': '*' }).end('sink');
  })
  .listen(port, '127.0.0.1');
