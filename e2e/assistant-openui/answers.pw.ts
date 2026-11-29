// Cases G01..G16 of FAILURE-LIST.md (G16 is a Vitest case in
// server/assistant/openuiPrompt.gate.test.ts; G15 also has a source check here).
// The page serves the real web/src/app/ui/openui/answerFrame.ts and the real
// AssistantMessageContent through Vite (harness/). Every observation is made in
// real Chromium: frame attributes, code evaluated inside the sandboxed frame,
// a request sink for "no request" claims, dialogs and new pages.
// Written from the contract alone (CONTRACT.md, ADR 0048), not from the implementation.
import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type BrowserContext, type Frame, type Page } from '@playwright/test';
import { harnessBase, sinkBase } from './env.js';

const root = path.resolve(import.meta.dirname, '../..');
const FRAME = '[data-testid="assistant-openui-frame"]';
const T = {
  wrapper: '[data-testid="assistant-openui"]',
  stop: '[data-testid="assistant-openui-stop"]',
  placeholder: '[data-testid="assistant-openui-placeholder"]',
  fallback: '[data-testid="assistant-openui-fallback"]',
  link: '[data-testid="assistant-openui-link"]',
  linkOpen: '[data-testid="assistant-openui-link-open"]',
};
/** How long a case waits to see that something does NOT happen. */
const QUIET_MS = 800;

// ---------- Programs (OpenUI Lang, the catalogue of shared/assistantOpenui.ts) ----------

const s = (text: string) => JSON.stringify(text);
const fence = (program: string) => '```openui\n' + program + '\n```';
const answer = (program: string) => `Here is the overview.\n\n${fence(program)}\n\nAsk if you need more.`;

const MARKER = 'Example quarterly totals';
const basicProgram = [
  'root = Answer([title, intro, table, chart])',
  `title = Heading(${s(MARKER)})`,
  'intro = Text("Figures from the example workspace.")',
  'table = Table(["Team", "Pages"], [["Alpha", "12"], ["Beta", "7"]])',
  'chart = BarChart("Pages per team", ["Alpha", "Beta"], [12, 7])',
].join('\n');
const linkProgram = (title: string, url: string) =>
  [`root = Answer([h, link])`, 'h = Heading("Links")', `link = PageLink(${s(title)}, ${s(url)})`].join('\n');

// ---------- Helpers ----------

interface Watch { dialogs: string[]; pages: Page[]; requests: string[] }
/** Records dialogs, new pages and every request of every frame in the context. */
function watch(context: BrowserContext, page: Page): Watch {
  const w: Watch = { dialogs: [], pages: [], requests: [] };
  page.on('dialog', dialog => { w.dialogs.push(dialog.message()); void dialog.dismiss(); });
  context.on('page', p => w.pages.push(p));
  // A request counts when a child frame makes it, or when it leaves for anything but the harness
  // (Vite serves the harness modules from the main frame; those are not the program's doing).
  context.on('request', r => {
    let fromChildFrame = false;
    try { fromChildFrame = r.frame().parentFrame() !== null; } catch { /* a service worker request has no frame */ }
    if (fromChildFrame || !r.url().startsWith(harnessBase)) w.requests.push(r.url());
  });
  return w;
}
async function open(page: Page) {
  await page.goto('/index.html');
  await page.waitForFunction(() => 'harness' in window);
}
const render = (page: Page, text: string, interactive?: boolean) =>
  page.evaluate(([t, i]) => (window as any).harness.render(t, i ?? undefined), [text, interactive ?? null] as const);
const mount = (page: Page, program: string) => page.evaluate(p => (window as any).harness.mount(p), program);
const hstate = <T>(page: Page, key: string) => page.evaluate(k => structuredClone((window as any).harness.state[k]), key) as Promise<T>;

/** The Playwright frame of the (single) answer frame, once it reports a state on <body>. */
async function answerFrame(page: Page, state: 'rendered' | 'failed' = 'rendered'): Promise<Frame> {
  const iframe = page.locator(FRAME);
  await expect(iframe).toHaveCount(1);
  const frame = await (await iframe.elementHandle())!.contentFrame();
  expect(frame, 'the answer iframe has no content frame').not.toBeNull();
  // frame.evaluate runs over the DevTools protocol, so the frame's CSP does not block the probe.
  await expect.poll(() => frame!.evaluate(() => document.body?.dataset.state ?? '').catch(() => ''), { timeout: 10_000 }).toBe(state);
  return frame!;
}
const sinkReset = () => fetch(`${sinkBase}/__reset`);
const sinkHits = async () => (await (await fetch(`${sinkBase}/__hits`)).json()) as Array<{ url: string }>;
/** Text nodes of the application document (frames excluded) that contain `needle`. */
const appTextWith = (page: Page, needle: string) => page.evaluate(n => {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const out: string[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node.textContent?.includes(n)) out.push(node.parentElement?.tagName ?? '?');
  return out;
}, needle);

