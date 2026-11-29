import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import { WebSocketServer } from 'ws';
import * as Y from 'yjs';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import * as sync from 'y-protocols/sync';
import { resolve } from 'node:path';
// Run with tsx so this uses the production frame permission predicate.
import { isReadOnlySafeFrame, isSyncStep1Frame } from '../../server/content/collabFrames.ts';

const serverDoc = new Y.Doc();
serverDoc.getText('content').insert(0, '# Page\n');
const initial = Array.from(Y.encodeStateAsUpdate(serverDoc));
const writable = process.argv.includes('--writable');
const frames = { accepted: 0, dropped: 0, probes: 0 };
const vite = await createServer({
  configFile: false, root: process.cwd(), cacheDir: '.cache/state-machine-spike-vite',
  resolve: { alias: { '@shared': resolve('shared') } },
  optimizeDeps: { entries: ['e2e/state-machines/ef01-browser.ts'] },
  server: { host: '127.0.0.1', port: 0 },
});
vite.middlewares.use('/__ef01', (_req, res) => { res.setHeader('content-type', 'text/html'); res.end('<!doctype html><title>EF01 regression</title>'); });
const sockets = new WebSocketServer({ noServer: true });
// The signed-in user the browser fixture installs (ef01*-browser.ts FIXTURE_USER). The product declares it as `user:<id>`.
const EXPECTED_PRINCIPAL = 'user:original';
vite.httpServer.on('upgrade', (req, socket, head) => {
  if (req.url?.startsWith('/collab/')) sockets.handleUpgrade(req, socket, head, conn => sockets.emit('connection', conn, req));
});
function step1(conn) {
  const out = encoding.createEncoder(); encoding.writeVarUint(out, 0); sync.writeSyncStep1(out, serverDoc);
  conn.send(encoding.toUint8Array(out));
}
sockets.on('connection', (conn, req) => {
  // Like server/auth/socketPrincipal.ts: a socket without the matching expectedPrincipal query admits nothing.
  if (new URL(req.url, 'http://fixture').searchParams.get('expectedPrincipal') !== EXPECTED_PRINCIPAL) { conn.close(4409, 'EXPECTED_PRINCIPAL_MISMATCH'); return; }
  step1(conn);
  conn.on('message', raw => {
    const bytes = new Uint8Array(raw);
    if (!writable && !isReadOnlySafeFrame(bytes)) { frames.dropped++; return; }
    frames.accepted++;
    const input = decoding.createDecoder(bytes);
    if (decoding.readVarUint(input) !== 0) return;
    const out = encoding.createEncoder(); encoding.writeVarUint(out, 0);
    sync.readSyncMessage(input, out, serverDoc, conn);
    if (encoding.length(out) > 1) conn.send(encoding.toUint8Array(out));
    if (isSyncStep1Frame(bytes)) { frames.probes++; step1(conn); }
  });
});
let browser;
try {
  await vite.listen();
  await vite.environments.client.depsOptimizer?.scanProcessing;
  const port = vite.httpServer.address().port;
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  page.on('pageerror', e => console.error('browser:', e.message));
  await page.goto(`http://127.0.0.1:${port}/__ef01`);
  const result = await page.evaluate(async initial => {
    const { reproduce } = await import('/e2e/state-machines/ef01-browser.ts');
    return reproduce(initial);
  }, initial);
  const evidence = { writable, ...result, serverText: serverDoc.getText('content').toString(), frames };
  console.log(JSON.stringify(evidence, null, 2));
  if (writable) {
    assert.equal(evidence.serverText, 'Page\n');
    assert.equal(evidence.dirty, false);
    assert.equal(evidence.retained, false);
  } else {
    assert.equal(evidence.serverText, '# Page\n');
    assert.equal(evidence.retained, true, 'a viewer reply must retain the only offline deletion');
    assert.equal(evidence.dirty, true);
    assert.equal(evidence.localText, 'Page\n');
  }
} finally {
  await browser?.close();
  for (const conn of sockets.clients) conn.terminate();
  await new Promise(resolve => sockets.close(resolve));
  await vite.close();
  serverDoc.destroy();
}
