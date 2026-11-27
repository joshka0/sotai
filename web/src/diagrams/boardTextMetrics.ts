import { charWidth, setCustomTextMetricsProvider, type TextMetricsProvider } from '@excalidraw/element';
import { getFontString } from '@excalidraw/common';
import type { ExcalidrawElement, FontString } from '@excalidraw/element/types';

let current: TextMetricsProvider | null = null;

/** Run synchronously; the idle provider must not retain a board or session. */
export function withBoardTextMetrics<T>(
  metrics: TextMetricsProvider,
  idle: TextMetricsProvider,
  scene: readonly ExcalidrawElement[],
  operation: () => T,
): T {
  const fonts = new Set<FontString>();

  for (const element of scene) {
    if (element.type === 'text') fonts.add(getFontString(element));
  }

  for (const font of fonts) charWidth.clearCache(font);

  const previous = current;

  const scoped: TextMetricsProvider = {
    getLineWidth(text, font) {
      fonts.add(font);
      const width = metrics.getLineWidth(text, font);

      if (!Number.isFinite(width) || width < 0) throw new Error('Invalid board text measurement');

      return width;
    },
  };

  current = scoped;
  setCustomTextMetricsProvider(scoped);

  try {
    return operation();
  } finally {
    for (const font of fonts) charWidth.clearCache(font);
    current = previous;
    setCustomTextMetricsProvider(previous ?? idle);
  }
}
