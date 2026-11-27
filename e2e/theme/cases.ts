import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { z } from 'zod';
import { redact } from './stack.ts';
import { OPS, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { API } from './api.ts';
import { BrowserGate } from './browser.ts';
import { type Fixture, type Mode, pairs, contrast, states, surfaces, stateSurfaceFailure } from './fixtures.ts';
import { type Case, note, save, Prerequisite } from './evidence.ts';

export const screens = [
  'sign-in',
  'first-account',
  'start-screen',
  'text',
  'editor',
  'menu',
  'settings',
  'toast',
  'table',
  'board',
  'admin',
  'public',
  'share',
];

export const comparisons: { colours: Map<Mode, unknown>; content: unknown; exports: Map<string, string> } = {
  colours: new Map(),
  content: undefined,
  exports: new Map(),
};

export async function exportText(api: API, format: 'pdf' | 'docx') {
  const response = await api.raw(`/api/pages/${api.page}/export.${format}`);
  assert.equal(response.status, 200, `${format} export`);
  fs.writeFileSync(path.join(api.folder, `export-specimen.${format}`), response.bytes);

  if (format === 'docx') {
    const zip = await JSZip.loadAsync(response.bytes);
    const document = zip.file('word/document.xml');
    assert.ok(document, 'DOCX body part');
    const xml = await document.async('string');
    const text = [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((m) => m[1]).join(' ');
    const metadata = (await zip.file('docProps/core.xml')?.async('string')) ?? '';

    const contentStyles = [...xml.matchAll(/<w:r[ >][\s\S]*?<\/w:r>/g)]
      .filter((m) => /Approved|Yellow cell|Caution/i.test(m[0]))
      .map((m) => m[0].match(/<w:(?:color|shd|highlight)\b[^>]*>/g) ?? []);

    return { text, branding: text + '\n' + metadata, xml, contentStyles };
  }

  const loading = getDocument({ data: new Uint8Array(response.bytes), useSystemFonts: true });
  const pdf = await loading.promise;

  try {
    const texts: string[] = [];
    const contentStyles: { text: string; fill: unknown }[] = [];

    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const text = await page.getTextContent();
      texts.push(text.items.map((item) => ('str' in item ? item.str : '')).join(' '));
      const operators = await page.getOperatorList();
      let fill: unknown = null;
      const runs: { text: string; fill: unknown }[] = [];

      for (let i = 0; i < operators.fnArray.length; i++) {
        if (operators.fnArray[i] === OPS.setFillRGBColor) fill = operators.argsArray[i];

        if (operators.fnArray[i] !== OPS.showText) continue;
        const args: unknown = operators.argsArray[i];

        if (!Array.isArray(args) || !Array.isArray(args[0])) continue;

        const words = args[0]
          .map((glyph: unknown) => (typeof glyph === 'object' && glyph && 'unicode' in glyph && typeof glyph.unicode === 'string' ? glyph.unicode : ''))
          .join('');

        const previous = runs.at(-1);

        if (previous && JSON.stringify(previous.fill) === JSON.stringify(fill)) previous.text += words;
        else runs.push({ text: words, fill });
      }

      for (const run of runs)
        for (const word of ['Approved', 'Yellow cell', 'Caution'])
          if (run.text.toLowerCase().includes(word.toLowerCase())) contentStyles.push({ text: word, fill: run.fill });
    }

    const metadata = await pdf.getMetadata();

    return { text: texts.join('\n'), branding: texts.join('\n') + '\n' + JSON.stringify(metadata.info), xml: '', contentStyles };
  } finally {
    await loading.destroy();
  }
}

export function themeCases(api: API, browser: BrowserGate, f: Fixture, defaultFont: string): Case[] {
  const cases: Case[] = [];
  const test = (id: string, name: string, run: () => Promise<void>) => cases.push({ id, name: `${f.key} ${name}`, run });

  for (const mode of ['light', 'dark'] as const) {
    for (const screen of screens) test('T1', `${mode} ${screen} chrome`, () => browser.chrome(f, mode, screen));

    for (const location of ['browser-title', 'sign-in', 'first-account', 'start-screen', 'header', 'og', 'public', 'share'])
      test('T2', `${mode} name in ${location}`, () => browser.brand(f, mode, location));
    test('T3', `${mode} logo and favicon bytes`, () => browser.assets(f, mode));
    test('T3', `${mode} first-run logo bytes`, () => browser.startLogo(f, mode));
    test('T4', `${mode} computed and loaded font`, () => browser.font(f, mode, defaultFont));

    for (const choice of ['light', 'dark', 'system'] as const) test('T5', `system ${mode}, choice ${choice}`, () => browser.modes(f, mode, choice));
    test('C1', `${mode} content palette`, async () => {
      const colours = await browser.contentColours(mode);
      save(browser.folder, `${f.key}-${mode}-content-colours.json`, colours);

      if (f.key === 'neutral') comparisons.colours.set(mode, colours);
      else {
        assert.ok(comparisons.colours.has(mode), 'neutral content control missing');
        assert.deepEqual(colours, comparisons.colours.get(mode), 'theme changed content palette');
      }
    });
  }

  test('T5', 'table explicit dark follows data-theme without .dark', () => browser.grid(f));

  for (const format of ['pdf', 'docx'] as const)
    test('T2', `name in ${format} export`, async () => {
      const exported = await exportText(api, format);
      save(browser.folder, `${f.key}-${format}-brand.json`, exported);
      assert.ok(exported.branding.includes(f.theme.name), `${format} missing theme name`);
      assert.ok(!/\bFolio\b/i.test(exported.branding), `${format} contains legacy Folio name`);

      if (f.key === 'brand') assert.ok(!/\bSotai\b/i.test(exported.branding), `${format} contains default Sotai name`);
    });
  test('T2', 'name in real MCP initialize instructions', async () => {
    const instructions = await api.instructions();
    save(browser.folder, `${f.key}-mcp-instructions.json`, { instructions });
    assert.ok(instructions.includes(f.theme.name), 'MCP instructions missing theme name');
    assert.ok(!/\bFolio\b/i.test(instructions), 'legacy Folio in MCP instructions');
  });
  test('C2', 'text, table, board, attachment and markdown export unchanged', async () => {
    const snap = await api.snapshot();

    // Fresh databases allocate page, row and view ids and write timestamps. Column ids and cell keys are content.
    const table = z
      .object({
        meta: z.object({ id: z.string(), space: z.string(), updatedAt: z.string() }).passthrough(),
        columns: z.array(z.record(z.string(), z.unknown())),
        rows: z.array(z.object({ id: z.string() }).passthrough()),
        views: z.array(z.object({ id: z.string() }).passthrough()),
      })
      .passthrough()
      .parse(snap.table);

    const { id: pageId, space: spaceId, updatedAt, ...meta } = table.meta;
    const canonical = { ...table, meta, rows: table.rows.map(({ id, ...row }) => row), views: table.views.map(({ id, ...view }) => view) };
    assert.deepEqual(
      canonical.columns.map((column) => column.id),
      ['name', 'status'],
      'table column identities changed',
    );
    const board = { ...snap.board, elements: snap.board.elements.map(({ updated, version, versionNonce, ...element }) => element) };
    const value = { ...snap, board, table: canonical };
    save(browser.folder, `${f.key}-content.json`, value);
    assert.equal(typeof value.markdown, 'string', 'stored text observer');
    assert.ok(value.board.elements.length, 'stored board observer');

    if (f.key === 'neutral') comparisons.content = value;
    else {
      assert.ok(comparisons.content, 'neutral content control missing');
      assert.deepEqual(value, comparisons.content, 'theme changed content');
    }
  });

  for (const format of ['pdf', 'docx'] as const)
    test('C2', `${format} export content unchanged`, async () => {
      const exported = await exportText(api, format);
      assert.ok(exported.text.includes('Stored body 742901'), 'export lost body control');
      assert.ok(exported.contentStyles.length, 'export content colour observer found no status, cell or callout');

      const content = exported.text
        .replaceAll(f.theme.name, '<brand>')
        .replaceAll('Sotai', '<brand>')
        .replaceAll('Sotai', '<brand>')
        .replace(/\s+/g, ' ')
        .trim();

      save(browser.folder, `${f.key}-${format}-content.json`, { content, contentStyles: exported.contentStyles });

      if (f.key === 'neutral') comparisons.exports.set(format, JSON.stringify({ content, contentStyles: exported.contentStyles }));
      else {
        assert.ok(comparisons.exports.has(format), 'neutral export control missing');
        assert.equal(
          JSON.stringify({ content, contentStyles: exported.contentStyles }),
          comparisons.exports.get(format),
          'export content or fixed colours changed',
        );
      }
    });

  return cases;
}

export function validationCases(api: API, f: Fixture): Case[] {
  const cases: Case[] = [];
  const test = (id: string, name: string, run: () => Promise<void>) => cases.push({ id, name: `${f.key} ${name}`, run });

  async function probe(name: string, mutate: (theme: Record<string, unknown>) => void, expected: RegExp) {
    const theme: Record<string, unknown> = structuredClone(f.theme);
    mutate(theme);
    const file = path.join(path.dirname(f.file), `${name}.json`);
    fs.writeFileSync(file, JSON.stringify(theme));
    await api.stack.stop();
    const begin = fs.existsSync(api.stack.logFile) ? fs.statSync(api.stack.logFile).size : 0;
    const outcome = await api.stack.start(file, 100, true);
    await api.stack.stop();
    const log = fs.readFileSync(api.stack.logFile, 'utf8').slice(begin);
    save(api.folder, `${f.key}-${name}-validation.json`, { outcome, diagnostic: log });
    assert.equal(outcome.ready, false, `${name}: invalid theme was served`);
    assert.ok(outcome.code !== 0 && outcome.code !== null, 'startup must refuse, not time out or be killed');
    assert.match(log, expected, 'startup error must name the failing field');
  }

  for (const [name, mutate, diagnostic] of [
    [
      'missing-token',
      (t: Record<string, unknown>) => {
        const light = structuredClone(f.theme.light);
        Reflect.deleteProperty(light, 'accent');
        t.light = light;
      },
      /accent/i,
    ],
    [
      'bad-colour',
      (t: Record<string, unknown>) => {
        t.light = { ...f.theme.light, accent: 'definitely-not-a-colour' };
      },
      /accent|colou?r/i,
    ],
    [
      'missing-logo',
      (t: Record<string, unknown>) => {
        t.logo = 'missing-logo.svg';
      },
      /missing-logo|logo/i,
    ],
    [
      'unknown-key',
      (t: Record<string, unknown>) => {
        t.unexpectedThemeKey = true;
      },
      /unexpectedThemeKey/i,
    ],
    [
      'unknown-nested-key',
      (t: Record<string, unknown>) => {
        t.light = { ...f.theme.light, unrecognizedColour: '#112233' };
      },
      /unrecognizedColour/i,
    ],
  ] as const)
    test('V1', name, () => probe(name, mutate, diagnostic));

  function contrastDiagnostic(name: string, mutated: Fixture['theme']['light']) {
    const report = z.object({ diagnostic: z.string() }).parse(JSON.parse(fs.readFileSync(path.join(api.folder, `${f.key}-${name}-validation.json`), 'utf8')));
    const diagnostic = String(report.diagnostic);
    const failing = pairs().filter(([x, y, minimum]) => contrast(mutated[x], mutated[y]) < minimum);
    assert.ok(
      failing.some(([x, y]) => diagnostic.includes(x) && diagnostic.includes(y)),
      'diagnostic must name an actually failing pair',
    );
    const ratios = [...diagnostic.matchAll(/(?:ratio\s*[:=]?\s*)(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*:\s*1/gi)].map((m) => Number(m[1] ?? m[2]));
    assert.ok(
      failing.some(([x, y]) => ratios.some((ratio) => Math.abs(ratio - contrast(mutated[x], mutated[y])) < 0.03)),
      'diagnostic must include the measured contrast ratio',
    );
  }

  for (const mode of ['light', 'dark'] as const)
    for (const [a, b, min] of pairs())
      test('V2', `${mode} ${a}/${b} minimum ${min}`, async () => {
        const state = states.find((state) => state === a);
        const surface = surfaces.find((surface) => surface === b);
        const palette = state && surface ? stateSurfaceFailure(f.theme[mode], state, surface) : { ...f.theme[mode], [a]: f.theme[mode][b] };
        await probe(
          `contrast-${mode}-${a}-${b}`,
          (t) => {
            t[mode] = palette;
          },
          new RegExp(`${a}|${b}`, 'i'),
        );
        contrastDiagnostic(`contrast-${mode}-${a}-${b}`, palette);
      });

  for (const [role, token, colour, minimum, lower] of [
    ['text', 'foreground', '#777777', 4.5, 4],
    ['border', 'border', '#959595', 3, 2.9],
  ] as const)
    test('V2', `light ${role} just below ${minimum}:1 is refused`, async () => {
      const palette = { ...f.theme.light, background: '#ffffff', surface: '#ffffff', 'surface-muted': '#ffffff', selection: '#ffffff', [token]: colour };
      const ratio = contrast(palette[token], palette.background);
      assert.ok(ratio > lower && ratio < minimum, 'near-AA fixture control');
      const name = `near-aa-${role}`;
      await probe(
        name,
        (theme) => {
          theme.light = palette;
        },
        new RegExp(token, 'i'),
      );
      contrastDiagnostic(name, palette);
    });

  for (const vector of ['name', 'token', 'logo'] as const)
    test('V3', `${vector} cannot execute script or markup`, async () => {
      const theme = structuredClone(f.theme);
      const attack = '<img src=x onerror="window.__themeInjected=1"><script>window.__themeInjected=1</script>';

      if (vector === 'name') theme.name = attack;

      if (vector === 'token') theme.light.accent = `#112233;}</style>${attack}`;

      if (vector === 'logo') {
        fs.writeFileSync(
          path.join(path.dirname(f.file), 'unsafe-logo.svg'),
          '<svg xmlns="http://www.w3.org/2000/svg" onload="window.__themeInjected=1"><script>window.__themeInjected=1</script><foreignObject><img xmlns="http://www.w3.org/1999/xhtml" src="x" onerror="window.__themeInjected=1"/></foreignObject></svg>',
        );
        theme.logo = 'unsafe-logo.svg';
      }

      const file = path.join(path.dirname(f.file), `unsafe-${vector}.json`);
      fs.writeFileSync(file, JSON.stringify(theme));
      await api.stack.stop();
      const outcome = await api.stack.start(file, 100, true);

      if (!outcome.ready) {
        assert.ok(outcome.code !== 0 && outcome.code !== null);
        note('unsafe theme rejected before listen');

        return;
      }

      const browser = new BrowserGate(api, api.folder);
      await browser.open();

      try {
        const page = await browser.page('light', vector === 'logo');

        if (vector === 'logo') await browser.screen(page, 'text');
        else await browser.goto(page, '/', 'input[type="email"]');

        const state = await page.evaluate(() => ({
          injected: Reflect.get(window, '__themeInjected'),
          hostile: [...document.querySelectorAll('[onerror],[onload],script')].some((el) => el.outerHTML.includes('__themeInjected')),
        }));

        save(api.folder, `${f.key}-${vector}-injection.json`, state);
        assert.equal(state.injected, undefined);
        assert.equal(state.hostile, false, 'theme inserted active markup');
        // Ignoring the file entirely must not pass a security test.
        const tokens = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--theme-background').trim());
        assert.ok(tokens, 'cannot establish safe handling: server ignored THEME_FILE');

        if (vector === 'name') assert.ok((await page.locator('body').innerText()).includes(attack), 'unsafe name must be refused or rendered as literal text');
      } finally {
        await browser.close();
        await api.stack.stop();
      }
    });
  test('V3', 'replacement patterns in a plain-text name stay literal in app and share page heads', async () => {
    const name = "Atlas $& $` $' $1";
    const file = path.join(path.dirname(f.file), 'literal-replacement-name.json');
    fs.writeFileSync(file, JSON.stringify({ ...f.theme, name }));
    const browser = new BrowserGate(api, api.folder);
    await browser.open();

    const routes = [
      { key: 'browser', route: '/', authenticated: false, ready: 'input[type="email"]' },
      { key: 'page', route: `/s/${api.space}/p/${api.page}`, authenticated: true, ready: '.sotai-markdown' },
      { key: 'share', route: `/share/${api.share}`, authenticated: false, ready: '.sotai-markdown' },
    ];

    async function heads() {
      const observations = [];

      for (const route of routes) {
        const page = await browser.page('light', route.authenticated);

        try {
          await browser.goto(page, route.route, route.ready);

          const head = await page.evaluate(() => ({
            title: document.title,
            text: document.head.textContent ?? '',
            og: [...document.head.querySelectorAll('meta[property^="og:"]')].map((el) => ({
              property: el.getAttribute('property'),
              content: el.getAttribute('content') ?? '',
            })),
            structure: [...document.head.querySelectorAll('*')].map((el) => ({ tag: el.tagName, attributes: el.getAttributeNames().sort() })),
            titles: document.querySelectorAll('head title').length,
          }));

          const response = await page.request.get(page.url());
          assert.equal(response.status(), 200, `${route.key} page-head response`);

          const sourceHead = await page.evaluate(
            (html) => {
              const head = new DOMParser().parseFromString(html, 'text/html').head;

              return {
                text: head.textContent ?? '',
                og: [...head.querySelectorAll('meta[property^="og:"]')].map((el) => ({
                  property: el.getAttribute('property'),
                  content: el.getAttribute('content') ?? '',
                })),
                structure: [...head.querySelectorAll('*')].map((el) => ({ tag: el.tagName, attributes: el.getAttributeNames().sort() })),
              };
            },
            await response.text(),
          );

          observations.push({ key: route.key, ...head, sourceHead });
        } finally {
          await page.context().close();
        }
      }

      return observations;
    }

    try {
      await api.stack.stop();
      await api.stack.start(f.file);
      const normal = await heads();
      await api.stack.stop();
      const outcome = await api.stack.start(file, 100, true);
      assert.equal(outcome.ready, true, 'a valid plain-text replacement-pattern name must start');
      const literal = await heads();
      save(api.folder, `${f.key}-literal-replacement-heads.json`, JSON.parse(redact(JSON.stringify({ name, normal, literal }))));

      for (const [index, head] of literal.entries()) {
        assert.ok(head.title.includes(name), `${head.key} browser title expanded a replacement pattern: ${head.title}`);
        assert.ok(head.text.includes(name) && head.sourceHead.text.includes(name), `${head.key} page head does not contain the literal name`);
        assert.ok(
          head.og.some((meta) => meta.content.includes(name)),
          `${head.key} Open Graph tags do not contain the literal name`,
        );
        assert.equal(head.titles, 1, `${head.key} inserted an extra title`);
        assert.deepEqual(head.sourceHead.structure, normal[index].sourceHead.structure, `${head.key} name changed server page-head markup`);
      }
    } finally {
      await browser.close();
      await api.stack.stop();
    }
  });

  return cases;
}
