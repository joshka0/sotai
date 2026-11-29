#!/usr/bin/env node
// Checks a fresh Sotai instance end to end: health, the first account, a
// space, a page, and the real-time (WebSocket) connections: /collab for that
// page and /events for the signed-in user.
//
//   node deploy/smoke.mjs https://wiki.example.com admin@example.com
//
// The second argument (or FOLIO_BOOTSTRAP_ADMIN_EMAIL) must be the instance's
// FOLIO_BOOTSTRAP_ADMIN_EMAIL: only that address can create the first account.
// Needs Node 22.12+. It creates the first account, so run it only on an instance
// nobody has used yet, and delete the instance (or the space) afterwards.
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';

const base = (process.argv[2] ?? process.env.FOLIO_URL ?? 'http://localhost:4870').replace(/\/$/, '');

const email = process.argv[3] ?? process.env.FOLIO_BOOTSTRAP_ADMIN_EMAIL;

if (!email) throw new Error('give the instance FOLIO_BOOTSTRAP_ADMIN_EMAIL as the second argument');

const password = crypto.randomBytes(12).toString('hex');

let cookie = '';

// Cookie-session writes and sockets declare the signed-in user (ADR 0021).
let principal = '';

const step = (msg) => console.log(`- ${msg}`);

async function call(method, path, body) {
  const res = await fetch(base + path, {
    method,
    // Origin: the server refuses a cookie-authenticated write from another origin.
    headers: {
      origin: base,
      ...(cookie ? { cookie } : {}),
      ...(principal ? { 'x-sotai-expected-principal': principal } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  for (const c of res.headers.getSetCookie?.() ?? []) if (c.split('=')[0].endsWith('sotai.session_token')) cookie = c.split(';')[0];
  const text = await res.text();

  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 200)}`);

  return text ? JSON.parse(text) : null;
}

const health = await call('GET', '/api/health');

if (!health?.ok) throw new Error('health check failed');

step('health: ok');

const state = await call('GET', '/api/auth/state');

if (!state.signIn?.bootstrap) throw new Error('the first account is not open: set FOLIO_BOOTSTRAP_ADMIN_EMAIL, and run the smoke test on a fresh instance');

await call('POST', '/api/auth/sign-up/email', { email, name: 'Smoke Test', password });

if (!cookie) throw new Error('sign-up did not set a session cookie (check PUBLIC_URL: http vs https)');

const signedIn = await call('GET', '/api/auth/state');

if (!signedIn.user?.id) throw new Error('the new session has no user');

principal = `user:${signedIn.user.id}`;

step('first account created and signed in');

const space = await call('POST', '/api/spaces', { name: 'Smoke test' });

step(`space created: ${space.slug}`);

const page = await call('POST', '/api/pages', { space: space.slug, parentPath: '', title: 'Hello' });

await call('PUT', `/api/pages/${page.id}`, { markdown: '# Hello\n\nWritten by smoke.mjs.\n' });

const back = await call('GET', `/api/pages/${page.id}`);

assert.equal(back.markdown, '# Hello\n\nWritten by smoke.mjs.\n', 'page text readback');

step('page written and read back');

const uploadBytes = Buffer.from(`Smoke attachment ${crypto.randomUUID()}\n`);

const attachmentForm = new FormData();

attachmentForm.append('file', new Blob([uploadBytes], { type: 'text/plain' }), 'smoke.txt');

const attachmentResponse = await fetch(base + `/api/spaces/${space.slug}/assets`, {
  method: 'POST',
  headers: { origin: base, cookie, 'x-sotai-expected-principal': principal },
  body: attachmentForm,
});

assert.equal(attachmentResponse.status, 201, 'attachment upload');

const attachment = await attachmentResponse.json();

assert.equal(attachment.sha256, crypto.createHash('sha256').update(uploadBytes).digest('hex'));

assert.equal(attachment.size, uploadBytes.length);

const attachmentBack = await fetch(new URL(attachment.url, base));

assert.equal(attachmentBack.status, 200, 'attachment capability URL');

assert.deepEqual(Buffer.from(await attachmentBack.arrayBuffer()), uploadBytes);

step('attachment uploaded and read back byte for byte');

const pdfBytes = Buffer.from('%PDF-1.4\n% Smoke binary page ' + crypto.randomUUID() + '\n%%EOF\n');

const pdfForm = new FormData();

pdfForm.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'smoke.pdf');

const pdfResponse = await fetch(base + `/api/spaces/${space.slug}/file`, {
  method: 'POST',
  headers: { origin: base, cookie, 'x-sotai-expected-principal': principal },
  body: pdfForm,
});

assert.equal(pdfResponse.status, 201, 'binary page upload');

const pdf = await pdfResponse.json();

const pdfBack = await fetch(base + `/api/pages/${pdf.id}/file`, { headers: { cookie } });

assert.equal(pdfBack.status, 200, 'binary page download');

assert.deepEqual(Buffer.from(await pdfBack.arrayBuffer()), pdfBytes);

const anonymousPdf = await fetch(base + `/api/pages/${pdf.id}/file`);

assert.ok([401, 403, 404].includes(anonymousPdf.status), 'binary page requires access');

step('binary page uploaded, read back byte for byte and denied without a session');

const exportedPdf = await fetch(base + `/api/pages/${page.id}/export.pdf`, { headers: { cookie } });

assert.equal(exportedPdf.status, 200, 'PDF export');

assert.match(exportedPdf.headers.get('content-type') ?? '', /^application\/pdf/);

const exportedBytes = Buffer.from(await exportedPdf.arrayBuffer());

assert.equal(exportedBytes.subarray(0, 5).toString(), '%PDF-');

assert.ok(exportedBytes.length > 100, 'PDF export has content');

step('Chromium PDF export returned a PDF');

// A bare WebSocket handshake (no dependencies, Node 22.12+): the server must
// answer "101 Switching Protocols". Both sockets take the browser session
// cookie. /collab then sends its first frame; /events (the notification feed)
// stays quiet until something happens, so for it the 101 is the whole check.
function upgradeCheck(path, { expectFrame }) {
  const target = new URL(base + path);
  target.searchParams.set('expectedPrincipal', principal);

  return new Promise((resolve, reject) => {
    const req = (target.protocol === 'https:' ? https : http).request(target, {
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64'),
        Cookie: cookie,
        Origin: base,
      },
    });

    const route = path.split('/')[1];

    const timer = setTimeout(() => {
      req.destroy();
      reject(new Error(`WebSocket: no answer from /${route} within 10 s (does your proxy pass Upgrade headers?)`));
    }, 10_000);

    req.on('upgrade', (_res, socket, head) => {
      const done = () => {
        clearTimeout(timer);
        socket.destroy();
        resolve();
      };

      // A refused declaration still upgrades, then sends only a close frame (opcode 8).
      const check = (data) => {
        if ((data[0] & 0x0f) === 8) {
          clearTimeout(timer);
          socket.destroy();
          reject(new Error(`WebSocket: /${route} closed at once (code ${data.length >= 4 ? data.readUInt16BE(2) : '?'})`));
        } else done();
      };

      if (head.length) check(head);
      else {
        socket.once('data', check);

        if (!expectFrame) setTimeout(done, 1_000);
      }
    });
    req.on('response', (res) => {
      clearTimeout(timer);
      reject(
        new Error(
          `WebSocket: /${route} answered ${res.statusCode} instead of 101 (the proxy drops Upgrade headers for /${route}, or the session is not accepted)`,
        ),
      );
    });
    req.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`WebSocket: ${err.message}`));
    });
    req.end();
  });
}

await upgradeCheck(`/collab/${encodeURIComponent(page.id)}`, { expectFrame: true });

step('WebSocket /collab (real-time editing): connected, data received');

await upgradeCheck('/events', { expectFrame: false });

step('WebSocket /events (notifications and live updates): connected');

console.log('\nAll checks passed.');
