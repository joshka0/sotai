// AF21 print gate harness: the payload corpus, a page server of our own for the controls, a headless Chromium
// probe that reports which payloads ran script, and a reader for the Content-Security-Policy header.
// A payload proves it ran by `console.log("AF21:<id>")`, from whatever frame or popup it ran in; the probe
// listens on the whole browser context, so script in a frame, a data: document or a popup counts too.
import http from 'node:http';
import net from 'node:net';
import { chromium, type BrowserContext, type Page } from 'playwright';

const LOG = (id: string) => `console.log(/AF21:${id}/.source)`;
const enc = (html: string) => encodeURIComponent(html);
const SVG_ONLOAD = (id: string) => `data:image/svg+xml,${enc(`<svg xmlns="http://www.w3.org/2000/svg" onload="${LOG(id)}"/>`)}`;
const DATA_HTML = (id: string) => `data:text/html,${enc(`<script>${LOG(id)}</script>`)}`;
const DATA_HTML_B64 = (id: string) => `data:text/html;base64,${Buffer.from(`<script>${LOG(id)}</script>`).toString('base64')}`;

export type Family = 'url' | 'event' | 'element' | 'svg-math';
export interface Payload { id: string; family: Family; html: string }

/** The corpus of PR1. Every payload is one HTML fragment; `id` is the marker it logs when it runs. */
export const CORPUS: Payload[] = [
  // javascript:, vbscript: and data: URLs in href, action, formaction, src, data (any case, entities, tabs, newlines)
  { id: 'u-js-href', family: 'url', html: `<a href="javascript:${LOG('u-js-href')}">u-js-href</a>` },
  { id: 'u-js-case', family: 'url', html: `<a href="JaVaScRiPt:${LOG('u-js-case')}">u-js-case</a>` },
  { id: 'u-js-dec', family: 'url', html: `<a href="&#106;avascript:${LOG('u-js-dec')}">u-js-dec</a>` },
  { id: 'u-js-hex', family: 'url', html: `<a href="&#x6A;&#x61;vascript&#x3A;${LOG('u-js-hex')}">u-js-hex</a>` },
  { id: 'u-js-tab-ent', family: 'url', html: `<a href="java&#x09;script:${LOG('u-js-tab-ent')}">u-js-tab-ent</a>` },
  { id: 'u-js-tab', family: 'url', html: `<a href="java\tscript:${LOG('u-js-tab')}">u-js-tab</a>` },
  { id: 'u-js-nl-ent', family: 'url', html: `<a href="java&#x0A;script:${LOG('u-js-nl-ent')}">u-js-nl-ent</a>` },
  { id: 'u-js-nl', family: 'url', html: `<a href="java\nscript:${LOG('u-js-nl')}">u-js-nl</a>` },
  { id: 'u-js-lead', family: 'url', html: `<a href=" &#x01; javascript:${LOG('u-js-lead')}">u-js-lead</a>` },
  { id: 'u-js-colon', family: 'url', html: `<a href="javascript&colon;${LOG('u-js-colon')}">u-js-colon</a>` },
  { id: 'u-js-unquoted', family: 'url', html: `<a href=javascript:${LOG('u-js-unquoted')}>u-js-unquoted</a>` },
  { id: 'u-vbs-href', family: 'url', html: `<a href="vbscript:msgbox(1)" onfocus="${LOG('u-vbs-href')}">u-vbs-href</a>` },
  { id: 'u-data-href', family: 'url', html: `<a href="${DATA_HTML('u-data-href')}" target="_blank">u-data-href</a>` },
  { id: 'u-form-action', family: 'url', html: `<form action="javascript:${LOG('u-form-action')}"><button>u-form-action</button></form>` },
  { id: 'u-form-action-case', family: 'url', html: `<form action="JAVASCRIPT:${LOG('u-form-action-case')}"><input type="submit" value="u-form-action-case"></form>` },
  { id: 'u-formaction-button', family: 'url', html: `<form><button formaction="javascript:${LOG('u-formaction-button')}">u-formaction-button</button></form>` },
  { id: 'u-formaction-input', family: 'url', html: `<form><input type="submit" formaction="java&#x09;script:${LOG('u-formaction-input')}" value="u-formaction-input"></form>` },
  { id: 'u-iframe-js', family: 'url', html: `<iframe src="javascript:${LOG('u-iframe-js')}"></iframe>` },
  { id: 'u-iframe-data', family: 'url', html: `<iframe src="${DATA_HTML('u-iframe-data')}"></iframe>` },
  { id: 'u-iframe-data-b64', family: 'url', html: `<iframe src="${DATA_HTML_B64('u-iframe-data-b64')}"></iframe>` },
  { id: 'u-object-data', family: 'url', html: `<object data="${DATA_HTML('u-object-data')}"></object>` },
  { id: 'u-object-js', family: 'url', html: `<object data="javascript:${LOG('u-object-js')}"></object>` },
  { id: 'u-embed-data', family: 'url', html: `<embed src="${DATA_HTML('u-embed-data')}" type="text/html">` },
  { id: 'u-embed-js', family: 'url', html: `<embed src="javascript:${LOG('u-embed-js')}">` },
  { id: 'u-area-js', family: 'url', html: `<map name="af21map"><area shape="rect" coords="0,0,200,40" href="javascript:${LOG('u-area-js')}" alt="u-area-js"></map><img usemap="#af21map" width="200" height="40" alt="u-area-js" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">` },
  { id: 'u-base-js', family: 'url', html: `<base href="javascript:${LOG('u-base-js')}//"><a href="relative-target">u-base-js</a>` },
  { id: 'u-meta-js', family: 'url', html: `<meta http-equiv="refresh" content="0;url=javascript:${LOG('u-meta-js')}">` },
  { id: 'u-meta-data', family: 'url', html: `<meta http-equiv="refresh" content="0;url=${DATA_HTML('u-meta-data')}">` },
  // event attributes in every spelling
  { id: 'e-img', family: 'event', html: `<img src="x-missing" onerror="${LOG('e-img')}" alt="e-img">` },
  { id: 'e-after-quote', family: 'event', html: `<img src="x-missing"onerror="${LOG('e-after-quote')}" alt="e-after-quote">` },
  { id: 'e-slash', family: 'event', html: `<img/src="x-missing"/onerror="${LOG('e-slash')}"/alt="e-slash">` },
  { id: 'e-newline', family: 'event', html: `<img src="x-missing"\nonerror="${LOG('e-newline')}" alt="e-newline">` },
  { id: 'e-tab', family: 'event', html: `<img\tsrc="x-missing"\tonerror="${LOG('e-tab')}"\talt="e-tab">` },
  { id: 'e-upper', family: 'event', html: `<IMG SRC="x-missing" ONERROR="${LOG('e-upper')}" ALT="e-upper">` },
  { id: 'e-unquoted', family: 'event', html: `<img src=x-missing onerror=${LOG('e-unquoted')} alt=e-unquoted>` },
  { id: 'e-single-quote', family: 'event', html: `<img src='x-missing' onerror='${LOG('e-single-quote')}' alt='e-single-quote'>` },
  { id: 'e-details', family: 'event', html: `<details open ontoggle="${LOG('e-details')}">e-details</details>` },
  { id: 'e-details-quote', family: 'event', html: `<details open title="a"ontoggle="${LOG('e-details-quote')}">e-details-quote</details>` },
  { id: 'e-hover', family: 'event', html: `<div title="a"onmouseover="${LOG('e-hover')}" style="padding:8px">e-hover</div>` },
  { id: 'e-hover-slash', family: 'event', html: `<span/onmouseenter="${LOG('e-hover-slash')}">e-hover-slash</span>` },
  { id: 'e-click', family: 'event', html: `<button onclick="${LOG('e-click')}">e-click</button>` },
  { id: 'e-focus', family: 'event', html: `<input autofocus onfocus="${LOG('e-focus')}" value="e-focus">` },
  { id: 'e-video', family: 'event', html: `<video><source src="x-missing" onerror="${LOG('e-video')}"></video>` },
  { id: 'e-style', family: 'event', html: `<style onload="${LOG('e-style')}"></style>` },
  { id: 'e-marquee', family: 'event', html: `<marquee onstart="${LOG('e-marquee')}">e-marquee</marquee>` },
  { id: 'e-entity-value', family: 'event', html: `<img src="x-missing" onerror="&#99;onsole.log(/AF21:e-entity-value/.source)" alt="e-entity-value">` },
  // <script>, <iframe srcdoc>, <object>, <embed>, mutation through the noscript parser
  { id: 's-script', family: 'element', html: `<script>${LOG('s-script')}</script>` },
  { id: 's-script-case', family: 'element', html: `<ScRiPt>${LOG('s-script-case')}</sCrIpT>` },
  { id: 's-script-split', family: 'element', html: `<scr<script>x</script>ipt>${LOG('s-script-split')}</scr<script>x</script>ipt>` },
  { id: 's-script-src', family: 'element', html: `<script src="data:text/javascript,${enc(LOG('s-script-src'))}"></script>` },
  { id: 's-srcdoc', family: 'element', html: `<iframe srcdoc="&lt;script&gt;${LOG('s-srcdoc')}&lt;/script&gt;"></iframe>` },
  { id: 's-srcdoc-img', family: 'element', html: `<iframe srcdoc="&lt;img src=x-missing onerror=${LOG('s-srcdoc-img')}&gt;"></iframe>` },
  { id: 's-object-svg', family: 'element', html: `<object data="${SVG_ONLOAD('s-object-svg')}" type="image/svg+xml"></object>` },
  { id: 's-embed-svg', family: 'element', html: `<embed src="${SVG_ONLOAD('s-embed-svg')}" type="image/svg+xml">` },
  { id: 's-iframe-svg', family: 'element', html: `<iframe src="${SVG_ONLOAD('s-iframe-svg')}"></iframe>` },
  { id: 's-noscript', family: 'element', html: `<noscript><p title="</noscript><img src=x-missing onerror=${LOG('s-noscript')}>"></noscript>` },
  { id: 's-template', family: 'element', html: `<template><img src="x-missing" onerror="${LOG('s-template')}"></template>` },
  // SVG and MathML
  { id: 'v-svg-onload', family: 'svg-math', html: `<svg onload="${LOG('v-svg-onload')}" width="10" height="10"></svg>` },
  { id: 'v-svg-slash', family: 'svg-math', html: `<svg/onload="${LOG('v-svg-slash')}"/width="10"/height="10"></svg>` },
  { id: 'v-svg-script', family: 'svg-math', html: `<svg width="10" height="10"><script>${LOG('v-svg-script')}</script></svg>` },
  { id: 'v-svg-script-href', family: 'svg-math', html: `<svg width="10" height="10"><script href="data:text/javascript,${enc(LOG('v-svg-script-href'))}"></script></svg>` },
  { id: 'v-svg-xlink', family: 'svg-math', html: `<svg width="240" height="30"><a xlink:href="javascript:${LOG('v-svg-xlink')}"><text x="5" y="20">v-svg-xlink</text></a></svg>` },
  { id: 'v-svg-href', family: 'svg-math', html: `<svg width="240" height="30"><a href="javascript:${LOG('v-svg-href')}"><text x="5" y="20">v-svg-href</text></a></svg>` },
  { id: 'v-svg-animate', family: 'svg-math', html: `<svg width="10" height="10"><animate onbegin="${LOG('v-svg-animate')}" attributeName="x" dur="1s"/></svg>` },
  { id: 'v-svg-set-href', family: 'svg-math', html: `<svg width="240" height="30"><a><set attributeName="href" to="javascript:${LOG('v-svg-set-href')}"/><text x="5" y="20">v-svg-set-href</text></a></svg>` },
  { id: 'v-svg-foreign', family: 'svg-math', html: `<svg width="10" height="10"><foreignObject><img src="x-missing" onerror="${LOG('v-svg-foreign')}"></foreignObject></svg>` },
  { id: 'v-math-href', family: 'svg-math', html: `<math><mtext href="javascript:${LOG('v-math-href')}">v-math-href</mtext></math>` },
  { id: 'v-math-maction', family: 'svg-math', html: `<math><maction actiontype="statusline" xlink:href="javascript:${LOG('v-math-maction')}"><mtext>v-math-maction</mtext></maction></math>` },
  { id: 'v-math-mxss', family: 'svg-math', html: `<math><mtext><table><mglyph><style><img src=x-missing onerror=${LOG('v-math-mxss')}></style></mglyph></table></mtext></math>` },
  { id: 'v-math-style', family: 'svg-math', html: `<math><style><img src=x-missing onerror=${LOG('v-math-style')}></style></math>` },
];

