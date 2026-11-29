// @vitest-environment jsdom
import { afterEach, expect, onTestFinished, test, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { frame } from '../board.acceptance.steps';
import { snapshotBoardExport } from '../boardExportPayload';
import { createBoardExport } from './exportJob';
import { canvasEnvironment } from './batch3.acceptance.steps';

// CompressionStream and font installation are absent browser APIs in jsdom.
// The real font selector, asset bytes, export job and SVG renderer remain active.
vi.mock('./boardCompression', () => ({ deflateBoardScene: async (input: Uint8Array) => deflateSync(input) }));

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

test('BRD-173/271 frame-only SVG embeds the font required by its visible title', async () => {
  canvasEnvironment(); const root = path.resolve(import.meta.dirname, '../../../..');
  vi.stubGlobal('fetch', async (input: string | URL) => {
    const url = new URL(String(input), location.href);

    if (url.origin !== location.origin || !url.pathname.startsWith('/web/src/diagrams/native/fonts/assets/')) throw new Error('unexpected font request');

    return new Response(new Uint8Array(fs.readFileSync(path.join(root, url.pathname.slice(1)))));
  });
  vi.stubGlobal('FontFace', class {
    constructor(readonly family: string, readonly bytes: ArrayBuffer) { expect(new DataView(bytes).getUint32(0)).toBe(0x774f4632); }
    load() { return Promise.resolve(this); }
  });
  const fontsDescriptor = Object.getOwnPropertyDescriptor(document, 'fonts');
  onTestFinished(() => { if (fontsDescriptor) Object.defineProperty(document, 'fonts', fontsDescriptor); else Reflect.deleteProperty(document, 'fonts'); });
  Object.defineProperty(document, 'fonts', { configurable: true, value: { add: vi.fn() } });
  const blob = await createBoardExport(snapshotBoardExport([{ ...frame('frame'), name: 'Frame title' }], {}), 'svg', document, new AbortController().signal);
  const source = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('invalid SVG result')); reader.onerror = reject; reader.readAsText(blob); });
  const evidence = path.join(root, 'artifacts/foldkit-board-tests-3'); fs.mkdirSync(evidence, { recursive: true });
  fs.writeFileSync(path.join(evidence, 'frame-only-export.svg'), source);
  const svg = new DOMParser().parseFromString(source, 'image/svg+xml');
  expect([...svg.querySelectorAll('text')].map(text => text.textContent)).toContain('Frame title');
  const css = svg.querySelector('style')?.textContent ?? '';
  expect(css, 'The visible frame title must not depend on an unembedded system font').toContain('@font-face');
  const family = svg.querySelector('text')?.getAttribute('font-family')?.split(',')[0].replaceAll('"', '').trim();
  expect(css).toContain(`font-family:${JSON.stringify(family)}`);
});
