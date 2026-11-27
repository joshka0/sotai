// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { createHash, webcrypto } from 'node:crypto';
import * as Y from 'yjs';
import { attachBoardImageInput } from './imageInput';
import { createBoardEditor } from './editor';
import { browserEnvironment, clearRooms, openFixtureRoom, rooms } from './acceptance.steps';
import { canvasEnvironment, imageData } from './batch3.acceptance.steps';
import { readyBoard } from '../../app/fk/root/board.acceptance.steps';

afterEach(() => {
  clearRooms();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const bytes = () => Uint8Array.from(atob(imageData.split(',')[1]), (c) => c.charCodeAt(0));

function fixture(options: { editable?: boolean; decode?: boolean; width?: number; height?: number } = {}) {
  browserEnvironment();
  const drawing = canvasEnvironment();
  vi.stubGlobal('crypto', webcrypto);
  const urls: Blob[] = [];
  const revoke = vi.fn();
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL(blob: Blob) {
        urls.push(blob);

        return 'blob:image-input';
      }
      static revokeObjectURL = revoke;
    },
  );
  const images: HTMLImageElement[] = [];
  const create = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation((name, opts) => {
    const element = create(name, opts);

    if (element instanceof HTMLImageElement) {
      Object.defineProperties(element, { naturalWidth: { value: options.width ?? 80 }, naturalHeight: { value: options.height ?? 40 } });
      images.push(element);

      if (options.decode !== false) queueMicrotask(() => element.dispatchEvent(new Event('load')));
    }

    return element;
  });
  const canvas = document.createElement('canvas');
  const controller = new AbortController();
  const started = vi.fn();
  const ready = vi.fn();
  const failed = vi.fn();

  const input = attachBoardImageInput(canvas, controller.signal, {
    editable: () => options.editable !== false,
    viewport: () => ({ zoom: 2, scrollX: -30, scrollY: 40 }),
    started,
    ready,
    failed,
  });

  const file = new File([bytes()], 'acceptance.png', { type: 'image/png' });

  const paste = (files = [file]) => {
    const event = new Event('paste', { cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: { files } });
    canvas.dispatchEvent(event);

    return event;
  };

  return {
    input,
    controller,
    canvas,
    started,
    ready,
    failed,
    images,
    urls,
    revoke,
    drawing,
    paste,
    file,
    close: () => {
      input.close();
      canvas.remove();
    },
  };
}

test('BRD-122/126 image paste stages exact bytes and a digest at the camera-adjusted center', async () => {
  const f = fixture();

  try {
    expect(f.paste().defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(f.ready).toHaveBeenCalledWith(1));
    expect(f.input.take(2)).toBeNull();
    const result = f.input.take(1);
    expect(result).toMatchObject({
      center: { x: 230, y: 110 },
      zoom: 2,
      viewportHeight: 600,
      inputs: [{ id: createHash('sha1').update(bytes()).digest('hex'), mimeType: 'image/png', dataURL: imageData, naturalWidth: 80, naturalHeight: 40 }],
    });
    expect(result?.inputs).toHaveLength(1);
    expect(f.input.take(1)).toBeNull();
    expect(f.revoke).toHaveBeenCalledWith('blob:image-input');
    expect(f.images[0].hasAttribute('src')).toBe(false);
  } finally {
    f.close();
  }
});

