import { MAX_BOARD_IMAGE_BYTES, type BoardImageInput, type BoardImageMime } from '../boardImage';
import type { FitViewport } from '../boardFit';
import { abortable } from './abortable';

export type ImageInputFailure = 'imageFailed' | 'imageTooLarge' | 'imageBusy';

export interface StagedImages {
  inputs: readonly BoardImageInput[];
  center: { x: number; y: number };
  viewportHeight: number;
  zoom: number;
}

interface PendingImage {
  token: number;
  controller: AbortController;
  timer: ReturnType<typeof setTimeout>;
  staged: StagedImages | null;
}

const IMAGE_WAIT_MS = 60_000;

const MAX_IMAGE_DIMENSION = 1440;

class ImageImportError extends Error {
  constructor(readonly reason: ImageInputFailure) {
    super(reason);
  }
}

function imageMime(value: string): BoardImageMime | null {
  const mime = value.toLowerCase();

  switch (mime) {
    case 'image/png':
    case 'image/jpeg':
    case 'image/gif':
    case 'image/webp':
    case 'image/bmp':
    case 'image/x-icon':
    case 'image/avif':
    case 'image/jfif':
    case 'image/svg+xml':
      return mime;
    default:
      return null;
  }
}

function readFile(file: Blob, signal: AbortSignal): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Image import canceled', 'AbortError'));

      return;
    }

    const reader = new FileReader();

    const cleanup = () => {
      reader.onload = null;
      reader.onerror = null;
      signal.removeEventListener('abort', abort);
    };

    const abort = () => {
      cleanup();
      reader.abort();
      reject(new DOMException('Image import canceled', 'AbortError'));
    };

    reader.onload = () => {
      const result = reader.result;
      cleanup();

      if (result instanceof ArrayBuffer) resolve(result);
      else reject(new Error('Image file could not be read'));
    };

    reader.onerror = () => {
      cleanup();
      reject(new Error('Image file could not be read'));
    };

    signal.addEventListener('abort', abort, { once: true });

    try {
      reader.readAsArrayBuffer(file);
    } catch {
      cleanup();
      reject(new Error('Image file could not be read'));
    }
  });
}

function readImage(doc: Document, url: string, signal: AbortSignal): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Image import canceled', 'AbortError'));

      return;
    }

    const image = doc.createElement('img');

    const cleanup = () => {
      image.onload = null;
      image.onerror = null;
      signal.removeEventListener('abort', abort);
    };

    const abort = () => {
      cleanup();
      image.removeAttribute('src');
      reject(new DOMException('Image import canceled', 'AbortError'));
    };

    image.onload = () => {
      cleanup();

      if (image.naturalWidth > 0 && image.naturalHeight > 0) resolve(image);
      else {
        image.removeAttribute('src');
        reject(new Error('Image has no dimensions'));
      }
    };

    image.onerror = () => {
      cleanup();
      image.removeAttribute('src');
      reject(new Error('Image could not be decoded'));
    };

    signal.addEventListener('abort', abort, { once: true });
    image.src = url;
  });
}

function resizedBlob(canvas: HTMLCanvasElement, mimeType: string, signal: AbortSignal): Promise<Blob> {
  return new Promise((resolve, reject) => {
    let settled = false;

    const finish = (blob: Blob | null) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', abort);

      if (signal.aborted) reject(new DOMException('Image import canceled', 'AbortError'));
      else if (!blob || blob.type !== mimeType) reject(new Error('Image could not be resized'));
      else resolve(blob);
    };

    const abort = () => finish(null);

    if (signal.aborted) {
      abort();

      return;
    }

    signal.addEventListener('abort', abort, { once: true });

    try {
      canvas.toBlob(finish, mimeType, 0.8);
    } catch {
      finish(null);
    }
  });
}

async function prepareImage(file: File, mimeType: BoardImageMime, doc: Document, signal: AbortSignal): Promise<BoardImageInput> {
  const resizable = mimeType === 'image/png' || mimeType === 'image/jpeg' || mimeType === 'image/webp';

  if (!resizable && file.size > MAX_BOARD_IMAGE_BYTES) throw new ImageImportError('imageTooLarge');
  const url = URL.createObjectURL(file);
  let image: HTMLImageElement | null = null;

  try {
    image = await readImage(doc, url, signal);
    const bytes = new Uint8Array(await readFile(file, signal));
    const digest = new Uint8Array(await abortable(crypto.subtle.digest('SHA-1', bytes), signal));
    const id = [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    let stored = bytes;

    let width = image.naturalWidth,
      height = image.naturalHeight;

    if (resizable && (Math.max(width, height) > MAX_IMAGE_DIMENSION || file.size > MAX_BOARD_IMAGE_BYTES)) {
      const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(width, height));
      const canvas = doc.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));

      try {
        const context = canvas.getContext('2d');

        if (!context) throw new Error('Image canvas is unavailable');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await resizedBlob(canvas, mimeType, signal);

        if (blob.size > MAX_BOARD_IMAGE_BYTES) throw new ImageImportError('imageTooLarge');
        stored = new Uint8Array(await readFile(blob, signal));
        width = canvas.width;
        height = canvas.height;
      } finally {
        canvas.width = 1;
        canvas.height = 1;
      }
    }

    if (stored.byteLength > MAX_BOARD_IMAGE_BYTES) throw new ImageImportError('imageTooLarge');
    const chunks: string[] = [];

    for (let index = 0; index < stored.length; index += 8192) chunks.push(String.fromCharCode(...stored.subarray(index, index + 8192)));
    const dataURL = `data:${mimeType};base64,${btoa(chunks.join(''))}`;
    signal.throwIfAborted();

    return { id, mimeType, dataURL, naturalWidth: width, naturalHeight: height, created: Date.now() };
  } finally {
    image?.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}

