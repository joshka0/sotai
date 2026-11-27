// AF21 PR4: the print document keeps working. Headings, lists, tables, code, an uploaded image inlined as a
// data: URI, task lists, wide-table marks, the export stylesheet, safe links, and the PDF with its header/footer.
import { chromium } from 'playwright';
import { describe, expect, it } from 'vitest';
import { printWorld, pageRoute, storedPage, ticketRoute } from './printFixture.ts';
import type { Person, World } from './world.ts';

const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const EXPORT_CSS = '.sotai-export h2 { color: rgb(1, 2, 3); }';

const HEADER = '<span>Gate print header {{title}}</span>';

const FOOTER = '<span>Gate print footer {{page}}/{{pages}}</span>';

const LINKS = {
  http: 'http://example.com/plain',
  https: 'https://acme.example/path?q=1#frag',
  mailto: 'mailto:someone@example.com',
  fragment: '#section-two',
  relative: '/s/elsewhere/page',
  relativePlain: 'elsewhere/plain-page',
};

async function uploadImage(w: World, space: string, pageId: string): Promise<string> {
  const form = new FormData();
  form.append('pageId', pageId);
  form.append('file', new Blob([PNG_1X1], { type: 'image/png' }), 'pixel.png');

  const response = await fetch(`${w.base}/api/spaces/${space}/assets`, {
    method: 'POST',
    body: form,
    headers: { Origin: w.base, Cookie: w.admin.cookie, 'x-sotai-expected-principal': `user:${w.admin.id}` },
  });

  const text = await response.text();

  if (response.status !== 201) throw new Error(`fixture image upload: HTTP ${response.status} ${text.slice(0, 200)}`);
  const body = JSON.parse(text);
  const url = Object.values(body).find((v) => typeof v === 'string' && v.includes(`/files/${space}/`)) as string | undefined;

  if (!url) throw new Error(`fixture image upload: no /files/ URL in ${text.slice(0, 200)}`);

  return url;
}

async function documentPage(w: World): Promise<{ id: string; space: string; viewer: Person; image: string }> {
  const { viewer } = await printWorld();
  const own = await w.space(w.admin, 'Print document space');
  await w.grant(own, 'user', viewer.id, 'viewer');

  const appearance = await w.http(
    `/api/spaces/${own}/appearance`,
    'PUT',
    {
      changes: [
        { file: 'export.css', content: EXPORT_CSS, etag: null },
        { file: 'pdf-header.html', content: HEADER, etag: null },
        { file: 'pdf-footer.html', content: FOOTER, etag: null },
      ],
    },
    w.as(w.admin),
  );

  if (appearance.status !== 200) throw new Error(`fixture appearance: HTTP ${appearance.status} ${appearance.text.slice(0, 200)}`);
  // 'repo' mode puts uploads under /files/<space>/, the files the print renderer inlines.
  const mode = await w.http(`/api/spaces/${own}/asset-mode`, 'PUT', { assetMode: 'repo' }, w.as(w.admin));

  if (mode.status !== 200) throw new Error(`fixture asset mode: HTTP ${mode.status} ${mode.text.slice(0, 200)}`);
  const placeholder = await storedPage(w, own, 'Print document', '# placeholder\n');
  const image = await uploadImage(w, own, placeholder.id);

  const markdown = [
    '# Print heading one',
    '',
    '## Section two',
    '',
    '- bullet alpha',
    '- bullet beta',
    '',
    '1. ordered first',
    '2. ordered second',
    '',
    '- [x] task done',
    '- [ ] task open',
    '',
    '| A | B |',
    '| --- | --- |',
    '| cell a1 | cell b1 |',
    '',
    '| c1 | c2 | c3 | c4 | c5 | c6 | c7 |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    '| w1 | w2 | w3 | w4 | w5 | w6 | w7 |',
    '',
    '```js',
    'const printGate = 42;',
    '```',
    '',
    `![pixel](${image})`,
    '',
    `![inline-pixel](data:image/png;base64,${PNG_1X1.toString('base64')})`,
    '',
    `[link-http](${LINKS.http}) [link-https](${LINKS.https}) [link-mailto](${LINKS.mailto}) [link-fragment](${LINKS.fragment}) [link-relative](${LINKS.relative}) [link-relative-plain](${LINKS.relativePlain})`,
    '',
    '<a href="https://acme.example/raw" id="raw-link">raw-link</a>',
    '',
    'Closing paragraph text.',
    '',
  ].join('\n');

  const put = await w.http(`/api/pages/${placeholder.id}`, 'PUT', { markdown }, w.as(w.admin));

  if (put.status !== 200) throw new Error(`fixture page body: HTTP ${put.status}`);

  return { id: placeholder.id, space: own, viewer, image };
}