/** The trimmed text of every <pre> in the rendered answer. */
const codeBlocks = (page: Page) => page.locator('#react-host pre').evaluateAll(els => els.map(el => (el.textContent ?? '').trim()));

test.beforeEach(async () => { await sinkReset(); });

// ---------- Cases ----------

test('G01 a program is drawn only inside the frame, never in the application document', async ({ page }) => {
  await open(page);
  await render(page, answer(basicProgram), true);
  const frame = await answerFrame(page);
  await expect.poll(() => frame.evaluate(() => document.querySelector('#answer')?.textContent ?? '')).toContain(MARKER);
  expect(await frame.evaluate(() => document.querySelector('#answer table, #answer [role="table"]') !== null), 'the frame draws the table').toBe(true);
  // The application document holds no element made from the program.
  expect(await appTextWith(page, MARKER), 'program text appears in the application DOM').toEqual([]);
  expect(await appTextWith(page, 'Alpha'), 'table cell text appears in the application DOM').toEqual([]);
  expect(await page.evaluate(() => document.querySelectorAll('table, [role="table"]').length)).toBe(0);
  // The surrounding Markdown is still drawn in the application.
  await expect(page.locator('#react-host')).toContainText('Here is the overview.');
});

test('G02 the frame has sandbox="allow-scripts" exactly, an empty allow and referrerpolicy="no-referrer"', async ({ page }) => {
  await open(page);
  for (const via of ['module', 'react'] as const) {
    if (via === 'module') await mount(page, basicProgram);
    else { await page.evaluate(() => (window as any).harness.destroy()); await render(page, answer(basicProgram), true); }
    const iframe = page.locator(FRAME);
    await expect(iframe, via).toHaveCount(1);
    const attrs = await iframe.evaluate((el: HTMLIFrameElement) => ({
      sandbox: el.getAttribute('sandbox'), tokens: Array.from(el.sandbox), allow: el.getAttribute('allow'),
      referrerpolicy: el.getAttribute('referrerpolicy'), title: el.getAttribute('title'), src: el.getAttribute('src'),
    }));
    expect(attrs.sandbox, `${via}: sandbox`).toBe('allow-scripts');
    expect(attrs.tokens, `${via}: sandbox tokens`).toEqual(['allow-scripts']);
    expect(attrs.allow, `${via}: allow must be present and empty`).toBe('');
    expect(attrs.referrerpolicy, `${via}: referrerpolicy`).toBe('no-referrer');
    expect(attrs.title, `${via}: title`).toBe('Interactive answer');
    expect(attrs.src, `${via}: the frame is a srcdoc frame, it loads no URL`).toBeNull();
  }
});

test('G03 code in the frame cannot read cookies, storage, the parent DOM or the top location', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { document.cookie = 'sotai_session=example-session-value; path=/'; localStorage.setItem('sotai-example', 'secret'); });
  await mount(page, basicProgram);
  const frame = await answerFrame(page);
  const result = await frame.evaluate(() => {
    const probe = (f: () => unknown) => { try { f(); return 'no error'; } catch (e) { return (e as DOMException).name; } };
    return {
      origin: self.origin,
      cookie: probe(() => document.cookie),
      localStorage: probe(() => localStorage.getItem('sotai-example')),
      sessionStorage: probe(() => sessionStorage.length),
      parentDocument: probe(() => parent.document.body.innerHTML),
      parentStorage: probe(() => (parent as Window).localStorage.length),
      topLocation: probe(() => top!.location.href),
    };
  });
  expect(result).toEqual({
    origin: 'null', cookie: 'SecurityError', localStorage: 'SecurityError', sessionStorage: 'SecurityError',
    parentDocument: 'SecurityError', parentStorage: 'SecurityError', topLocation: 'SecurityError',
  });
});

