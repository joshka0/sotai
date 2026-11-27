/**
 * Acceptance gate: Mermaid diagrams in exports are rendered with Pele, and architecture diagrams draw their icons.
 *
 * Run it with `npm run gate:pele-export`. It starts a real Fastify server
 * (same route layout as server/index.ts), listens on a real port, creates
 * real pages in a real PostgreSQL test schema, and fetches the export routes
 * over HTTP:
 *
 *   HTML export  GET /api/pages/:id/print
 *   PDF export   GET /api/pages/:id/export.pdf   (system Chrome, locked CSP)
 *
 * It is not part of `npm test` (the file name has no `.test.`). Every run
 * writes a report and the exported files to artifacts/pele-export-gate/
 * (uncommitted).
 */
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, it } from 'vitest';
import * as authStore from '../fixture.js';
import { requireIdentity } from '../auth/identity.js';
import { sessionCookieFor } from '../auth/testSessions.js';
import { setUpTestSchema, deleteTestSpace } from '../db/testSchema.js';
import { HttpError } from '../errors.js';
import * as storage from '../fixture.js';
import { findChromium } from './pdf.js';
import { registerExportRoutes, registerPublicExportRoutes } from './routes.js';
import { architectureIcon } from '../../shared/diagramIcons.js';

const ARTIFACTS = path.resolve(import.meta.dirname, '../../artifacts/pele-export-gate');

// The URL can hold a password, so the report names the variable, not its value.
const REPRODUCE = 'DATABASE_URL=<postgres url> npm run gate:pele-export';

const VALID_SOURCE = 'graph TD\n  A[Alpha Start] --> B[Beta Finish]';

const VALID_LABELS = ['Alpha Start', 'Beta Finish'];

const BROKEN_SOURCE = 'notadiagram\n  x --> y';

// Architecture diagrams (ADR 0031). Several diagrams on one page, so a later diagram shows what an earlier one leaves
// behind. Pele draws its own icon for the five Mermaid built-in names (cloud, database, disk, internet, server) when the
// `icons` option does not answer, so every service but the group icon uses a name only Sotai's table draws.
const ARCHITECTURE_SOURCES = [
  `architecture-beta
  group platform(cloud)[Platform]
  service api(queue)[Orders API] in platform
  service db(lock)[Orders DB] in platform
  api:R -- L:db`,
  `architecture-beta
  group edge(layers)[Edge]
  service gateway(gateway)[Gateway] in edge
  service cache(cache)[Session Cache] in edge
  gateway:R -- L:cache`,
  // A label that holds markup must stay text.
  'architecture-beta\n  service hostile(bell)[<img src=x onerror=alert(1)>]',
];

const ARCHITECTURE_ICON_NAMES = [['cloud', 'queue', 'lock'], ['layers', 'gateway', 'cache'], ['bell']];

const ARCHITECTURE_LABELS = ['Platform', 'Orders API', 'Orders DB', 'Edge', 'Gateway', 'Session Cache'];

// The same diagrams with icon names that are not in the table: pack prefixes, and names an object inherits.
const UNKNOWN_ICON_SOURCES = [
  ARCHITECTURE_SOURCES[0].replace('(cloud)', '(aws:vpc)').replace('(queue)', '(aws:ec2)').replace('(lock)', '(logos:aws-aurora)'),
  ARCHITECTURE_SOURCES[1].replace('(layers)', '(__proto__)').replace('(gateway)', '(toString)').replace('(cache)', '(constructor)'),
  ARCHITECTURE_SOURCES[2].replace('(bell)', '(aws:lambda)'),
];

interface Outcome {
  id: string;
  title: string;
  ok: boolean;
  detail: string;
}

const outcomes: Outcome[] = [];

/** Records the outcome for the report, then rethrows so vitest fails the run. */
function check(id: string, title: string, fn: () => Promise<void> | void): void {
  it(`${id}: ${title}`, async () => {
    try {
      await fn();
      outcomes.push({ id, title, ok: true, detail: '' });
    } catch (err) {
      outcomes.push({ id, title, ok: false, detail: err instanceof Error ? err.message : String(err) });
      throw err;
    }
  });
}

function expectThat(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  registerPublicExportRoutes(app);
  await app.register(async (protectedScope) => {
    protectedScope.addHook('onRequest', requireIdentity);
    registerExportRoutes(protectedScope);
  });

  return app;
}

/** All text of a PDF, as one string per page joined by newlines. */
async function pdfText(bytes: Uint8Array): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, verbosity: 0 });
  const doc = await task.promise;
  const pages: string[] = [];

  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
  }

  await task.destroy();

  return pages.join('\n');
}