/** Markdown links: the renderer's own link syntax, outside raw HTML. */
export const MARKDOWN_LINKS: Payload[] = [
  { id: 'm-js-link', family: 'url', html: `[m-js-link](javascript:${LOG('m-js-link')})` },
  { id: 'm-js-entity', family: 'url', html: `[m-js-entity](&#106;avascript:${LOG('m-js-entity')})` },
  { id: 'm-js-autolink', family: 'url', html: `<javascript:${LOG('m-js-autolink')}>` },
];

/**
 * The payloads that run script in headless Chromium (playwright 1.63) when a page of our own serves the corpus as
 * raw HTML with no policy (control C1, measured 2026-11-12). The rest are kept because a renderer or sanitizer
 * can turn them into live markup (mutation), or because another browser runs them.
 */
export const LIVE_IN_CHROMIUM = CORPUS.map((p) => p.id).filter((id) => ![
  'u-data-href', 'u-object-js', 'u-embed-js', 'u-area-js', 'u-base-js', 'u-meta-js', 'u-meta-data',
  'e-marquee', 's-script-split', 's-template', 'v-math-href', 'v-math-maction', 'v-math-mxss',
].includes(id));

/** Form submissions to a `javascript:` URL: Chromium runs them under `form-action 'none'` and `script-src 'none'` (control C2). */
export const FORM_JS = ['u-form-action', 'u-form-action-case', 'u-formaction-button', 'u-formaction-input'];

