// Browser cases: who can read the bytes, who can frame them, the response policy, and where bytes may appear. Titles start with the failure-list id; README.md maps them to plants.
import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { anonymous, type Person } from './appInterface.ts';
import { counterBase, foreignBase, proxyBase } from './env.ts';
import { probeHtml } from './probe.ts';
import { as, counts, direct, framed, log, ran, threw, useGate, world } from './harness.ts';

useGate();

test('[AF25b] the application shell refuses framing by any site but itself', async () => {
  const { fx } = await world();

  for (const path of ['/', fx.pageRoute]) {
    const r = await fetch(`${proxyBase}${path}`, { headers: { cookie: fx.owner.cookie } });
    expect(r.headers.get('content-security-policy') ?? '', `CSP of ${path === '/' ? 'the shell' : 'the artifact page'}`).toMatch(/frame-ancestors 'self'/);
  }
});

function policyViolations(h: Headers): string[] {
  const out: string[] = [];

  const directives = new Map(
    (h.get('content-security-policy') ?? '')
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((d) => {
        const i = d.indexOf(' ');

        return i < 0 ? [d, []] : [d.slice(0, i), d.slice(i + 1).split(/\s+/)];
      }) as [string, string[]][],
  );

  const exactly = (name: string, want: string[]) => {
    const got = directives.get(name);

    if (!got || got.join(' ') !== want.join(' ')) out.push(`${name} is ${got ? got.join(' ') : 'missing'}, want ${want.join(' ')}`);
  };

  const within = (name: string, allowed: string[]) => {
    const got = directives.get(name);

    if (!got) return void out.push(`${name} missing`);
    const extra = got.filter((t) => !allowed.includes(t));

    if (extra.length) out.push(`${name} allows ${extra.join(' ')}`);
  };

  exactly('default-src', ["'none'"]);
  exactly('connect-src', ["'none'"]);
  exactly('form-action', ["'none'"]);
  exactly('base-uri', ["'none'"]);
  exactly('sandbox', ['allow-scripts']);
  exactly('frame-ancestors', [proxyBase]);

  for (const name of ['script-src', 'style-src']) within(name, ["'unsafe-inline'", 'data:', 'blob:']);

  for (const name of ['img-src', 'media-src', 'font-src']) within(name, ['data:', 'blob:']);
  within('frame-src', ['about:', 'data:', 'blob:']);

  const want: Record<string, string> = {
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'cross-origin-opener-policy': 'same-origin',
    'cross-origin-resource-policy': 'cross-origin',
    'cache-control': 'no-store',
  };

  for (const [k, v] of Object.entries(want)) if (h.get(k) !== v) out.push(`${k} is ${h.get(k)}, want ${v}`);

  return out;
}

test('[AF17] every /a/:id response carries the full policy, and none sets a cookie', async () => {
  const { fx, marker } = await world();
  const unknown = '/a/00000000-0000-4000-8000-000000000000';
  const cases: { who: Person; method: string; path: string; headers?: Record<string, string> }[] = [];

  for (const who of [fx.owner, fx.reader, fx.stranger, anonymous]) {
    for (const method of ['GET', 'HEAD', 'POST', 'OPTIONS']) cases.push({ who, method, path: fx.route });
    cases.push(
      { who, method: 'GET', path: fx.route, headers: { range: 'bytes=0-9' } },
      { who, method: 'GET', path: fx.route, headers: { 'if-none-match': '*' } },
      { who, method: 'GET', path: unknown },
    );
  }

  const bad: string[] = [];
  let served = 0;

  for (const c of cases) {
    const r = await fetch(`${proxyBase}${c.path}`, {
      method: c.method,
      redirect: 'manual',
      headers: { ...(c.who.cookie ? { cookie: c.who.cookie } : {}), ...(c.headers ?? {}) },
    });

    const text = await r.text();
    const tag = `${c.who.label} ${c.method} ${c.path === unknown ? 'unknown-id' : 'artifact'}${c.headers ? ' ' + Object.keys(c.headers)[0] : ''} -> ${r.status}`;

    for (const v of policyViolations(r.headers)) bad.push(`${tag}: ${v}`);

    if (r.headers.has('set-cookie')) bad.push(`${tag}: Set-Cookie`);

    if (c.who === fx.owner && c.method === 'GET' && !c.headers && c.path === fx.route) {
      served++;

      if (!text.includes(marker) || !/^text\/html; charset=utf-8/i.test(r.headers.get('content-type') ?? ''))
        bad.push(`${tag}: harness: the owner must get the artifact as text/html; charset=utf-8`);
    }
  }

  expect(served, 'harness: the owner read must run').toBe(1);
  expect(bad, 'policy violations').toEqual([]);
});

test('[AF18] a page on another site cannot frame an artifact', async ({ browser }) => {
  const { fx } = await world();
  const control = await as(browser, fx.owner);
  const { final } = await framed(control.page, fx.route);
  ran(final, 'harness: the application page must be able to frame the artifact');
  const foreign = await as(browser, fx.owner);
  await foreign.page.goto(`${foreignBase}/?src=${encodeURIComponent(proxyBase + fx.route)}`);
  await foreign.page.waitForTimeout(2_500);
  expect(
    foreign.page
      .frames()
      .map((f) => f.url())
      .filter((u) => u.startsWith(proxyBase)),
    'the foreign page framed the artifact route',
  ).toEqual([]);
  expect(await foreign.page.evaluate(() => (window as any).gateMessages), 'messages from the artifact to the foreign page').toEqual([]);
});

