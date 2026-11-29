// R5 of the theme gate: UI chrome takes its colours from theme tokens, never from raw
// palette classes or hex values. Pure and side-effect free: the theme gate
// (e2e/theme/scan.ts) and the CI check (scripts/check-theme-r5.ts) both call it, and
// neither writes a tracked file.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseSync, Visitor } from 'oxc-parser';
import postcss from 'postcss';
import { execFileSync } from 'node:child_process';

/** Fixed user-content palettes: these named bindings may hold raw colours, nothing else in their file. */
const records = new Map<string, readonly string[]>(Object.entries({
  'web/src/tables/colors.ts': ['CHIP_CLASS', 'SWATCH_CLASS'],
  'web/src/diagrams/boardStickyNotes.ts': ['STICKY_NOTE_COLORS'],
  'web/src/editor/collab.ts': ['PALETTE'],
  'web/src/diagrams/boardCollab.ts': ['PALETTE', 'FALLBACK_USER'],
  'web/src/editor/remote-selections.ts': ['DEFAULT_COLOR'],
  'web/src/tables/collab/awareness.ts': ['FALLBACK_USER'],
  'web/src/editor/copy-html.ts': ['CELL_BG', 'HIGHLIGHT_FILL'],
  'shared/status.ts': ['STATUS_PALETTE'],
  'web/src/app/graph/graphModel.ts': ['PALETTE', 'KIND_COLOR', 'KIND_COLORS', 'NEUTRAL', 'OTHER_SPACE_COLOR'],
  'server/export/docx.ts': ['CELL_BG', 'HIGHLIGHT', 'CALLOUT_COLORS'],
}));

const palette = '(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)';

const raw = new RegExp(`(?<![\\w-])(?:bg|text|border(?:-[trblxyse])?|divide|ring(?:-offset)?|outline|fill|stroke|decoration|placeholder|caret|accent|shadow|from|via|to)-(?:${palette}-(?:50|[1-9]00|950)|white|black)(?:\\/[\\w.\\[\\]%]+)?(?![\\w-])|#[\\da-fA-F]{3,8}\\b`, 'g');

function cssAllowed(file: string, selector: string, prop: string) {
  if (file === 'web/src/theme/tokens.css') return true;

  if (file === 'web/src/editor/editor.css') return prop.startsWith('--sotai-bg-') || (/\.cm-md-callout-/.test(selector) && ['--sotai-ed-callout', '--sotai-ed-callout-bg'].includes(prop));

  if (file === 'web/src/markdown/status.css') return /\.sotai-status(?:\b|--)/.test(selector);

  if (file === 'web/src/markdown/markdown.css' || file === 'server/export/print.ts') {
    return /\.sotai-bg-|(?:^|[\s,])(?:\.sotai-markdown\s+)?mark(?:\b|\.)|\.sotai-status(?:\b|--)/.test(selector) || /\.md-alert/.test(selector) && prop.startsWith('--alert-');
  }

  return false;
}