async function render(url: string, origin: string, cookie?: string) {
  const browser = await chromium.launch({ headless: true });

  try {
    const context = await browser.newContext();

    if (cookie)
      await context.addCookies(
        cookie
          .split('; ')
          .filter(Boolean)
          .map((c) => ({ name: c.slice(0, c.indexOf('=')), value: c.slice(c.indexOf('=') + 1), url: origin })),
      );
    await context.route('**/*', (route) =>
      route.request().url().startsWith(origin) || route.request().url().startsWith('data:') ? route.continue() : route.abort(),
    );
    const page = await context.newPage();
    const response = await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(500);

    const facts = await page.evaluate(() => {
      const one = (sel: string) => document.querySelector(sel);

      const style = (sel: string, prop: string) => {
        const el = one(sel);

        return el ? getComputedStyle(el).getPropertyValue(prop) : null;
      };

      const img = one('img[alt=pixel]') as HTMLImageElement | null;
      const inline = one('img[alt=inline-pixel]') as HTMLImageElement | null;

      return {
        h1: one('h1')?.textContent ?? null,
        h1FontSize: style('h1', 'font-size'),
        h2Color: style('h2', 'color'),
        thead: style('thead', 'display'),
        ul: document.querySelectorAll('ul li').length,
        ol: document.querySelectorAll('ol li').length,
        tasks: [...document.querySelectorAll('input[type=checkbox]')].map((c) => (c as HTMLInputElement).checked),
        tables: document.querySelectorAll('table').length,
        wide: document.querySelectorAll('table.sotai-wide').length,
        code: one('pre code')?.textContent ?? null,
        imgSrc: img?.getAttribute('src')?.slice(0, 22) ?? null,
        imgLoaded: img ? img.complete && img.naturalWidth > 0 : false,
        inlineSrc: inline?.getAttribute('src')?.slice(0, 22) ?? null,
        inlineLoaded: inline ? inline.complete && inline.naturalWidth > 0 : false,
        links: Object.fromEntries([...document.querySelectorAll('a')].map((a) => [a.textContent ?? '', a.getAttribute('href')])),
        brand: !!one('.instance-brand'),
        text: document.body.innerText,
      };
    });

    return { status: response?.status(), ...facts };
  } finally {
    await browser.close();
  }
}

async function pdfText(bytes: Uint8Array): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: false });
  const doc = await task.promise;
  let out = '';

  for (let i = 1; i <= doc.numPages; i++) out += (await (await doc.getPage(i)).getTextContent()).items.map((it: any) => it.str ?? '').join(' ') + '\n';
  await task.destroy();

  return out;
}

function expectDocument(r: Awaited<ReturnType<typeof render>>, base: string, space: string) {
  expect(r.status).toBe(200);
  expect(r.h1).toBe('Print heading one');
  expect(r.h1FontSize, 'base print stylesheet applies (h1 20pt)').toBe('26.6667px');
  expect(r.h2Color, 'space export stylesheet applies').toBe('rgb(1, 2, 3)');
  expect(r.thead, 'table header repeats').toBe('table-header-group');
  expect(r.ul).toBeGreaterThanOrEqual(4);
  expect(r.ol).toBe(2);
  expect(r.tasks).toEqual([true, false]);
  expect(r.tables).toBe(2);
  expect(r.wide).toBe(1);
  expect(r.code).toContain('const printGate = 42;');
  expect(r.imgSrc, 'uploaded image inlined').toMatch(/^data:image\/png;base64,/);
  expect(r.imgLoaded, 'inlined image renders').toBe(true);
  expect(r.inlineSrc, 'data: image authored in the body').toMatch(/^data:image\/png;base64,/);
  expect(r.inlineLoaded, 'data: image authored in the body renders').toBe(true);
  // The export assembly makes a root-relative href absolute on the docs origin and a path-relative one a /files/<space>/ URL (release/react 9cbc6514); kept as is.
  expect(r.links).toMatchObject({
    'link-http': LINKS.http,
    'link-https': LINKS.https,
    'link-mailto': LINKS.mailto,
    'link-fragment': LINKS.fragment,
    'link-relative': `${base}${LINKS.relative}`,
    'link-relative-plain': `${base}/files/${space}/${LINKS.relativePlain}`,
    'raw-link': 'https://acme.example/raw',
  });
  expect(r.brand).toBe(true);
  expect(r.text).toContain('Closing paragraph text.');
}

describe('AF21 print document', () => {
  it('PR4 the print document renders through the page route: headings, lists, tasks, tables, wide mark, code, image, stylesheets, links', async () => {
    const { w } = await printWorld();
    const doc = await documentPage(w);
    const r = await render(await pageRoute(w, doc.id)(), w.base, doc.viewer.cookie);
    console.log('PR4 page MEASURED', JSON.stringify({ ...r, text: undefined }));
    expectDocument(r, w.base, doc.space);
  }, 180_000);

  it('PR4 the print document renders the same through the ticket URL', async () => {
    const { w } = await printWorld();
    const doc = await documentPage(w);
    const r = await render(await ticketRoute(w, doc.id, doc.viewer)(), w.base);
    console.log('PR4 ticket MEASURED', JSON.stringify({ ...r, text: undefined }));
    expectDocument(r, w.base, doc.space);
  }, 180_000);

  it('PR4 the PDF export still produces a PDF with the body text and the header/footer templates', async () => {
    const { w } = await printWorld();
    const doc = await documentPage(w);
    const response = await fetch(`${w.base}/api/pages/${doc.id}/export.pdf`, { headers: { Cookie: doc.viewer.cookie } });
    const bytes = new Uint8Array(await response.arrayBuffer());
    const head = Buffer.from(bytes.slice(0, 5)).toString('latin1');
    const size = bytes.length;
    const text = response.status === 200 ? await pdfText(bytes.slice()) : '';
    console.log(
      'PR4 pdf MEASURED',
      JSON.stringify({ status: response.status, type: response.headers.get('content-type'), head, bytes: size, text: text.replace(/\s+/g, ' ').slice(0, 600) }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect(head).toBe('%PDF-');
    const flat = text.replace(/\s+/g, ' ');

    for (const s of [
      'Print heading one',
      'Section two',
      'bullet alpha',
      'ordered second',
      'task done',
      'cell a1',
      'w7',
      'const printGate = 42;',
      'link-https',
      'Closing paragraph text.',
      'Gate print header',
      'Gate print footer',
    ]) {
      expect(flat, `PDF text has "${s}"`).toContain(s);
    }
  }, 180_000);
});
