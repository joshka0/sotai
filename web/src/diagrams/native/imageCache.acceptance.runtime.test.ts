// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import * as Y from 'yjs';
import { createBoardImageCache } from './imageCache';
import { loadExportImages } from './exportImages';
import { filesFromMap } from '../boardYdoc';
import { fileId, imageData, imageElement, imageFile } from './batch3.acceptance.steps';
import { snapshotBoardExport } from '../boardExportPayload';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function fixture() {
  const images: HTMLImageElement[] = [];
  vi.stubGlobal(
    'Image',
    class {
      constructor() {
        const image = document.createElement('img');
        images.push(image);

        return image;
      }
    },
  );
  const doc = new Y.Doc();
  const files = doc.getMap<unknown>('files');
  const schedule = vi.fn();
  let current = true;
  const cache = createBoardImageCache(() => current, schedule);

  return {
    images,
    files,
    schedule,
    cache,
    retire: () => {
      current = false;
      cache.close();
    },
    update: () => cache.update(filesFromMap(files)),
    close: () => {
      cache.close();
      doc.destroy();
    },
  };
}

test('BRD-043/124/126 late file arrival decodes once and shared image bytes remain available', () => {
  const f = fixture();

  try {
    f.update();
    expect(f.images).toHaveLength(0);
    f.files.set(fileId, imageFile());
    f.update();
    f.update();
    expect(f.images).toHaveLength(1);
    f.images[0].dispatchEvent(new Event('load'));
    expect(f.cache.imageCache.get(fileId)).toMatchObject({ image: f.images[0], mimeType: 'image/png' });
    expect(f.schedule).toHaveBeenCalledOnce();
    f.update();
    expect(f.images).toHaveLength(1);
    expect(f.images[0].getAttribute('src')).toBe(imageData);
  } finally {
    f.close();
  }
});

test('BRD-124 failed image decode schedules one redraw and does not loop or cache an empty image', () => {
  const f = fixture();

  try {
    f.files.set(fileId, imageFile());
    f.update();
    f.images[0].dispatchEvent(new Event('error'));
    f.update();
    expect(f.schedule).toHaveBeenCalledOnce();
    expect(f.images).toHaveLength(1);
    expect(f.cache.imageCache.size).toBe(0);
  } finally {
    f.close();
  }
});

test.each([{ dataURL: 'https://example.com/private.png' }, { mimeType: 'text/html', dataURL: 'data:text/html;base64,PGgxPg==' }])(
  'BRD-124/227 unsupported image record starts no external read: %j',
  (patch) => {
    const f = fixture();

    try {
      f.files.set(fileId, { ...imageFile(), ...patch });
      f.update();
      expect(f.images).toHaveLength(0);
      expect(f.cache.imageCache.size).toBe(0);
    } finally {
      f.close();
    }
  },
);

test('BRD-064/125 retirement detaches image callbacks, drops bytes and ignores a captured late decode', () => {
  const f = fixture();

  try {
    f.files.set(fileId, imageFile());
    f.update();
    const image = f.images[0];
    const late = image.onload;
    f.retire();
    expect(image.onload).toBeNull();
    expect(image.onerror).toBeNull();
    expect(image.hasAttribute('src')).toBe(false);
    late?.call(image, new Event('load'));
    expect(f.cache.imageCache.size).toBe(0);
    expect(f.schedule).not.toHaveBeenCalled();
  } finally {
    f.close();
  }
});

test('BRD-064/125 a replacement board does not inherit another board image cache', () => {
  const first = fixture();
  first.files.set(fileId, imageFile());
  first.update();
  first.images[0].dispatchEvent(new Event('load'));
  const second = fixture();

  try {
    expect(first.cache.imageCache.size).toBe(1);
    first.retire();
    second.files.set(fileId, imageFile());
    second.update();
    expect(second.cache.imageCache.size).toBe(0);
    expect(second.images).toHaveLength(1);
    second.images[0].dispatchEvent(new Event('load'));
    expect(second.cache.imageCache.get(fileId)?.image).toBe(second.images[0]);
    expect(first.cache.imageCache.size).toBe(0);
  } finally {
    first.close();
    second.close();
  }
});

test('BRD-124/127 export decodes a shared file once, then releases bytes and callbacks', async () => {
  const created: HTMLImageElement[] = [];
  const create = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation((tag, options) => {
    const element = create(tag, options);

    if (element instanceof HTMLImageElement) created.push(element);

    return element;
  });
  const input = snapshotBoardExport([imageElement('a'), imageElement('b')], { [fileId]: imageFile() });
  const pending = loadExportImages(input, document, new AbortController().signal);
  expect(created).toHaveLength(1);
  created[0].dispatchEvent(new Event('load'));
  const result = await pending;
  expect(result.cache.size).toBe(1);
  expect(result.cache.get(fileId)?.image).toBe(created[0]);
  result.close();
  expect(result.cache.size).toBe(0);
  expect(created[0].hasAttribute('src')).toBe(false);
  expect(created[0].onload).toBeNull();
});

test('BRD-125/178 export image timeout rejects rather than hanging with a partial output', async () => {
  vi.useFakeTimers();
  const scene = snapshotBoardExport([imageElement()], { [fileId]: imageFile() });
  const pending = loadExportImages(scene, document, new AbortController().signal);
  const rejected = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  await vi.advanceTimersByTimeAsync(30_000);
  await rejected;
});