export function violations(file: string, source: string) {
  const excluded: [number, number][] = [];
  const bare: { index: number; value: string }[] = [];

  if (file.endsWith('.css')) {
    const ast = postcss.parse(source);
    ast.walkComments(comment => { if (comment.source?.start?.offset !== undefined && comment.source.end?.offset !== undefined) excluded.push([comment.source.start.offset, comment.source.end.offset + 1]); });
    ast.walkDecls(decl => { if (decl.parent?.type === 'rule' && cssAllowed(file, decl.parent.selector, decl.prop) && decl.source?.start?.offset !== undefined && decl.source.end?.offset !== undefined) excluded.push([decl.source.start.offset, decl.source.end.offset + 1]); });
  } else if (/\.[cm]?[jt]sx?$/.test(file)) {
    const ast = parseSync(file, source);

    if (ast.errors.length) throw new Error(`R5 cannot parse ${file}: ${ast.errors[0].message}`);

    for (const comment of ast.comments) excluded.push([comment.start, comment.end]);
    const exportFunctions: [number, number][] = [];
    const rasterizeFunctions: [number, number][] = [];
    new Visitor({ FunctionDeclaration(node) {
      if (node.id && ['buildExportOptions', 'exportAppState'].includes(node.id.name)) exportFunctions.push([node.start, node.end]);

      if (node.id?.name === 'rasterizeSvg') rasterizeFunctions.push([node.start, node.end]);
    } }).visit(ast.program);

    const visitor = new Visitor({
      VariableDeclarator(node) {
        if (node.id.type === 'Identifier' && records.get(file)?.includes(node.id.name)) excluded.push([node.start, node.end]);

        if (file === 'server/export/pdf.ts' && node.id.type === 'Identifier' && node.id.name === 'html' && node.init?.type === 'TemplateLiteral'
          && rasterizeFunctions.some(([start, end]) => node.start >= start && node.end <= end)) {
          const start = node.init.start + 1; const body = source.slice(start, node.init.end - 1);
          const rule = /<style>\s*html\s*,\s*body\s*\{([^{}]*)\}/.exec(body);

          if (rule) {
            const declaration = /(?:^|;)\s*background\s*:\s*#fff(?=\s*(?:;|$))/.exec(rule[1]);

            if (declaration) {
              const position = start + rule.index + rule[0].indexOf('{') + 1 + declaration.index;
              excluded.push([position, position + declaration[0].length]);
            }
          }
        }
      },
      Property(node) {
        if (node.key.type === 'Identifier' && ['color', 'fill', 'stroke', 'backgroundColor'].includes(node.key.name) && node.value.type === 'Literal' && /^(['"])[a-fA-F0-9]{6}\1$/.test(node.value.raw ?? '')) bare.push({ index: node.value.start, value: (node.value.raw ?? '').slice(1, -1) });

        if (file === 'web/src/diagrams/BoardCanvas.tsx' && node.key.type === 'Identifier' && node.key.name === 'viewBackgroundColor'
          && node.value.type === 'Literal' && node.value.value === '#ffffff' && exportFunctions.some(([start, end]) => node.start >= start && node.end <= end)) excluded.push([node.start, node.end]);
      },
      TemplateLiteral(node) {
        if (file !== 'server/export/print.ts') return;
        const start = node.start + 1;
        const body = source.slice(start, node.end - 1);

        for (const match of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
          const selector = match[1].trim();

          for (const decl of match[2].matchAll(/([\w-]+)\s*:\s*([^;]+)(?:;|$)/g)) if (cssAllowed(file, selector, decl[1])) {
            const position = start + match.index! + match[0].indexOf('{') + 1 + decl.index!;
            excluded.push([position, position + decl[0].length]);
          }
        }
      },
    });

    visitor.visit(ast.program);
  }

  const found = [...source.matchAll(raw)].filter(m => !excluded.some(([start, end]) => m.index! >= start && m.index! < end));

  return [...found.map(m => ({ index: m.index, value: m[0] })), ...bare.filter(m => !excluded.some(([start, end]) => m.index >= start && m.index < end))].map(m => ({ file, line: source.slice(0, m.index).split('\n').length, value: m.value }));
}

/** Positive controls: each proves the scanner still catches what it must, so a broken scanner cannot pass by finding nothing. */
export function assertPositiveControls() {
  assert.equal(violations('web/src/app/Demo.tsx', '<button className="hover:bg-red-500/50 border-white text-neutral-900" style={{color:"#aabbcc"}}/>').length, 4, 'R5 positive control');
  assert.equal(violations('server/export/docx.ts', "const border = { color: 'D4D4D8' };").length, 1, 'DOCX bare hex colours count as colours');
  assert.equal(violations('web/src/tables/colors.ts', 'const CHIP_CLASS = { red: "bg-red-500" }; const chrome = "bg-blue-500";').length, 1, 'record allow list must not exempt a whole file');
  assert.equal(violations('web/src/diagrams/BoardCanvas.tsx', "function buildExportOptions() {return {viewBackgroundColor:'#ffffff'}} const selection='#ffffff'").length, 1, 'board export exception cannot exempt selection colours');
  assert.equal(violations('server/export/pdf.ts', 'async function rasterizeSvg(){const html = `<style>html,body{margin:0;background:#fff}#chrome{color:#fff}</style>`;}').length, 1, 'bitmap wrapper exception cannot exempt adjacent chrome');
  assert.equal(violations('web/src/markdown/markdown.css', '.sotai-markdown .sotai-bg-yellow {background:#abc} .toolbar {color:#abc}').length, 1, 'selector allow list must not exempt chrome');
}

/** The tracked and untracked (not ignored) UI files that R5 scans, relative to root. */
export function uiFiles(root: string) {
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', 'web', 'server', 'shared', 'themes'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);

  return files.filter(file => /\.(?:[cm]?[jt]sx?|css|html)$/.test(file)
    && (file.startsWith('web/') || ['server/index.ts', 'server/pageMeta.ts', 'server/shareMeta.ts', 'server/publicSiteMeta.ts', 'server/publicSiteRoutes.ts', 'server/publicRoutes.ts', 'server/export/print.ts', 'server/export/docx.ts', 'server/export/pdf.ts', 'server/export/pele.ts', 'shared/status.ts'].includes(file))
    && !/(?:\.(?:test|spec|gate)\.|(?:^|\/)(?:dist|fixtures|__tests__|testFixtures)\/|(?:fixture|Fixture)[^/]*\.[jt]sx?$)/.test(file));
}

/** Runs the positive controls, then returns every raw colour in the UI files under root. */
export function r5Findings(root: string) {
  assertPositiveControls();
  return uiFiles(root).flatMap(file => violations(file, fs.readFileSync(path.join(root, file), 'utf8')));
}

/** Finding counts keyed by `file value`: line numbers move, so the ratchet ignores them. */
export type R5Counts = Record<string, number>;

/** Compares current findings with a baseline: keys over their baseline count are added, keys under it are removed. */
export function r5Ratchet(baseline: R5Counts, findings: { file: string; value: string }[]) {
  const current: R5Counts = {};

  for (const { file, value } of findings) current[`${file} ${value}`] = (current[`${file} ${value}`] ?? 0) + 1;
  const added = Object.keys(current).filter(key => current[key] > (baseline[key] ?? 0)).sort();
  const removed = Object.keys(baseline).filter(key => (current[key] ?? 0) < baseline[key]).sort();

  return { current, added, removed };
}