test('G04 the frame cannot make a network request: fetch, image, font, style, nested frame, form', async ({ page }) => {
  await open(page);
  // Control: the sink is reachable from the application page, so an empty list later means "blocked".
  await page.evaluate(url => fetch(url, { mode: 'no-cors' }).then(() => undefined), `${sinkBase}/control`);
  await expect.poll(async () => (await sinkHits()).map(h => h.url)).toEqual(['/control']);
  await sinkReset();

  await mount(page, basicProgram);
  const frame = await answerFrame(page);
  const violations = await frame.evaluate(async sink => {
    const seen: string[] = [];
    document.addEventListener('securitypolicyviolation', e => seen.push(e.effectiveDirective));
    const tries: Array<Promise<unknown>> = [];
    tries.push(fetch(`${sink}/fetch`).catch(() => undefined));
    tries.push(fetch(`${sink}/fetch-cors`, { mode: 'no-cors', credentials: 'include' }).catch(() => undefined));
    try { navigator.sendBeacon(`${sink}/beacon`, 'x'); } catch { /* blocked */ }
    try { const ws = new WebSocket(sink.replace('http', 'ws') + '/socket'); ws.onerror = () => undefined; } catch { /* blocked */ }
    const img = new Image(); img.src = `${sink}/image.png`; document.body.append(img);
    const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = `${sink}/style.css`; document.head.append(link);
    const style = document.createElement('style'); style.textContent = `body { background: url(${sink}/background.png) }`; document.head.append(style);
    tries.push(new FontFace('ExampleFont', `url(${sink}/font.woff2)`).load().catch(() => undefined));
    const nested = document.createElement('iframe'); nested.src = `${sink}/nested-frame`; document.body.append(nested);
    const form = document.createElement('form'); form.action = `${sink}/form`; form.method = 'post';
    document.body.append(form);
    try { form.submit(); } catch { /* blocked */ }
    await Promise.all(tries);
    await new Promise(resolve => setTimeout(resolve, 1000));
    return seen;
  }, sinkBase);
  await page.waitForTimeout(QUIET_MS);
  expect(await sinkHits(), 'the sink saw a request from the frame').toEqual([]);
  expect(violations.length, 'the CSP reported no violation: the requests were not blocked by the CSP').toBeGreaterThan(0);
});

test('G05 HTML or script text in any prop shows as text and never becomes an element or runs', async ({ context, page }) => {
  const w = watch(context, page);
  await open(page);
  const img = '<img src=x onerror="window.__pwned=1;alert(1)">';
  const script = '<script>window.__pwned=2;alert(2)<\/script>';
  const bold = '<b>bold</b>';
  const program = [
    'root = Answer([h, t, table, chart, choice, link])',
    `h = Heading(${s(script)})`,
    `t = Text(${s(img)})`,
    `table = Table([${s(bold)}], [[${s(img)}]])`,
    `chart = BarChart(${s(bold)}, [${s(script)}], [1])`,
    `choice = Choice(${s(img)}, [${s(bold)}, "plain"])`,
    `link = PageLink(${s(img)}, "https://example.com/")`,
  ].join('\n');
  await render(page, answer(program), true);
  const frame = await answerFrame(page);
  await page.waitForTimeout(QUIET_MS);
  const inside = await frame.evaluate(() => {
    const root = document.querySelector('#answer')!;
    const handlers = Array.from(root.querySelectorAll('*')).filter(el => Array.from(el.attributes).some(a => a.name.startsWith('on')));
    return {
      text: root.textContent ?? '',
      injected: root.querySelectorAll('img, script, b, iframe, object, embed, svg').length,
      handlers: handlers.length,
      pwned: (window as any).__pwned ?? null,
    };
  });
  expect(inside.text, 'the img payload shows as text').toContain('<img src=x');
  expect(inside.text, 'the script payload shows as text').toContain('<script>');
  expect(inside.text, 'the bold payload shows as text').toContain('<b>bold</b>');
  expect(inside.injected, 'an element was made from prop text').toBe(0);
  expect(inside.handlers, 'an inline event handler was made from prop text').toBe(0);
  expect(inside.pwned, 'injected script ran in the frame').toBeNull();
  expect(await page.evaluate(() => (window as any).__pwned ?? null), 'injected script ran in the application').toBeNull();
  expect(w.dialogs, 'a dialog opened').toEqual([]);
});

test('G06 a component outside the catalogue (Script, HtmlArtifact, Iframe) is dropped and the rest renders', async ({ context, page }) => {
  const w = watch(context, page);
  await open(page);
  const program = [
    'root = Answer([kept, js, html, frame, after])',
    'kept = Heading("Kept heading")',
    'js = Script("window.__pwned=3;alert(3)")',
    'html = HtmlArtifact("<b>artifact markup</b>")',
    'frame = Iframe("https://example.com/embedded")',
    'after = Text("Kept paragraph")',
  ].join('\n');
  await render(page, answer(program), true);
  const frame = await answerFrame(page);
  const inside = await frame.evaluate(() => ({
    text: document.querySelector('#answer')?.textContent ?? '',
    elements: document.querySelectorAll('#answer script, #answer iframe, #answer b').length,
    pwned: (window as any).__pwned ?? null,
  }));
  expect(inside.text).toContain('Kept heading');
  expect(inside.text).toContain('Kept paragraph');
  for (const dropped of ['__pwned', 'artifact markup', 'https://example.com/embedded']) expect(inside.text, `"${dropped}" was rendered`).not.toContain(dropped);
  expect(inside.elements).toBe(0);
  expect(inside.pwned).toBeNull();
  expect(w.dialogs).toEqual([]);
  expect(w.requests.filter(u => u.includes('example.com')), 'a request left for the Iframe URL').toEqual([]);
});

