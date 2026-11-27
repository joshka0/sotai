import type { StaticCanvasRenderConfig } from '@excalidraw/excalidraw/scene/types';
import type { filesFromMap } from '../boardYdoc';

export function createBoardImageCache(current: () => boolean, schedule: () => void) {
  const imageCache: StaticCanvasRenderConfig['imageCache'] = new Map();
  const loadingImages = new Map<string, HTMLImageElement>();
  const failedImages = new Set<string>();

  return {
    imageCache,
    update(files: ReturnType<typeof filesFromMap>) {
      for (const file of Object.values(files)) {
        if (imageCache.has(file.id) || loadingImages.has(file.id) || failedImages.has(file.id) ||
            typeof file.dataURL !== 'string' || !file.dataURL.startsWith('data:')) continue;
        const mime = file.mimeType;

        switch (mime) {
          case 'image/svg+xml': case 'image/png': case 'image/jpeg': case 'image/gif': case 'image/webp':
          case 'image/bmp': case 'image/x-icon': case 'image/avif': case 'image/jfif': break;
          default: continue;
        }

        const image = new Image();
        loadingImages.set(file.id, image);
        image.onload = () => {
          loadingImages.delete(file.id);

          if (!current()) return;
          imageCache.set(file.id, { image, mimeType: mime });
          schedule();
        };

        image.onerror = () => {
          loadingImages.delete(file.id);

          if (!current()) return;
          failedImages.add(file.id);
          schedule();
        };

        image.src = file.dataURL;
      }
    },
    close() {
      for (const image of loadingImages.values()) {
        image.onload = null;
        image.onerror = null;
        image.removeAttribute('src');
      }

      loadingImages.clear();
      imageCache.clear();
    },
  };
}
