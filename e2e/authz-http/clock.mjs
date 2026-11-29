// Gate clock for the server under test. Loaded with `node --import`.
//
// The contract makes the server's process clock the kernel's `now` (INTENT
// rule 50). The gate must ask questions at exact kernel times, for example
// one second before and at a share link's expiry. This preload replaces
// `Date.now()` and `new Date()` with the real clock plus an offset, and
// listens on 127.0.0.1:$AUTHZ_HTTP_GATE_CLOCK_PORT for `PUT /clock` with
// `{"now": <ms since epoch>}`. The clock keeps running from the set time.
// The server code is unchanged.

import http from 'node:http';

const RealDate = Date;

let offset = 0;

const now = () => RealDate.now() + offset;

function GateDate(...args) {
  if (!new.target) return new RealDate(now()).toString();

  return args.length === 0 ? new RealDate(now()) : new RealDate(...args);
}

GateDate.prototype = RealDate.prototype;

GateDate.now = now;

GateDate.parse = RealDate.parse;

GateDate.UTC = RealDate.UTC;

Object.defineProperty(GateDate, Symbol.hasInstance, { value: (value) => value instanceof RealDate });

globalThis.Date = GateDate;

const port = Number(process.env.AUTHZ_HTTP_GATE_CLOCK_PORT);

if (!Number.isInteger(port) || port <= 0) throw new Error('AUTHZ_HTTP_GATE_CLOCK_PORT is not set');

const control = http.createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    if (req.method !== 'PUT' || req.url !== '/clock') return res.writeHead(404).end();
    const at = Number(JSON.parse(body || '{}').now);

    if (!Number.isSafeInteger(at)) return res.writeHead(400).end();
    offset = at - RealDate.now();
    res.writeHead(204).end();
  });
});

control.listen(port, '127.0.0.1');

control.unref();