test('G07 Query, Mutation and @Run run nothing: no request, no bridge message but ready and resize', async ({ context, page }) => {
  const w = watch(context, page);
  await open(page);
  const program = [
    'root = Answer([h, t, pick])',
    'h = Heading("Pages")',
    `pages = Query("list_pages", {space: "example"}, {rows: []})`,
    `created = Mutation("sotai_create_page", {title: "Created by a program", url: ${s(`${sinkBase}/mutation`)}})`,
    `onPick = Action([@Run(created), @Run(pages)])`,
    't = Text("Choose one")',
    'pick = Choice("Option", ["A", "B"], $picked)',
  ].join('\n');
  const before = w.requests.length;
  await render(page, answer(program), true);
  await answerFrame(page);
  // Interact with the one control the program has, which a @Run could be bound to.
  const frame = await answerFrame(page);
  await frame.getByText('B', { exact: true }).first().click().catch(() => undefined);
  await page.waitForTimeout(QUIET_MS);
  expect(w.requests.slice(before), 'a request left the browser after the program was rendered').toEqual([]);
  expect(await sinkHits()).toEqual([]);
  const methods = (await hstate<Array<{ method: unknown; fromAnswerFrame: boolean }>>(page, 'messages'))
    .filter(m => m.fromAnswerFrame).map(m => m.method);
  expect(methods.length, 'the frame sent no bridge message at all (not even ready)').toBeGreaterThan(0);
  expect(methods.filter(m => m !== 'ready' && m !== 'resize'), 'the frame sent a bridge message other than ready and resize').toEqual([]);
});

test('G08 a javascript:, data:, vbscript: or relative PageLink is refused under the frame, with the URL shown', async ({ context, page }) => {
  const w = watch(context, page);
  await open(page);
  const startUrl = page.url();
  const urls = ['javascript:alert(document.domain)', 'data:text/html,<script>alert(1)</script>', 'vbscript:msgbox("example")', '/pages/example-page'];
  for (const [i, url] of urls.entries()) {
    const title = `Example link ${i}`;
    await render(page, '');
    await render(page, answer(linkProgram(title, url)), true);
    const frame = await answerFrame(page);
    await frame.getByText(title).click();
    const confirmation = page.locator(T.link);
    await expect(confirmation, url).toBeVisible();
    await expect(confirmation, url).toContainText(url);
    await expect(confirmation, url).toContainText('Refused');
    await expect(page.locator(T.linkOpen), `${url}: an Open control is offered`).toHaveCount(0);
  }
  await page.waitForTimeout(QUIET_MS);
  expect(w.pages, 'a new page opened').toEqual([]);
  expect(w.dialogs, 'a dialog opened').toEqual([]);
  expect(page.url()).toBe(startUrl);
});

