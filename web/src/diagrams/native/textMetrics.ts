import type { TextMetricsProvider } from '@excalidraw/element';

export const idleBoardMetrics: TextMetricsProvider = {
  getLineWidth(text, font) {
    const context = document.createElement('canvas').getContext('2d');

    if (!context) throw new Error('Text metrics are unavailable');
    context.font = font;

    return context.measureText(text).width;
  },
};

export function createBoardTextMetrics(doc: Document): TextMetricsProvider {
  const context = doc.createElement('canvas').getContext('2d');

  return {
    getLineWidth(text, font) {
      if (!context) throw new Error('Text metrics are unavailable');
      context.font = font;

      return context.measureText(text).width;
    },
  };
}
