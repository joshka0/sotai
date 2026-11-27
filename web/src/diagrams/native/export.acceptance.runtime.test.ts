// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { deflateSync, inflateSync } from 'node:zlib';
import type { Radians } from '@excalidraw/math';

function isRadians(value: number): value is Radians {
  return Number.isFinite(value);
}

import { snapshotBoardExport, encodeBoardSvgPayload } from '../boardExportPayload';
import { frame, rectangle, textElement, arrow } from '../board.acceptance.steps';
import { renderBoardSvg } from './svgExport';
import { renderBoardPng } from './pngExport';
import { canvasEnvironment, fileId, imageData, imageElement, imageFile } from './batch3.acceptance.steps';
import { decodeScenePayload } from '../../../../server/confluenceWhiteboard';

vi.mock('@excalidraw/element', async (original) => ({ ...(await original<typeof import('@excalidraw/element')>()), renderElement: vi.fn() }));

vi.mock('roughjs/bin/rough', async (original) => {
  const module = await original<typeof import('roughjs/bin/rough')>();

  return { ...module, default: { ...module.default, canvas: () => ({}) } };
});

beforeEach(() => {
  canvasEnvironment();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const payload = async (scene: ReturnType<typeof snapshotBoardExport>) => encodeBoardSvgPayload(scene, async (input) => deflateSync(input));

test('BRD-019/022/037/171/270 editable SVG round trip preserves Unicode, binary bytes, IDs and bindings', async () => {
  const text = textElement('label', { text: 'Café 🧭\nمرحبا 文書', originalText: 'Café 🧭\nمرحبا 文書', customData: { retained: 'opaque 🧭' } });

  const input = [
    rectangle('shape', { boundElements: [{ type: 'arrow', id: 'arrow' }] }),
    arrow('arrow', { startBinding: { elementId: 'shape', focus: 0.4, gap: 7 } }),
    text,
    imageElement(),
  ];

  const scene = snapshotBoardExport(input, { [fileId]: imageFile(), unused: { private: 'unused binary' } });
  const before = structuredClone(scene);
  const encoded = await payload(scene);
  const svg = renderBoardSvg(scene, '@font-face{font-family:Acceptance}', encoded, document);
  const source = new XMLSerializer().serializeToString(svg);
  const match = /<!-- payload-start -->([\s\S]+?)<!-- payload-end -->/.exec(source);
  expect(match).not.toBeNull();

  if (!match) throw new Error('missing editable payload');
  const wrapper: unknown = JSON.parse(atob(match[1].trim()));

  if (!wrapper || typeof wrapper !== 'object' || !('encoded' in wrapper) || typeof wrapper.encoded !== 'string') throw new Error('invalid payload wrapper');
  const decoded: unknown = JSON.parse(inflateSync(Buffer.from(wrapper.encoded, 'latin1')).toString('utf8'));
  expect(decoded).toEqual(before);
  expect(scene).toEqual(before);
  expect(svg.querySelector('image')?.getAttribute('href')).toBe(imageData);
  expect(decodeScenePayload(match[1].trim())).toEqual(before);
  expect([...svg.querySelectorAll('text')].map((node) => node.textContent)).toEqual(['Café 🧭', 'مرحبا 文書']);
  expect(source).not.toContain('unused binary');
  expect(source).not.toContain('cursor');
  expect(svg.querySelector('style')?.textContent).toContain('@font-face');
});

test('BRD-120/121/173 SVG contains rotated rounded frame clipping, inherited label clipping and a visible title', async () => {
  const angle = Math.PI / 4;

  if (!isRadians(angle)) throw new Error('invalid fixture angle');
  const border = { ...frame('frame'), x: 20, y: 30, width: 240, height: 180, angle, name: 'Imported frame 🧭' };
  const shape = rectangle('shape', { x: -100, y: -100, frameId: 'frame', opacity: 50, boundElements: [{ id: 'label', type: 'text' }] });
  const label = textElement('label', { containerId: 'shape', text: 'Bound label', originalText: 'Bound label' });
  const scene = snapshotBoardExport([border, shape, label], {});
  const svg = renderBoardSvg(scene, '', await payload(scene), document);
  const clip = svg.querySelector('clipPath rect');
  expect(clip?.getAttribute('width')).toBe('240');
  expect(clip?.getAttribute('height')).toBe('180');
  expect(clip?.getAttribute('transform')).toMatch(/^rotate\(45 /);
  expect(Number(clip?.getAttribute('rx'))).toBeGreaterThan(0);
  expect(svg.querySelectorAll('g[clip-path]')).toHaveLength(2);
  expect([...svg.querySelectorAll('text')].map((n) => n.textContent)).toContain('Imported frame 🧭');
  expect([...svg.querySelectorAll('text')].map((n) => n.textContent)).toContain('Bound label');
});

test('BRD-174/179 SVG uses a white background and does not mutate source style, scene or frame membership', async () => {
  const input = [rectangle('shape', { backgroundColor: '#112233', frameId: 'frame' }), frame('frame')];
  const before = structuredClone(input);
  const scene = snapshotBoardExport(input, {});
  const svg = renderBoardSvg(scene, '', await payload(scene), document);
  expect(svg.querySelector(':scope > rect')?.getAttribute('fill')).toBe('#ffffff');
  expect(scene.appState.viewBackgroundColor).toBe('#ffffff');
  expect(input).toEqual(before);
});

test('BRD-124/171 missing referenced image fails instead of producing a successful partial scene', () => {
  const source = [rectangle('shape'), imageElement()];
  const before = structuredClone(source);
  expect(() => snapshotBoardExport(source, {})).toThrow('Board image is unavailable');
  expect(source).toEqual(before);
});

test('BRD-175 PNG draws at twice padded scene dimensions and releases its temporary canvas', async () => {
  const scene = snapshotBoardExport([rectangle('shape', { x: 10, y: 20, width: 100, height: 80 })], {});
  const before = structuredClone(scene);
  let size: number[] = [];
  let temporary: HTMLCanvasElement | null = null;
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, callback) {
    size = [this.width, this.height];
    temporary = this;
    callback(new Blob(['encoded PNG fixture'], { type: 'image/png' }));
  });
  const output = await renderBoardPng(scene, document, new AbortController().signal);
  expect(size).toEqual([240, 200]);
  expect(output.type).toBe('image/png');
  expect(scene).toEqual(before);
  expect(temporary).toMatchObject({ width: 1, height: 1 });
});

test('BRD-178/180 abort during PNG encoding rejects late bytes and releases the surface', async () => {
  const signal = new AbortController();
  const delivered: BlobCallback[] = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
    delivered.push(callback);
  });
  const pending = renderBoardPng(snapshotBoardExport([rectangle('shape')], {}), document, signal.signal);
  const rejected = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  await vi.waitFor(() => expect(delivered).toHaveLength(1));
  signal.abort();
  await rejected;
  delivered[0](new Blob(['late bytes']));
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
});

test('BRD-178 stalled PNG encoding fails at 30 seconds and clears its temporary surface', async () => {
  vi.useFakeTimers();
  let temporary: HTMLCanvasElement | null = null;
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement) {
    temporary = this;
  });
  const pending = renderBoardPng(snapshotBoardExport([rectangle('shape')], {}), document, new AbortController().signal);
  const rejected = expect(pending).rejects.toThrow('could not be encoded');
  await vi.advanceTimersByTimeAsync(29_999);
  expect(temporary).not.toBeNull();
  await vi.advanceTimersByTimeAsync(1);
  await rejected;
  expect(temporary).toMatchObject({ width: 1, height: 1 });
});
