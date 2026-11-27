import { newImageElement } from '@excalidraw/element';
import type { ExcalidrawElement, ExcalidrawImageElement } from '@excalidraw/element/types';
import type { BinaryFileData } from '@excalidraw/excalidraw/types';
import { insertBoardElement } from './boardInsert';

export type BoardImageMime = 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp' | 'image/bmp' | 'image/x-icon' | 'image/avif' | 'image/jfif' | 'image/svg+xml';

export interface BoardImageInput {
  id: string;
  mimeType: BoardImageMime;
  dataURL: string;
  naturalWidth: number;
  naturalHeight: number;
  created: number;
}

export type BoardImageInsert =
  | { type: 'created'; element: ExcalidrawElement; file: BinaryFileData }
  | { type: 'invalid' };

export type BoardImagesInsert =
  | { type: 'created'; elements: readonly ExcalidrawElement[]; files: Readonly<Record<string, BinaryFileData>> }
  | { type: 'invalid' };

export const MAX_BOARD_IMAGE_BYTES = 4 * 1024 * 1024;

export function insertBoardImage(
  source: readonly ExcalidrawElement[], input: BoardImageInput,
  center: { x: number; y: number }, viewportHeight: number, zoom: number,
): BoardImageInsert {
  const prefix = `data:${input.mimeType};base64,`;

  if (!/^[0-9a-f]{40}$/.test(input.id) || !input.dataURL.startsWith(prefix)) return { type: 'invalid' };
  const base64 = input.dataURL.slice(prefix.length);

  if (!base64 || base64.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) return { type: 'invalid' };
  const bytes = base64.length / 4 * 3 - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);

  if (bytes > MAX_BOARD_IMAGE_BYTES || bytes < 1 ||
      ![input.naturalWidth, input.naturalHeight, input.created, center.x, center.y, viewportHeight, zoom].every(Number.isFinite) ||
      input.naturalWidth <= 0 || input.naturalHeight <= 0 || input.created < 0 || viewportHeight <= 0 || zoom <= 0) return { type: 'invalid' };
  const maxHeight = Math.min(Math.max(viewportHeight - 120, 160), Math.floor(viewportHeight * 0.5) / zoom);
  const height = Math.min(input.naturalHeight, maxHeight);
  const width = height * input.naturalWidth / input.naturalHeight;

  if (!(width > 0 && height > 0 && Number.isFinite(width))) return { type: 'invalid' };
  // The validated digest and data URL have the format required by the upstream brands.
  const id = input.id as NonNullable<ExcalidrawImageElement['fileId']>;

  const element = newImageElement({ type: 'image', fileId: id, status: 'saved',
    x: center.x - width / 2, y: center.y - height / 2, width, height });

  const result = insertBoardElement(source, element);

  if (result.type !== 'created') return { type: 'invalid' };

  const file: BinaryFileData = { id, mimeType: input.mimeType, dataURL: input.dataURL as BinaryFileData['dataURL'],
    created: input.created, lastRetrieved: input.created };

  return { type: 'created', element: result.element, file };
}

export function insertBoardImages(
  source: readonly ExcalidrawElement[], inputs: readonly BoardImageInput[],
  center: { x: number; y: number }, viewportHeight: number, zoom: number,
): BoardImagesInsert {
  if (!inputs.length) return { type: 'invalid' };
  const scene = [...source];
  const elements: ExcalidrawElement[] = [];
  const files: Record<string, BinaryFileData> = {};
  let right: number | null = null;

  for (const input of inputs) {
    const inserted = insertBoardImage(scene, input, center, viewportHeight, zoom);

    if (inserted.type !== 'created') return { type: 'invalid' };
    const previous = files[input.id];

    if (previous && (previous.mimeType !== inserted.file.mimeType || previous.dataURL !== inserted.file.dataURL)) return { type: 'invalid' };
    const element: ExcalidrawElement = right === null ? inserted.element : { ...inserted.element, x: right + 24 / zoom };

    if (!Number.isFinite(element.x + element.width)) return { type: 'invalid' };
    scene.push(element);
    elements.push(element);

    if (!previous) files[input.id] = inserted.file;
    right = element.x + element.width;
  }

  return { type: 'created', elements, files };
}