test('BRD-122/163/164 editor commits image and file in one Yjs update, replicates, and undoes the element', async () => {
  const f = fixture();
  const peer = new Y.Doc();

  try {
    f.paste();
    await vi.waitFor(() => expect(f.ready).toHaveBeenCalledWith(1));
    const staged = f.input.take(1);

    if (!staged) throw new Error('image staging failed');
    openFixtureRoom({
      pageId: 'insert-image',
      collabUrl: 'ws://example.invalid',
      getSpace: () => 'eng',
      getIdentity: () => ({ name: 'Casey', color: '#123456', colorLight: '#abcdef' }),
      onReady() {},
    });
    const room = rooms[0].session;
    const updates: Uint8Array[] = [];
    room.doc.on('update', (update) => updates.push(update));
    const editor = createBoardEditor(room, { getLineWidth: () => 10 }, { getLineWidth: () => 10 }, () => {});
    editor.setLive(true);

    try {
      const prepared = editor.prepareImages(staged, readyBoard({ mode: 'edit' }));

      if (prepared.type !== 'prepared') throw new Error('image preparation failed');
      expect(prepared.write.commit()).toMatchObject({ type: 'history', canUndo: true });
      expect(updates).toHaveLength(1);
      Y.applyUpdate(peer, updates[0], 'wire');
      expect(peer.getMap('files').get(staged.inputs[0].id)).toMatchObject({ dataURL: imageData, mimeType: 'image/png' });
      expect(peer.getMap('elements').size).toBe(1);
      expect([...peer.getMap('elements').values()]).toEqual([expect.objectContaining({ type: 'image', fileId: staged.inputs[0].id })]);
      expect(editor.perform({ _tag: 'Undo' }, readyBoard({ mode: 'edit' }))).toMatchObject({ canUndo: false, canRedo: true });
      expect([...room.elements.values()]).toEqual([expect.objectContaining({ isDeleted: true })]);
      expect(room.files.size).toBe(1);
    } finally {
      editor.close();
    }
  } finally {
    f.close();
    peer.destroy();
  }
});

test('BRD-095/096 View mode cannot open a picker or consume pasted images', () => {
  const f = fixture({ editable: false });

  try {
    expect(f.input.pick()).toBe(false);
    expect(f.paste().defaultPrevented).toBe(false);
    expect(f.started).not.toHaveBeenCalled();
    expect(f.images).toHaveLength(0);
  } finally {
    f.close();
  }
});

test('BRD-091/122 several clipboard images stage as one batch in paste order', async () => {
  const f = fixture();
  const second = new File([bytes()], 'second.png', { type: 'image/png' });

  try {
    f.paste([f.file, second]);
    expect(f.started).toHaveBeenCalledExactlyOnceWith(1);
    await vi.waitFor(() => expect(f.ready).toHaveBeenCalledExactlyOnceWith(1));
    expect(f.input.take(1)?.inputs).toHaveLength(2);
    expect(f.failed).not.toHaveBeenCalled();
  } finally {
    f.close();
  }
});

test('BRD-091/122 a clipboard batch with one file that is not an image fails before reading or staging any image', () => {
  const f = fixture();

  try {
    f.paste([f.file, new File(['text'], 'note.txt', { type: 'text/plain' })]);
    expect(f.failed).toHaveBeenCalledWith(null, 'imageFailed');
    expect(f.started).not.toHaveBeenCalled();
    expect(f.images).toHaveLength(0);
  } finally {
    f.close();
  }
});

test('BRD-064/125 retirement while decode waits removes the picker and fences its captured late callback', async () => {
  const f = fixture({ decode: false });

  try {
    f.paste();
    const image = f.images[0];
    const late = image.onload;
    f.controller.abort();
    expect(f.canvas.querySelector('input')).toBeNull();
    expect(image.hasAttribute('src')).toBe(false);
    late?.call(image, new Event('load'));
    await Promise.resolve();
    await Promise.resolve();
    expect(f.ready).not.toHaveBeenCalled();
    expect(f.input.take(1)).toBeNull();
    expect(f.failed).not.toHaveBeenCalled();
  } finally {
    f.close();
  }
});

test('BRD-124 a stalled image decode fails at 60 seconds and permits another picker', async () => {
  vi.useFakeTimers();
  const f = fixture({ decode: false });

  try {
    f.paste();
    await vi.advanceTimersByTimeAsync(59_999);
    expect(f.failed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(f.failed).toHaveBeenCalledExactlyOnceWith(1, 'imageFailed');
    expect(f.input.take(1)).toBeNull();
    expect(f.input.pick()).toBe(true);
  } finally {
    f.close();
  }
});

test('BRD-122 large decoded raster input is resized to 1440 pixels with its aspect ratio preserved', async () => {
  const f = fixture({ width: 2000, height: 1000 });
  const sizes: number[][] = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, callback) {
    sizes.push([this.width, this.height]);
    callback(new Blob([bytes()], { type: 'image/png' }));
  });

  try {
    f.paste();
    await vi.waitFor(() => expect(f.ready).toHaveBeenCalledWith(1));
    const image = f.input.take(1);
    expect(sizes).toEqual([[1440, 720]]);
    expect(image?.inputs).toMatchObject([{ naturalWidth: 1440, naturalHeight: 720 }]);
  } finally {
    f.close();
  }
});