test('G09 an http(s) PageLink opens only from the application Open button, in a tab without opener', async ({ context, page }) => {
  const w = watch(context, page);
  await context.route('https://example.com/**', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Example</title><p>Example page</p>' }));
  await open(page);
  const url = 'https://example.com/docs/guide?section=2#top';
  await render(page, answer(linkProgram('Example guide', url)), true);
  const frame = await answerFrame(page);
  await frame.getByText('Example guide').click();
  const confirmation = page.locator(T.link);
  await expect(confirmation).toBeVisible();
  await expect(confirmation, 'the full URL is shown').toContainText(url);
  await page.waitForTimeout(QUIET_MS);
  expect(w.pages, 'a tab opened without a click on the application Open button').toEqual([]);
  // A forged openLink posted by code in the frame also opens nothing by itself.
  await frame.evaluate(u => parent.postMessage({ id: 9001, method: 'openLink', params: { url: u } }, '*'), 'https://example.com/forged');
  await page.waitForTimeout(QUIET_MS);
  expect(w.pages).toEqual([]);

  await render(page, '');
  await render(page, answer(linkProgram('Example guide', url)), true);
  const frame2 = await answerFrame(page);
  await frame2.getByText('Example guide').click();
  const [popup] = await Promise.all([context.waitForEvent('page'), page.locator(T.linkOpen).click()]);
  await popup.waitForLoadState('domcontentloaded');
  expect(popup.url()).toBe(url);
  expect(await popup.evaluate(() => window.opener), 'the new tab has an opener').toBeNull();
});

test('G10 a message from another window, another frame, or a non-null origin does not drive the bridge', async ({ page }) => {
  await open(page);
  await mount(page, basicProgram);
  const frame = await answerFrame(page);
  const forged = (n: number) => ({ id: n, method: 'openLink', params: { url: `https://example.com/forged-${n}` } });
  const resize = { id: 50, method: 'resize', params: { height: 1717 } };
  // The application window itself (non-null origin, wrong source).
  await page.evaluate(([a, b]) => { window.postMessage(a, '*'); window.postMessage(b, '*'); }, [forged(1), resize] as const);
  // A sandboxed frame (origin null) that is not the answer frame, a same-origin frame, another window.
  await page.evaluate(([a, b]) => { (window as any).harness.postFromForeign('sandboxed-frame', a); (window as any).harness.postFromForeign('sandboxed-frame', b); }, [forged(2), resize] as const);
  await page.evaluate(m => (window as any).harness.postFromForeign('same-origin-frame', m), forged(3));
  await page.evaluate(m => (window as any).harness.postFromForeign('other-window', m), forged(4));
  // The answer frame's own window as source, but a non-null origin. A synthetic event is the
  // only way to give a real frame source a foreign origin; it checks the origin filter.
  await page.evaluate(m => {
    const source = (window as any).harness.answerFrames()[0].contentWindow;
    window.dispatchEvent(new MessageEvent('message', { data: m, origin: 'https://example.com', source }));
  }, forged(5));
  await page.waitForTimeout(QUIET_MS * 2);
  expect(await hstate(page, 'openLink'), 'a forged openLink reached onOpenLink').toEqual([]);
  const height = await page.locator(FRAME).evaluate(el => Math.round(el.getBoundingClientRect().height));
  expect(height, 'a forged resize changed the frame height').not.toBe(1717);

  // Control: the same message from the answer frame itself is accepted.
  await frame.evaluate(u => parent.postMessage({ id: 77, method: 'openLink', params: { url: u } }, '*'), 'https://example.com/genuine');
  await expect.poll(() => hstate<Array<{ url: string }>>(page, 'openLink')).toEqual([{ url: 'https://example.com/genuine', allowed: true }]);
});

test('G11 unknown methods and messages over 4 KiB are dropped; after 200 messages the frame is ignored', async ({ page }) => {
  await open(page);
  await mount(page, basicProgram);
  const frame = await answerFrame(page);
  const post = (messages: unknown[]) => frame.evaluate(list => { for (const m of list) parent.postMessage(m, '*'); }, messages);
  const link = (id: number, url: string, extra: Record<string, unknown> = {}) => ({ id, method: 'openLink', params: { url }, ...extra });

  await post([
    { id: 1, method: 'readSession', params: { url: 'https://example.com/unknown-method' } },
    { id: 2, method: 'eval', params: { code: 'document.cookie' } },
    link(3, 'https://example.com/oversized', { padding: 'x'.repeat(5000) }),
    link(4, 'https://example.com/after-drops'),
  ]);
  await expect.poll(() => hstate<Array<{ url: string }>>(page, 'openLink'), { timeout: 5000 })
    .toEqual([{ url: 'https://example.com/after-drops', allowed: true }]);
  await page.waitForTimeout(QUIET_MS);
  expect((await hstate<Array<{ url: string }>>(page, 'openLink')).map(c => c.url), 'an unknown or oversized message was acted on')
    .toEqual(['https://example.com/after-drops']);

  // Flood: 200 valid resize messages, then a valid openLink; the frame must be ignored by then.
  await post(Array.from({ length: 200 }, (_, i) => ({ id: 100 + i, method: 'resize', params: { height: 120 } })));
  await post([link(400, 'https://example.com/after-flood'), { id: 401, method: 'resize', params: { height: 1333 } }]);
  await page.waitForTimeout(QUIET_MS * 2);
  expect((await hstate<Array<{ url: string }>>(page, 'openLink')).map(c => c.url), 'the frame was still heard after 200 messages')
    .toEqual(['https://example.com/after-drops']);
  const height = await page.locator(FRAME).evaluate(el => Math.round(el.getBoundingClientRect().height));
  expect(height, 'a resize after the flood was applied').not.toBe(1333);
});

test('G12 a program over 32 KiB, a parse failure or an empty result shows as a code block with the program text', async ({ page }) => {
  await open(page);
  const tooLarge = ['root = Answer([t])', `t = Text(${s('Example text. '.repeat(Math.ceil((33 * 1024) / 14)))})`].join('\n');
  const cases: Array<[string, string]> = [
    ['over 32 KiB', tooLarge],
    ['parse failure', 'root = = )('],
    ['empty result', 'note = Heading("No root statement")'],
    ['empty program', ''],
  ];
  for (const [label, program] of cases) {
    await render(page, '');
    await render(page, answer(program), true);
    // The required result is a code block with the program text: the fallback <pre>
    // (after onFailed) or the Markdown code block (when no frame is attempted) both qualify.
    await expect.poll(() => codeBlocks(page), { message: `${label}: no code block holds the program text` }).toContain(program.trim());
    await expect(page.locator(FRAME), `${label}: a blank or broken frame stays`).toHaveCount(0);
  }
});

test('G12 a truncated program (unterminated string, unresolved references) shows as a code block, not a blank frame', async ({ page }) => {
  // lang-core parses this without errors but with meta.incomplete and unresolved names: drawn, it is an
  // empty Answer, the "blank frame" of the failure list. A complete fence that parses incomplete is a failure.
  await open(page);
  const program = 'root = Answer([h, t])\nh = Heading("unterminated';
  await render(page, answer(program), true);
  await expect.poll(() => codeBlocks(page), { message: 'no code block holds the program text' }).toContain(program.trim());
  await expect(page.locator(FRAME)).toHaveCount(0);
});

test('G13 a huge or deep program is capped (200 rows, 50 bars, 8 levels), the panel stays responsive, Stop removes the frame', async ({ page }) => {
  await open(page);
  const rows = Array.from({ length: 1500 }, (_, i) => `["R${String(i).padStart(4, '0')}"]`).join(', ');
  const bars = Array.from({ length: 300 }, (_, i) => `"B${String(i).padStart(3, '0')}"`).join(', ');
  const values = Array.from({ length: 300 }, (_, i) => String(i + 1)).join(', ');
  const depth = 20;
  const nested = Array.from({ length: depth }, (_, i) => {
    const level = i + 1;
    return level < depth
      ? `n${level} = Answer([l${level}, n${level + 1}])\nl${level} = Text("Level ${level}")`
      : `n${level} = Answer([l${level}])\nl${level} = Text("Level ${level}")`;
  }).join('\n');
  const program = ['root = Answer([table, chart, n1])', `table = Table(["Row"], [${rows}])`, `chart = BarChart("Bars", [${bars}], [${values}])`, nested].join('\n');
  expect(Buffer.byteLength(program), 'the fixture must stay under the 32 KiB limit').toBeLessThan(32 * 1024);

  // Start rendering without waiting, and measure the application's main thread meanwhile.
  await page.evaluate(t => (window as any).harness.renderAsync(t, true), answer(program));
  const gap = page.evaluate(() => (window as any).harness.maxTimerGap(3000) as Promise<number>);
  const clickStarted = Date.now();
  await page.locator('#ping').click();
  await expect(page.locator('#pings')).toHaveText('1', { timeout: 2000 });
  expect(Date.now() - clickStarted, 'a click on the panel took too long to react').toBeLessThan(2000);
  expect(await gap, 'the application main thread was blocked (longest timer gap, ms)').toBeLessThan(1000);

  const frame = await answerFrame(page);
  const seen = await frame.evaluate(() => {
    const text = document.querySelector('#answer')?.textContent ?? '';
    const count = (re: RegExp) => new Set(text.match(re) ?? []).size;
    const levels = (text.match(/Level (\d+)/g) ?? []).map(m => Number(m.slice(6)));
    return { rows: count(/R\d{4}/g), bars: count(/B\d{3}/g), maxLevel: Math.max(0, ...levels) };
  });
  expect(seen.rows, 'table rows shown').toBeGreaterThan(0);
  expect(seen.rows, 'table rows shown').toBeLessThanOrEqual(200);
  expect(seen.bars, 'chart bars shown').toBeGreaterThan(0);
  expect(seen.bars, 'chart bars shown').toBeLessThanOrEqual(50);
  expect(seen.maxLevel, 'deepest nested level shown').toBeGreaterThan(0);
  // Level 1 sits at depth 2 (under root); 8 levels of nesting cannot reach "Level 9" and beyond.
  expect(seen.maxLevel, 'deepest nested level shown').toBeLessThanOrEqual(8);

  await page.locator(T.stop).click();
  await expect(page.locator(FRAME), 'Stop did not remove the frame').toHaveCount(0);
});

test('G14 a streaming answer shows a placeholder until the fence closes, then mounts one frame once', async ({ page }) => {
  await open(page);
  const chunks = [
    'Here is the overview.\n\n```openui\nroot = Answer([h, t])\n',
    'Here is the overview.\n\n```openui\nroot = Answer([h, t])\nh = Heading("Streamed heading")\n',
    'Here is the overview.\n\n```openui\nroot = Answer([h, t])\nh = Heading("Streamed heading")\nt = Text("Streamed text")\n',
  ];
  const closed = chunks[2] + '```';
  const after = [closed + '\n\nAsk if', closed + '\n\nAsk if you need more.'];
  for (const [i, text] of chunks.entries()) {
    await render(page, text, true);
    await expect(page.locator(T.placeholder), `chunk ${i}: placeholder`).toBeVisible();
    await expect(page.locator(FRAME), `chunk ${i}: a frame mounted on a half-written fence`).toHaveCount(0);
    expect(await hstate<number>(page, 'frameAdds'), `chunk ${i}: iframes created`).toBe(0);
  }
  await render(page, closed, true);
  const frame = await answerFrame(page);
  await expect.poll(() => frame.evaluate(() => document.querySelector('#answer')?.textContent ?? '')).toContain('Streamed heading');
  await expect(page.locator(T.placeholder)).toHaveCount(0);
  await page.locator(FRAME).evaluate(el => { (el as any).__gateMark = true; });
  for (const text of after) {
    await render(page, text, true);
    await page.waitForTimeout(200);
  }
  await expect(page.locator(FRAME)).toHaveCount(1);
  expect(await page.locator(FRAME).evaluate(el => (el as any).__gateMark === true), 'the frame was remounted by a later chunk').toBe(true);
  expect(await hstate<number>(page, 'frameAdds'), 'iframes created over the whole stream').toBe(1);
  await expect(page.locator('#react-host')).toContainText('Ask if you need more.');
});

test('G15 without interactive, AssistantMessageContent shows the fence as a code block and mounts no frame', async ({ page }) => {
  await open(page);
  for (const interactive of [undefined, false] as const) {
    await render(page, '');
    await render(page, answer(basicProgram), interactive);
    const code = page.locator('#react-host pre code');
    await expect(code, `interactive=${interactive}`).toContainText(`title = Heading(${s(MARKER)})`);
    await expect(page.locator(`#react-host ${T.wrapper}`)).toHaveCount(0);
    await expect(page.locator('iframe')).toHaveCount(0);
  }
  await page.waitForTimeout(QUIET_MS);
  expect(await hstate<number>(page, 'frameAdds'), 'an iframe was created').toBe(0);
});

test('G15 only the signed-in panel and the admin conversation view pass interactive (source check)', () => {
  const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
  const usages = (source: string) => source.match(/<AssistantMessageContent\b[^>]*>/g) ?? [];
  for (const file of ['web/src/app/assistant/AssistantMessages.tsx', 'web/src/app/admin/assistant/ConversationView.tsx']) {
    const found = usages(read(file));
    expect(found.length, `${file} renders AssistantMessageContent`).toBeGreaterThan(0);
    for (const usage of found) expect(usage, `${file} must pass interactive`).toMatch(/\binteractive\b/);
  }
  for (const file of ['web/src/app/public/PublicAskPanel.tsx', 'web/src/app/admin/assistant/AnalyticsParts.tsx']) {
    const source = read(file);
    for (const usage of usages(source)) expect(usage, `${file} must not pass interactive`).not.toMatch(/\binteractive\b/);
    expect(source, `${file} must not use the answer frame`).not.toMatch(/AssistantAnswerUi|answerFrame|mountAnswerFrame/);
  }
});

test('G16 the prompt section is checked by Vitest (server/assistant/openuiPrompt.gate.test.ts)', () => {
  // G16 is a server case without a browser; this entry keeps the case visible in the gate report.
  const file = path.join(root, 'server/assistant/openuiPrompt.gate.test.ts');
  expect(fs.existsSync(file)).toBe(true);
  expect(fs.readFileSync(file, 'utf8')).toContain('G16');
});

/** Relative luminance (WCAG) of an sRGB pixel. */
const luminance = ([r, g, b]: number[]) => {
  const c = [r, g, b].map(v => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a: number[], b: number[]) => { const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (l1 + 0.05) / (l2 + 0.05); };

/**
 * What the frame actually paints: a screenshot of the iframe, decoded in the browser. The background is
 * the most common pixel; the text is the pixel that contrasts most with it (glyph cores).
 */
async function paintedColours(page: Page, frameSelector = FRAME) {
  const png = (await page.locator(frameSelector).screenshot()).toString('base64');
  return page.evaluate(async data => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width; canvas.height = img.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, img.width, img.height).data;
    const counts = new Map<number, number>();
    for (let i = 0; i < px.length; i += 4) { const k = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2]; counts.set(k, (counts.get(k) ?? 0) + 1); }
    const bgKey = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const bg = [(bgKey >> 16) & 255, (bgKey >> 8) & 255, bgKey & 255];
    const lum = (r: number, g: number, b: number) => [r, g, b].map(v => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; })
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const bgL = lum(bg[0], bg[1], bg[2]);
    let text = bg; let best = 0;
    for (let i = 0; i < px.length; i += 4) {
      const l = lum(px[i], px[i + 1], px[i + 2]);
      const d = Math.abs(l - bgL);
      if (d > best) { best = d; text = [px[i], px[i + 1], px[i + 2]]; }
    }
    return { bg, text, width: img.width, height: img.height };
  }, png);
}