export function attachBoardImageInput(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  callbacks: {
    editable: () => boolean;
    viewport: () => FitViewport | null;
    started: (token: number) => void;
    ready: (token: number) => void;
    failed: (token: number | null, reason: ImageInputFailure) => void;
  },
) {
  let closed = false;
  let sequence = 0;
  let active: PendingImage | null = null;
  const picker = canvas.ownerDocument.createElement('input');
  picker.type = 'file';
  picker.accept = 'image/*';
  picker.multiple = true;
  picker.hidden = true;
  canvas.append(picker);

  const cancel = () => {
    const request = active;

    if (!request) return null;
    active = null;
    clearTimeout(request.timer);
    request.staged = null;
    request.controller.abort();

    return request.token;
  };

  const fail = (request: PendingImage, reason: ImageInputFailure = 'imageFailed') => {
    if (active !== request || closed || signal.aborted) return;
    const token = cancel();

    if (token !== null) callbacks.failed(token, reason);
  };

  const start = (files: FileList | readonly File[], point: { x: number; y: number } | null) => {
    if (closed || signal.aborted || !callbacks.editable()) return;
    const viewport = callbacks.viewport();

    if (!viewport || !(viewport.zoom > 0) || !canvas.clientWidth || !canvas.clientHeight) return;

    if (active) {
      callbacks.failed(null, 'imageBusy');

      return;
    }

    const selected = Array.from(files).map((file) => ({ file, mime: imageMime(file.type) }));

    if (!selected.length || selected.some(({ file, mime }) => !mime || file.size < 1)) {
      callbacks.failed(null, 'imageFailed');

      return;
    }

    const rect = canvas.getBoundingClientRect();

    const center = point
      ? { x: (point.x - rect.left) / viewport.zoom - viewport.scrollX, y: (point.y - rect.top) / viewport.zoom - viewport.scrollY }
      : { x: canvas.clientWidth / 2 / viewport.zoom - viewport.scrollX, y: canvas.clientHeight / 2 / viewport.zoom - viewport.scrollY };

    if (![center.x, center.y].every(Number.isFinite)) {
      callbacks.failed(null, 'imageFailed');

      return;
    }

    const token = ++sequence;
    const controller = new AbortController();

    const timer = setTimeout(() => {
      if (active?.controller === controller) fail(active);
    }, IMAGE_WAIT_MS);

    const request: PendingImage = { token, controller, timer, staged: null };
    active = request;
    callbacks.started(token);
    void (async () => {
      const inputs: BoardImageInput[] = [];

      for (const { file, mime } of selected) {
        if (!mime) throw new ImageImportError('imageFailed');
        inputs.push(await prepareImage(file, mime, canvas.ownerDocument, controller.signal));
      }

      return inputs;
    })()
      .then((inputs) => {
        if (active !== request || closed || signal.aborted || controller.signal.aborted) return;
        request.staged = { inputs, center, viewportHeight: canvas.clientHeight, zoom: viewport.zoom };
        callbacks.ready(token);
      })
      .catch((error) => fail(request, error instanceof ImageImportError ? error.reason : 'imageFailed'));
  };

  const chosen = () => {
    if (picker.files?.length) start(picker.files, null);
    picker.value = '';
  };

  const paste = (event: ClipboardEvent) => {
    const files = event.clipboardData?.files;

    if (!callbacks.editable() || !files?.length || ![...files].some((file) => file.type.startsWith('image/'))) return;
    event.preventDefault();
    start(files, null);
  };

  const drag = (event: DragEvent) => {
    if (callbacks.editable() && event.dataTransfer?.types.includes('Files')) event.preventDefault();
  };

  const drop = (event: DragEvent) => {
    if (!callbacks.editable() || !event.dataTransfer?.files.length) return;
    event.preventDefault();
    start(event.dataTransfer.files, { x: event.clientX, y: event.clientY });
  };

  const close = () => {
    if (closed) return;
    closed = true;
    signal.removeEventListener('abort', close);
    cancel();
    canvas.removeEventListener('paste', paste);
    canvas.removeEventListener('dragover', drag);
    canvas.removeEventListener('drop', drop);
    picker.removeEventListener('change', chosen);
    picker.value = '';
    picker.remove();
  };

  canvas.addEventListener('paste', paste);
  canvas.addEventListener('dragover', drag);
  canvas.addEventListener('drop', drop);
  picker.addEventListener('change', chosen);

  if (signal.aborted) close();
  else signal.addEventListener('abort', close, { once: true });

  return {
    pick(): boolean {
      if (closed || signal.aborted || active || !callbacks.editable()) return false;

      try {
        if (typeof picker.showPicker === 'function') picker.showPicker();
        else picker.click();

        return true;
      } catch {
        return false;
      }
    },
    take(token: number): StagedImages | null {
      if (!active || active.token !== token || !active.staged) return null;
      const staged = active.staged;
      cancel();

      return staged;
    },
    cancel,
    close,
  };
}
