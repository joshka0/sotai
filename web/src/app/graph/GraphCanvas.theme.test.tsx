// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GraphCanvas, type GraphCanvasHandle } from './GraphCanvas';
import { DEFAULT_GRAPH_SETTINGS, type ViewNode } from './graphModel';

const nodes: ViewNode[] = ['a', 'b', 'c'].map((id) => ({ id, title: id, kind: 'doc', color: '#123456', radius: 5, degree: 1, isCenter: false }));

const links = [{ source: 'a', target: 'b', count: 1 }];

const settings = { ...DEFAULT_GRAPH_SETTINGS, arrows: true };

const strokes: { color: string; alpha: number }[] = [],
  fills: { color: string; alpha: number }[] = [];

const ctx = {
  strokeStyle: '',
  fillStyle: '',
  globalAlpha: 1,
  setTransform() {},
  clearRect() {},
  beginPath() {},
  moveTo() {},
  lineTo() {},
  closePath() {},
  rect() {},
  arc() {},
  setLineDash() {},
  strokeText() {},
  fillText() {},
  measureText: () => ({ width: 10 }),
  stroke() {
    strokes.push({ color: this.strokeStyle, alpha: this.globalAlpha });
  },
  fill() {
    fills.push({ color: this.fillStyle, alpha: this.globalAlpha });
  },
};

let frames: FrameRequestCallback[] = [];

function draw() {
  const pending = frames;
  frames = [];
  act(() => pending.forEach((frame) => frame(0)));
}

beforeEach(() => {
  strokes.length = fills.length = 0;
  frames = [];
  ctx.globalAlpha = 1;
  document.documentElement.dataset.theme = 'light';

  for (const [key, color] of Object.entries({
    border: '#737373',
    muted: '#525252',
    accent: '#1d4ed8',
    foreground: '#171717',
    background: '#ffffff',
    focus: '#1d4ed8',
  }))
    document.documentElement.style.setProperty(`--theme-${key}`, color);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion'), addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.push(callback);

    return frames.length;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(vi.fn().mockReturnValue(ctx));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('dims unrelated edges with the edge token at eight percent alpha', () => {
  render(<GraphCanvas nodes={nodes} links={links} settings={settings} selectedId="c" onOpen={() => {}} ariaLabel="Graph" />);
  draw();
  expect(strokes).toContainEqual({ color: '#737373', alpha: 0.08 });
});

it('keeps arrow fills translucent when token colours are hexadecimal', () => {
  render(<GraphCanvas nodes={nodes} links={links} settings={settings} onOpen={() => {}} ariaLabel="Graph" />);
  draw();
  expect(fills).toContainEqual({ color: '#737373', alpha: 0.6 });
});

it('reads colours only when the theme changes, not while panning or redrawing', async () => {
  const read = vi.spyOn(globalThis, 'getComputedStyle');
  const handle = createRef<GraphCanvasHandle>();
  render(<GraphCanvas nodes={nodes} links={links} settings={settings} handleRef={handle} onOpen={() => {}} ariaLabel="Graph" />);
  draw();
  const initial = read.mock.calls.length;
  act(() => handle.current?.zoomBy(1.1));
  draw();
  act(() => handle.current?.zoomBy(1.1));
  draw();
  expect(read).toHaveBeenCalledTimes(initial);
  await act(async () => {
    document.documentElement.dataset.theme = 'dark';
    await Promise.resolve();
  });
  draw();
  expect(read).toHaveBeenCalledTimes(initial + 1);
});