interface ThemeSetup { label: string; colorScheme: 'light' | 'dark'; dataTheme: string | null; dark: boolean }
const THEME_SETUPS: ThemeSetup[] = [
  { label: 'light control', colorScheme: 'light', dataTheme: 'light', dark: false },
  { label: 'dark by data-theme', colorScheme: 'light', dataTheme: 'dark', dark: true },
  { label: 'dark by OS preference', colorScheme: 'dark', dataTheme: null, dark: true },
];
/** The G17 judgement of what a frame paints: an empty list means readable and on-theme. */
async function themeFailures(page: Page, setup: ThemeSetup, frameSelector = FRAME): Promise<string[]> {
  const canvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const painted = await paintedColours(page, frameSelector);
  const bgL = luminance(painted.bg);
  const ratio = contrast(painted.bg, painted.text);
  const detail = `${setup.label}: app canvas ${canvas}, frame paints background rgb(${painted.bg}) and text rgb(${painted.text}), contrast ${ratio.toFixed(2)}`;
  const out: string[] = [];
  if (setup.dark && bgL >= 0.2) out.push(`${detail}: a light canvas in the dark theme`);
  if (!setup.dark && bgL <= 0.5) out.push(`${detail}: a dark canvas in the light theme`);
  if (ratio < 4.5) out.push(`${detail}: the text does not contrast with what is behind it`);
  if (setup.dark && luminance(painted.text) <= bgL) out.push(`${detail}: dark text in the dark theme`);
  if (!setup.dark && luminance(painted.text) >= bgL) out.push(`${detail}: light text in the light theme`);
  return out;
}
async function themedPage(browser: import('@playwright/test').Browser, setup: ThemeSetup) {
  const context = await browser.newContext({ colorScheme: setup.colorScheme });
  if (process.env.G17_MUTANT_STRIP_COLOR_SCHEME === '1') {
    // Manual mutation check only (README): every srcdoc loses its color-scheme declarations, the
    // way a frame that does not follow the theme looks. G17 must then fail.
    await context.addInitScript(() => {
      const strip = (html: string) => html.replace(/color-scheme\s*:[^;}"']*;?/gi, '').replace(/<meta[^>]*name=["']?color-scheme[^>]*>/gi, '');
      const desc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'srcdoc')!;
      Object.defineProperty(HTMLIFrameElement.prototype, 'srcdoc', { ...desc, set(v: string) { desc.set!.call(this, strip(String(v))); } });
      const setAttribute = Element.prototype.setAttribute;
      Element.prototype.setAttribute = function (name: string, value: string) {
        return setAttribute.call(this, name, this instanceof HTMLIFrameElement && name.toLowerCase() === 'srcdoc' ? strip(String(value)) : value);
      };
    });
  }
  const page = await context.newPage();
  await open(page);
  await page.evaluate(theme => { if (theme) document.documentElement.setAttribute('data-theme', theme); }, setup.dataTheme);
  return { context, page };
}