/** How many path-drawing operations the PDF holds. Icons are vector paths, so a PDF with icons holds more of them. */
async function pdfPathCount(bytes: Uint8Array): Promise<number> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, verbosity: 0 });
  const doc = await task.promise;
  let count = 0;

  for (let n = 1; n <= doc.numPages; n++) {
    const { fnArray } = await (await doc.getPage(n)).getOperatorList();
    count += fnArray.filter((op) => op === pdfjs.OPS.constructPath).length;
  }

  await task.destroy();

  return count;
}

/** What Pele put inside the icon slot of the tile named `name`: the part of the SVG after the slot's opening tag. */
function iconSlotContent(svg: string, name: string): string | undefined {
  const slot = svg.split(`data-icon="${name}"`)[1];

  return slot?.slice(slot.indexOf('>') + 1);
}

/** The markup of each exported diagram, without the SVG namespace declarations (they are `http://` strings by design). */
function diagramMarkup(exported: string): string[] {
  return [...exported.matchAll(/<div class="sotai-diagram">([\s\S]*?)<\/div>/g)].map((m) => m[1].replace(/\sxmlns="[^"]*"/g, ''));
}

/** Whitespace-insensitive "contains": PDF text extraction splits and joins words freely. */
function squash(text: string): string {
  return text.replace(/\s+/g, '');
}

describe('pele export gate (real server, real pages)', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let space: string;
  let base: string;
  let cookie: string;
  let validId: string;
  let brokenId: string;
  let architectureId: string;
  let unknownIconId: string;
  let peleErrorMessage = '';

  const files: Record<string, string | Uint8Array> = {};

  type Export = 'valid' | 'broken' | 'architecture' | 'unknownIcon';

  const html: Record<Export, string> = { valid: '', broken: '', architecture: '', unknownIcon: '' };
  const pdf: Record<Export, string> = { valid: '', broken: '', architecture: '', unknownIcon: '' };
  const pdfPaths: Record<'architecture' | 'unknownIcon', number> = { architecture: 0, unknownIcon: 0 };

  async function get(route: string): Promise<{ status: number; body: Buffer; type: string }> {
    const res = await fetch(`${base}${route}`, { headers: { cookie } });

    return { status: res.status, body: Buffer.from(await res.arrayBuffer()), type: res.headers.get('content-type') ?? '' };
  }

  beforeAll(async () => {
    const chrome = await findChromium();

    if (!chrome) throw new Error('GATE FAILED: no Chrome/Chromium found by findChromium() (set CHROMIUM_PATH). The PDF checks cannot be skipped.');

    // Pele itself is the oracle for the error message the page shows.
    const { renderAsync } = await import('pele/lazy');

    try {
      await renderAsync(BROKEN_SOURCE, { idPrefix: 'gate' });
      throw new Error('GATE SETUP: Pele rendered the broken fence; pick another broken source');
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('GATE SETUP')) throw err;
      peleErrorMessage = err instanceof Error ? err.message : String(err);
    }

    teardownSchema = await setUpTestSchema();
    const user = await authStore.createUser({ email: `pele-gate-${Date.now()}@example.com`, name: 'Gate User', isAdmin: false });
    space = (await storage.createSpace(`Pele Gate ${Date.now()}`, user.id)).slug;
    await authStore.setMembership(space, user.id, 'admin');
    cookie = await sessionCookieFor(user.id);

    const valid = await storage.createPage({ space, parentPath: '', title: 'Flow', kind: 'doc' });
    await storage.writeDocBody(valid.id, `# Flow\n\nBefore the diagram.\n\n\`\`\`mermaid\n${VALID_SOURCE}\n\`\`\`\n\nAfter the diagram.\n`);
    validId = valid.id;
    const broken = await storage.createPage({ space, parentPath: '', title: 'Broken Flow', kind: 'doc' });
    await storage.writeDocBody(broken.id, `# Broken Flow\n\nBefore.\n\n\`\`\`mermaid\n${BROKEN_SOURCE}\n\`\`\`\n\nAfter.\n`);
    brokenId = broken.id;
    const fenced = (sources: string[]) => sources.map((source) => `\`\`\`mermaid\n${source}\n\`\`\`\n`).join('\nBetween the diagrams.\n\n');
    const architecture = await storage.createPage({ space, parentPath: '', title: 'Architecture', kind: 'doc' });
    await storage.writeDocBody(architecture.id, `# Architecture\n\nBefore.\n\n${fenced(ARCHITECTURE_SOURCES)}\nAfter.\n`);
    architectureId = architecture.id;
    const unknownIcon = await storage.createPage({ space, parentPath: '', title: 'Unknown icons', kind: 'doc' });
    await storage.writeDocBody(unknownIcon.id, `# Unknown icons\n\nBefore.\n\n${fenced(UNKNOWN_ICON_SOURCES)}\nAfter.\n`);
    unknownIconId = unknownIcon.id;

    app = await buildApp();
    await app.listen({ host: '127.0.0.1', port: 0 });
    const address = app.server.address();

    if (!address || typeof address === 'string') throw new Error('server did not bind a TCP port');
    base = `http://127.0.0.1:${address.port}`;

    for (const [key, id] of [['valid', validId], ['broken', brokenId], ['architecture', architectureId], ['unknownIcon', unknownIconId]] as const) {
      const h = await get(`/api/pages/${id}/print`);
      html[key] = h.body.toString('utf8');
      files[`${key}.html`] = html[key];
      expectThat(h.status === 200, `HTML export of the ${key} page returned ${h.status}, not 200`);

      const p = await get(`/api/pages/${id}/export.pdf`);
      files[`${key}.pdf`] = p.body;
      expectThat(p.status === 200, `PDF export of the ${key} page returned ${p.status} (${p.body.toString('utf8').slice(0, 200)}), not 200`);
      pdf[key] = await pdfText(p.body);

      if (key === 'architecture' || key === 'unknownIcon') pdfPaths[key] = await pdfPathCount(p.body);
    }
  }, 120_000);

  afterAll(async () => {
    await fs.rm(ARTIFACTS, { recursive: true, force: true });
    await fs.mkdir(ARTIFACTS, { recursive: true });

    for (const [name, content] of Object.entries(files)) await fs.writeFile(path.join(ARTIFACTS, name), content);
    const failed = outcomes.filter((o) => !o.ok).length;

    const lines = [
      '# Pele export gate report',
      '',
      `Result: ${failed === 0 ? 'PASS' : `FAIL (${failed} of ${outcomes.length} checks failed)`}`,
      `Run at: ${new Date().toISOString()}`,
      `Reproduce: \`${REPRODUCE}\``,
      '',
      '| Check | Result | Detail |',
      '|---|---|---|',
      ...outcomes.map((o) => `| ${o.id}: ${o.title} | ${o.ok ? 'pass' : 'FAIL'} | ${o.detail.replace(/\|/g, '\\|').replace(/\n/g, ' ')} |`),
      '',
      `Pele error message used as oracle for item 3: \`${JSON.stringify(peleErrorMessage)}\``,
      '',
      'Exported files in this folder: ' + Object.keys(files).join(', '),
      '',
    ];

    await fs.writeFile(path.join(ARTIFACTS, 'report.md'), lines.join('\n'));
    await app?.close();

    if (space) await deleteTestSpace(space);
    await teardownSchema?.();
  });

  check('1a', 'HTML export has an inline SVG with the node labels', () => {
    const svg = /<svg[\s\S]*?<\/svg>/i.exec(html.valid)?.[0] ?? '';
    expectThat(svg !== '', 'no inline <svg> in the HTML export');

    for (const label of VALID_LABELS) expectThat(svg.includes(label), `label "${label}" is not inside the SVG`);
  });

  check('1b', 'HTML export has no diagram source as a code block', () => {
    expectThat(!html.valid.includes('graph TD'), 'the "graph TD" source line is still in the HTML export');
    expectThat(!/language-mermaid/.test(html.valid), 'a language-mermaid code block is still in the HTML export');
  });

  check('2a', 'PDF text has the node labels', () => {
    for (const label of VALID_LABELS) expectThat(squash(pdf.valid).includes(squash(label)), `label "${label}" is not in the PDF text`);
  });

  check('2b', 'PDF text has no raw diagram source', () => {
    expectThat(!squash(pdf.valid).includes(squash('graph TD')), 'the "graph TD" source line is in the PDF text');
    expectThat(!pdf.valid.includes('-->'), 'the "-->" edge source is in the PDF text');
  });

  check('3a', 'HTML export of a broken fence keeps the source and shows the Pele error', () => {
    expectThat(html.broken.includes('notadiagram'), 'the source of the broken fence is not in the HTML export');
    const firstLine = peleErrorMessage.split('\n')[0];
    expectThat(html.broken.includes(firstLine), `Pele's error "${firstLine}" is not in the HTML export`);
  });

  check('3b', 'PDF export of a broken fence keeps the source and shows the Pele error', () => {
    expectThat(squash(pdf.broken).includes('notadiagram'), 'the source of the broken fence is not in the PDF text');
    const firstLine = peleErrorMessage.split('\n')[0];
    expectThat(squash(pdf.broken).includes(squash(firstLine)), `Pele's error "${firstLine}" is not in the PDF text`);
  });

  check('4', 'the diagram needs no JavaScript and no network in the export page', () => {
    expectThat(!/<script/i.test(html.valid), 'the HTML export contains a <script>');
    expectThat(!/<foreignObject/i.test(html.valid), 'the SVG contains a <foreignObject>');
    expectThat(!/\b(?:src|href)\s*=\s*["']https?:/i.test(html.valid), 'the HTML export references an external http(s) src or href');
    expectThat(!/url\(\s*["']?https?:/i.test(html.valid), 'the HTML export references an external url()');
    expectThat(/<svg/i.test(html.valid), 'there is no inline SVG, so nothing proves the diagram needs no script');
  });

  check('5a', 'HTML export of an architecture page draws each icon in each of its diagrams', () => {
    const diagrams = diagramMarkup(html.architecture);
    expectThat(diagrams.length === ARCHITECTURE_SOURCES.length, `expected ${ARCHITECTURE_SOURCES.length} diagrams in the export, found ${diagrams.length}`);
    expectThat(!/architecture-beta/.test(html.architecture), 'the architecture source is still in the HTML export');

    for (const [n, svg] of diagrams.entries()) {
      for (const name of ARCHITECTURE_ICON_NAMES[n]) {
        // The page draws the same markup (web/src/diagrams/MermaidBlock.architecture.test.tsx): one table for both.
        const drawing = architectureIcon(name)?.replace(/\sxmlns="[^"]*"/g, '') ?? null;
        expectThat(
          drawing !== null && (iconSlotContent(svg, name) ?? '').startsWith(`${drawing}</svg>`),
          `diagram ${n + 1} does not draw the "${name}" icon of the shared table`,
        );
      }
    }
  });

  check('5b', 'architecture diagrams in the export need no image, link or network', () => {
    for (const key of ['architecture', 'unknownIcon'] as const) {
      for (const svg of diagramMarkup(html[key])) {
        expectThat(!/<image|<img|<script|<foreignObject|<use\b/i.test(svg), `${key}: a diagram holds an image, script, foreignObject or use element`);
        expectThat(!/\b(?:xlink:)?href\s*=/i.test(svg), `${key}: a diagram holds an href`);
        expectThat(!/https?:\/\//i.test(svg), `${key}: a diagram names a remote URL`);
      }
    }
  });

  check('5c', 'icon names outside the table export as empty tiles', () => {
    const exported = html.unknownIcon;
    expectThat(!/<div class="sotai-diagram-error"/.test(exported), 'an unknown icon name made the export show a diagram error');
    const diagrams = diagramMarkup(exported);
    expectThat(diagrams.length === UNKNOWN_ICON_SOURCES.length, `expected ${UNKNOWN_ICON_SOURCES.length} diagrams, found ${diagrams.length}`);

    for (const label of ARCHITECTURE_LABELS) expectThat(exported.includes(label), `label "${label}" is not in the export`);

    for (const name of ['aws:vpc', 'aws:ec2', 'logos:aws-aurora', '__proto__', 'toString', 'constructor', 'aws:lambda']) {
      expectThat(new RegExp(`data-icon="${name}"[^>]*></svg>`).test(exported), `the tile for "${name}" is not empty`);
    }

    for (const svg of diagrams) {
      expectThat(!/native code|\[object|function\s*\(/.test(svg), 'an inherited property was drawn into a diagram');
      expectThat(!/<[^>]*\son\w+\s*=/i.test(svg), 'a diagram element has an event handler attribute');
    }
  });

  check('5d', 'PDF of an architecture page has its labels and draws the icons', () => {
    for (const key of ['architecture', 'unknownIcon'] as const) {
      expectThat(pdf[key].length > 0, `${key}: the PDF has no text`);
    }

    for (const label of ARCHITECTURE_LABELS) expectThat(squash(pdf.architecture).includes(squash(label)), `label "${label}" is not in the PDF text`);
    // The same diagrams with unknown icon names draw empty tiles; the icons are the difference. Seven of the eight
    // icons come from Sotai's table alone, and each draws at least one path.
    const icons = pdfPaths.architecture - pdfPaths.unknownIcon;
    expectThat(icons >= 7, `the PDF with icons holds ${pdfPaths.architecture} path operations, the one with empty tiles ${pdfPaths.unknownIcon}: expected at least 7 more (one per table icon)`);
  });
});
