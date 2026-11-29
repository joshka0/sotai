import type { renderElement } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import type { BoardExportScene } from '../boardExportPayload';

type ImageCache = Parameters<typeof renderElement>[5]['imageCache'];

type ImageMime = ImageCache extends Map<infer _Key, infer Entry> ? (Entry extends { mimeType: infer Mime } ? Mime : never) : never;

function imageMime(value: unknown): ImageMime | null {
  switch (value) {
    case 'image/svg+xml':
    case 'image/png':
    case 'image/jpeg':
    case 'image/gif':
    case 'image/webp':
    case 'image/bmp':
    case 'image/x-icon':
    case 'image/avif':
    case 'image/jfif':
      return value;
    default:
      return null;
  }
}

export function boardImageFile(value: unknown): { mimeType: ImageMime; dataURL: string } {
  if (!value || typeof value !== 'object' || !('dataURL' in value) || typeof value.dataURL !== 'string') {
    throw new Error('Board image is unavailable for export');
  }

  const header = /^data:([^;,]+)(?:;|,)/i.exec(value.dataURL);
  const mimeType = imageMime(header?.[1]?.toLowerCase());

  if (!mimeType) throw new Error('Board image type is unavailable for export');

  return { mimeType, dataURL: value.dataURL };
}

function readImage(doc: Document, data: string, signal: AbortSignal, images: Set<HTMLImageElement>): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Board image loading was cancelled', 'AbortError'));

      return;
    }

    const image = doc.createElement('img');
    images.add(image);

    const finish = () => {
      image.onload = null;
      image.onerror = null;
      signal.removeEventListener('abort', abort);
    };

    const abort = () => {
      finish();
      image.removeAttribute('src');
      reject(new DOMException('Board image loading was cancelled', 'AbortError'));
    };

    image.onload = () => {
      finish();
      resolve(image);
    };

    image.onerror = () => {
      finish();
      reject(new Error('Board image could not be decoded'));
    };

    signal.addEventListener('abort', abort, { once: true });
    image.src = data;
  });
}

export async function loadExportImages(
  scene: BoardExportScene,
  doc: Document,
  signal: AbortSignal,
): Promise<{
  cache: ImageCache;
  close: () => void;
}> {
  const cache: ImageCache = new Map();
  const images = new Set<HTMLImageElement>();
  const controller = new AbortController();
  const abort = () => controller.abort();

  if (signal.aborted) controller.abort();
  else signal.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 30_000);

  const close = () => {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
    controller.abort();

    for (const image of images) {
      image.onload = null;
      image.onerror = null;
      image.removeAttribute('src');
    }

    images.clear();
    cache.clear();
  };

  try {
    const elements = scene.elements.filter((element): element is Extract<ExcalidrawElement, { type: 'image' }> => element.type === 'image');
    const unique = new Map<string, (typeof elements)[number]>();

    for (const element of elements) {
      if (!element.fileId) throw new Error('Board image is unavailable for export');
      unique.set(element.fileId, element);
    }

    const entries = [...unique.values()];
    let next = 0;

    const worker = async () => {
      while (next < entries.length) {
        const element = entries[next++];

        if (!element.fileId) throw new Error('Board image is unavailable for export');
        const file = boardImageFile(scene.files[element.fileId]);
        const image = await readImage(doc, file.dataURL, controller.signal, images);

        if (controller.signal.aborted) throw new DOMException('Board image loading was cancelled', 'AbortError');
        cache.set(element.fileId, { image, mimeType: file.mimeType });
      }
    };

    await Promise.all(Array.from({ length: Math.min(4, entries.length) }, worker));

    if (controller.signal.aborted) throw new DOMException('Board image loading was cancelled', 'AbortError');
    clearTimeout(timer);

    return { cache, close };
  } catch (error) {
    close();
    throw error;
  }
}