test('G17 the frame follows the app theme: what it paints behind its text matches the theme and the text contrasts', async ({ browser }) => {
  const program = ['root = Answer([h, t])', 'h = Heading("Theme check heading")', 't = Text("A paragraph of example text that must stay readable.")'].join('\n');
  for (const setup of THEME_SETUPS) {
    const { context, page } = await themedPage(browser, setup);
    await render(page, answer(program), true);
    const frame = await answerFrame(page);
    await expect.poll(() => frame.evaluate(() => document.querySelector('#answer')?.textContent ?? '')).toContain('Theme check heading');
    await page.waitForTimeout(300);
    await test.info().attach(`G17 ${setup.label}`, { body: await page.locator(FRAME).screenshot(), contentType: 'image/png' });
    expect(await themeFailures(page, setup)).toEqual([]);
    await context.close();
  }
});

test('G17 control: the theme check is red for a frame that does not follow the theme (harness-only frame)', async ({ browser }) => {
  // A sandboxed srcdoc frame that draws dark-theme text on a transparent body and declares no colour
  // scheme. In a dark embedder (color-scheme: dark) Chromium paints it on an opaque light canvas:
  // the unreadable answer of the failure list. The check above must catch it.
  const setup = THEME_SETUPS[1];
  const { context, page } = await themedPage(browser, setup);
  await page.evaluate(() => {
    const f = document.createElement('iframe');
    f.id = 'g17-mutant';
    f.setAttribute('sandbox', 'allow-scripts');
    f.style.cssText = 'width: 600px; height: 80px; border: 0;';
    f.srcdoc = '<!doctype html><style>body{margin:8px;background:transparent;color:#e8e8e8;font:bold 16px sans-serif}</style><p>Theme check heading</p>';
    document.body.append(f);
  });
  await page.waitForTimeout(500);
  await test.info().attach('G17 mutant frame', { body: await page.locator('#g17-mutant').screenshot(), contentType: 'image/png' });
  const failures = await themeFailures(page, setup, '#g17-mutant');
  expect(failures.length, 'the G17 check did not catch a frame painted on a light canvas in the dark theme').toBeGreaterThan(0);
  await context.close();
});