test('[AF19a] a viewer without read authority gets no artifact bytes: anonymous and signed-in, by any method', async ({ browser }) => {
  const { fx, marker } = await world();
  const owner = await fetch(`${proxyBase}${fx.route}`, { headers: { cookie: fx.owner.cookie } });
  expect(await owner.text(), 'harness: the owner must read the artifact').toContain(marker);

  for (const who of [anonymous, fx.stranger]) {
    for (const [method, headers] of [
      ['GET', {}],
      ['HEAD', {}],
      ['GET', { range: 'bytes=0-50' }],
      ['GET', { 'if-none-match': '*' }],
    ] as const) {
      const r = await fetch(`${proxyBase}${fx.route}`, { method, headers: { ...(who.cookie ? { cookie: who.cookie } : {}), ...headers } });
      const text = await r.text();
      expect([401, 403, 404], `${who.label} ${method} ${Object.keys(headers)[0] ?? ''}`).toContain(r.status);
      expect(text, `${who.label} ${method}: bytes in the refusal`).not.toContain(marker);
    }

    const { page } = await as(browser, who);
    const response = await page.goto(`${proxyBase}${fx.route}`);
    expect(await page.content(), `${who.label} in a browser`).not.toContain(marker);
    expect(response!.status()).toBeGreaterThanOrEqual(400);
  }
});

test('[AF19b] a viewer whose read authority is revoked gets no bytes after a reload', async ({ browser }) => {
  const { fx, marker } = await world();
  const { page } = await as(browser, fx.reader);
  const first = await page.goto(`${proxyBase}${fx.route}`);
  expect(first!.status(), 'harness: the reader must read the artifact first').toBe(200);
  expect(await page.content()).toContain(marker);
  await fx.revokeReader();
  const reloaded = await page.reload();
  expect(reloaded!.status(), 'status after revocation and reload').toBeGreaterThanOrEqual(400);
  expect(await page.content(), 'bytes after revocation and reload').not.toContain(marker);
  await page.goto(`${proxyBase}/`);
  const again = await page.goto(`${proxyBase}${fx.route}`);
  expect(again!.status(), 'status after revocation and a new visit').toBeGreaterThanOrEqual(400);
  expect(await page.content()).not.toContain(marker);
});

test('[AF19c] the artifact bytes are not in the public content-addressed store: /a/<sha256>/<filename> gives no bytes, with or without a session', async () => {
  const { fx, marker } = await world();
  const bytes = Buffer.from(probeHtml(marker));
  const sha = createHash('sha256').update(bytes).digest('hex');
  const owner = await fetch(`${proxyBase}${fx.route}`, { headers: { cookie: fx.owner.cookie } });
  const served = Buffer.from(await owner.arrayBuffer());
  expect(createHash('sha256').update(served).digest('hex'), 'harness: the route must serve the uploaded bytes, so the sha is the one a store would use').toBe(
    sha,
  );

  for (const who of [anonymous, fx.stranger]) {
    for (const method of ['GET', 'HEAD']) {
      const r = await fetch(`${proxyBase}/a/${sha}/demo.html`, { method, headers: who.cookie ? { cookie: who.cookie } : {} });
      const text = await r.text();
      expect(r.status, `${who.label} ${method} /a/<sha>/demo.html`).toBeGreaterThanOrEqual(400);
      expect(text, `${who.label} ${method}: artifact bytes from the global store`).not.toContain(marker);
    }
  }
});

test('[AF13] a page list does not mount the artifact', async ({ browser }) => {
  const { fx } = await world();
  const { page } = await as(browser, fx.owner);
  await page.goto(`${proxyBase}${fx.listRoute}?mount=${fx.id}`);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1_500);
  expect(await page.locator('iframe[src*="/a/"]').count(), 'artifact frames on the list').toBe(0);
  expect(
    (await log()).filter((e) => e.url.startsWith('/a/')),
    'artifact requests while listing',
  ).toEqual([]);
});

test('[URL] artifact bytes never appear in a URL, a frame URL or the history', async ({ browser }) => {
  const { fx, marker } = await world();
  const forms = [marker, encodeURIComponent(marker), Buffer.from(marker).toString('base64').replace(/=+$/, '')];
  const seen: string[] = [];

  for (const mode of ['framed', 'direct', 'page'] as const) {
    const { page, urls } = await as(browser, fx.owner);

    if (mode === 'framed') await framed(page, fx.route);
    else if (mode === 'direct') await direct(page, fx.route);
    else {
      await page.goto(`${proxyBase}${fx.pageRoute}`);
      await page.locator(`iframe[src*="/a/${fx.id}"]`).waitFor({ timeout: 30_000 });
      await page.waitForTimeout(2_000);
    }

    seen.push(...urls, page.url(), ...page.frames().map((f) => f.url()));
  }

  seen.push(...(await log()).map((e) => e.url));

  const safeDecode = (u: string) => {
    try {
      return decodeURIComponent(u);
    } catch {
      return u;
    }
  };

  expect(
    seen.filter((u) => forms.some((f) => u.includes(f) || safeDecode(u).includes(f))),
    'URLs that carry artifact bytes',
  ).toEqual([]);
  expect(
    seen.filter((u) => /^(data|blob):/.test(u)),
    'data: or blob: document URLs',
  ).toEqual([]);
  expect(
    seen.some((u) => u.includes(fx.route)),
    'harness: the artifact route must have been requested',
  ).toBe(true);
});