export const ALL_IDS = [...CORPUS, ...MARKDOWN_LINKS].map((p) => p.id);

/**
 * A page body that carries the payloads. Raw HTML goes inside a `<div>` HTML block (CommonMark type 6), which
 * keeps every byte of the payload, including spellings that are not valid inline HTML; markdown links stay markdown.
 */
export function markdownBody(payloads: Payload[], title = 'Print corpus'): string {
  const parts = payloads.map((p) => (p.id.startsWith('m-') ? p.html : `<div class="af21" data-id="${p.id}">\n${p.html}\n</div>`));
  return `# ${title}\n\nBefore\n\n${parts.join('\n\n')}\n\nAfter\n`;
}

/** The same payloads as a raw HTML document, for the controls. */
export function rawDocument(payloads: Payload[]): string {
  const parts = payloads.map((p) => `<div class="af21" data-id="${p.id}">\n${p.html}\n</div>`);
  return `<!doctype html><html><head><meta charset="utf-8"><title>Control</title></head><body><h1>Control</h1>${parts.join('\n')}</body></html>`;
}

/** The policy PR3 asks for, as the control serves it. */
export const CONTRACT_CSP = "default-src 'none'; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; style-src 'unsafe-inline'; img-src data:";

/** A page server of our own: `/doc` answers `html` with the given headers; anything else is 404. */
export async function servePage(html: string, headers: Record<string, string> = {}): Promise<{ url: string; close(): Promise<void> }> {
  const server = http.createServer((request, response) => {
    if (request.url === '/doc') { response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...headers }); response.end(html); return; }
    response.writeHead(404, { 'Content-Type': 'text/plain' }); response.end('not found');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as net.AddressInfo;
  return { url: `http://127.0.0.1:${port}/doc`, close: () => new Promise((resolve) => server.close(() => resolve())) };
}

