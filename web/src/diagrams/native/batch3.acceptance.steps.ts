import { vi } from 'vitest';
import { newImageElement, syncInvalidIndices } from '@excalidraw/element';
import type { ExcalidrawImageElement } from '@excalidraw/element/types';
import { rectangle } from '../board.acceptance.steps';

export const imageData = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function imageId(value: string): value is NonNullable<ExcalidrawImageElement['fileId']> {
  return /^[0-9a-f]{40}$/.test(value);
}

function parseFileId(value: string): NonNullable<ExcalidrawImageElement['fileId']> {
  if (!imageId(value)) throw new Error('invalid image fixture ID');

  return value;
}

export const fileId = parseFileId('0123456789abcdef0123456789abcdef01234567');

export function imageElement(id = 'image', patch: Partial<ExcalidrawImageElement> = {}): ExcalidrawImageElement {
  if (!imageId(fileId)) throw new Error('invalid image fixture ID');

  return { ...newImageElement({ type: 'image', x: 20, y: 30, width: 80, height: 40, status: 'saved', fileId }), id, ...patch };
}

export const imageFile = () => ({ id: fileId, mimeType: 'image/png', dataURL: imageData, created: 1 });

export const indexedRectangle = (id: string) => syncInvalidIndices([rectangle(id)])[0];

export function canvasEnvironment() {
  const context = {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    setLineDash: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    ellipse: vi.fn(),
    rect: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    drawImage: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    roundRect: vi.fn(),
    clip: vi.fn(),
    fillText: vi.fn(),
    measureText: vi.fn((text: string) => ({ width: Array.from(text).length * 10 })),
  };

  // Only jsdom's absent graphics API is cast. Scene data uses published constructors.
  const browserContext = context as unknown as CanvasRenderingContext2D;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(browserContext);
  vi.stubGlobal('CSS', { supports: () => true });

  return { context, browserContext };
}