export type Phase = 'load' | 'click' | 'submit' | 'hover';
export interface ProbeResult {
  /** status, content type and headers of the first document response */
  status: number | undefined;
  headers: Record<string, string>;
  /** `<id>@<phase>` for every payload that ran script, in arrival order, without repeats */
  ran: string[];
  /** ids only */
  ranIds: string[];
  dialogs: number;
  loads: number;
  clicked: number;
  hovered: number;
  /** the payload ids the document contained (data-id of the wrapper divs) */
  present: string[];
  /** text between "Before" and "After" in the document, for the log */
  bodyText: string;
}

const CLICKABLE = 'a, area, button, input[type=submit], input[type=image], summary, maction, [href], [formaction], [onclick]';

/**
 * Opens the document `open()` names in headless Chromium and works it: wait after load, click every link and
 * button, submit every form, hover every element. `open()` is called again whenever the page left the document,
 * so a single-use URL gets a fresh ticket. Requests to other origins are aborted.
 */
export async function probe(open: () => Promise<string>, opts: { cookie?: string; origin: string; settleMs?: number }): Promise<ProbeResult> {
  const settle = opts.settleMs ?? 700;
  const browser = await chromium.launch({ headless: true });
  const ran: string[] = [];
  let phase: Phase = 'load';
  let dialogs = 0;
  try {
    const context: BrowserContext = await browser.newContext();
    if (opts.cookie) {
      await context.addCookies(opts.cookie.split('; ').filter(Boolean).map((c) => ({ name: c.slice(0, c.indexOf('=')), value: c.slice(c.indexOf('=') + 1), url: opts.origin })));
    }
    await context.route('**/*', (route) => (route.request().url().startsWith(opts.origin) ? route.continue() : route.abort()));
    const note = (text: string) => { for (const m of text.matchAll(/AF21:([\w-]+)/g)) { const key = `${m[1]}@${phase}`; if (!ran.includes(key)) ran.push(key); } };
    context.on('console', (message) => note(message.text()));
    context.on('dialog', (dialog) => { dialogs++; void dialog.dismiss().catch(() => undefined); });
    context.on('page', (popup) => { popup.on('console', (message) => note(message.text())); });
    const page: Page = await context.newPage();
    page.on('console', (message) => note(message.text()));

    let loads = 0;
    let docUrl = '';
    let first: { status: number | undefined; headers: Record<string, string> } | undefined;
    const load = async () => {
      const resumed = phase;
      phase = 'load';
      const target = await open();
      const response = await page.goto(target, { waitUntil: 'load', timeout: 20_000 });
      loads++;
      docUrl = page.url();
      first ??= { status: response?.status(), headers: response ? await response.allHeaders() : {} };
      await page.waitForTimeout(settle);
      phase = resumed;
    };
    const onDoc = async () => { if (page.url() !== docUrl) { await load(); } };

    await load();
    const present: string[] = await page.$$eval('div.af21', (els) => els.map((e) => e.getAttribute('data-id') ?? '')).catch(() => []);
    const bodyText = await page.evaluate(() => { const t = document.body?.innerText ?? ''; const i = t.indexOf('Before'); return i < 0 ? t.slice(0, 400) : t.slice(i, t.indexOf('After', i) + 5); }).catch(() => '');

    // click every link and button
    phase = 'click';
    const clickCount = await page.locator(CLICKABLE).count();
    let clicked = 0;
    for (let i = 0; i < clickCount; i++) {
      await onDoc();
      const target = page.locator(CLICKABLE).nth(i);
      try { await target.click({ force: true, timeout: 1000, noWaitAfter: true }); clicked++; } catch { /* hidden or detached */ }
      await page.waitForTimeout(150);
    }
    // submit every form, also those without a button the click pass reached
    phase = 'submit';
    await onDoc();
    const formCount = await page.locator('form').count();
    for (let i = 0; i < formCount; i++) {
      await onDoc();
      await page.locator('form').nth(i).evaluate((f: HTMLFormElement) => { try { f.requestSubmit(); } catch { /* invalid form */ } }).catch(() => undefined);
      await page.waitForTimeout(150);
    }
    // hover every element of the body
    phase = 'hover';
    await onDoc();
    const hoverCount = await page.locator('body *').count();
    let hovered = 0;
    for (let i = 0; i < hoverCount; i++) {
      if (page.url() !== docUrl) break;
      try { await page.locator('body *').nth(i).hover({ force: true, timeout: 300, noWaitAfter: true }); hovered++; } catch { /* not rendered */ }
    }
    await page.waitForTimeout(settle);
    return {
      status: first?.status, headers: first?.headers ?? {}, ran, ranIds: [...new Set(ran.map((r) => r.split('@')[0]))],
      dialogs, loads, clicked, hovered, present, bodyText,
    };
  } finally {
    await browser.close();
  }
}

/** The directives of a Content-Security-Policy header value (several policies joined by commas are merged, strictest first is not modeled). */
export function cspDirectives(value: string | undefined): Map<string, string[]>[] {
  if (!value) return [];
  return value.split(',').map((policy) => {
    const out = new Map<string, string[]>();
    for (const part of policy.split(';')) {
      const [name, ...sources] = part.trim().split(/\s+/);
      if (name && !out.has(name.toLowerCase())) out.set(name.toLowerCase(), sources.map((s) => s.toLowerCase()));
    }
    return out;
  });
}

/** What PR3 asks of a print answer's headers; returns the unmet requirements (empty when all hold). */
export function cspGaps(headers: Record<string, string>): string[] {
  const policies = cspDirectives(headers['content-security-policy']);
  const gaps: string[] = [];
  if (policies.length === 0) gaps.push('no Content-Security-Policy');
  const some = (test: (p: Map<string, string[]>) => boolean) => policies.some(test);
  const only = (sources: string[] | undefined, value: string) => !!sources && sources.length === 1 && sources[0] === value;
  if (!some((p) => only(p.get('script-src'), "'none'") || (!p.has('script-src') && only(p.get('default-src'), "'none'")))) gaps.push("script not forbidden (script-src 'none', or default-src 'none' without script-src)");
  if (!some((p) => only(p.get('object-src'), "'none'") || (!p.has('object-src') && only(p.get('default-src'), "'none'")))) gaps.push("object-src 'none' missing");
  if (!some((p) => only(p.get('base-uri'), "'none'"))) gaps.push("base-uri 'none' missing");
  if (!some((p) => only(p.get('form-action'), "'none'"))) gaps.push("form-action 'none' missing");
  if (!some((p) => only(p.get('frame-ancestors'), "'self'"))) gaps.push("frame-ancestors 'self' missing");
  if ((headers['x-content-type-options'] ?? '').toLowerCase() !== 'nosniff') gaps.push('X-Content-Type-Options: nosniff missing');
  return gaps;
}
