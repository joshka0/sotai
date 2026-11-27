import { getCommonBounds, getFrameLikeTitle, getRootElements, newTextElement, type TextMetricsProvider } from '@excalidraw/element';
import { FONT_FAMILY, FRAME_STYLE, getFontString } from '@excalidraw/common';
import type { ExcalidrawElement, ExcalidrawTextElement } from '@excalidraw/element/types';
import type { BoardExportScene } from '../boardExportPayload';
import type { BoardFontText } from '../boardFontSelection';
import { rotateBoardFrameTitle } from '../boardFrame';
import { prepareScene } from '../boardScene';
import { withBoardTextMetrics } from '../boardTextMetrics';
import { exportEmbeddableLabel, exportEmbeddableText } from './exportLabel';
import type { ExportTypography } from './exportTypography';

const PADDING = 10;

const idleMetrics: TextMetricsProvider = {
  getLineWidth(text, font) {
    const context = document.createElement('canvas').getContext('2d');

    if (!context) throw new Error('Text metrics are unavailable');
    context.font = font;

    return context.measureText(text).width;
  },
};

export interface ExportDrawing {
  elements: ExcalidrawElement[];
  map: Map<string, ExcalidrawElement>;
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
  typography?: ExportTypography;
}

function exportFontFamily(fontFamily: number): number {
  return fontFamily === FONT_FAMILY.Helvetica ? FONT_FAMILY['Liberation Sans'] : fontFamily;
}

export function exportFontInputs(scene: BoardExportScene): BoardFontText[] {
  return scene.elements.flatMap((element) => {
    if (element.isDeleted) return [];

    if (element.type === 'text') return [{ fontFamily: exportFontFamily(element.fontFamily), text: element.text }];

    if (element.type === 'frame' || element.type === 'magicframe') {
      return [{ fontFamily: FONT_FAMILY['Liberation Sans'], text: `${getFrameLikeTitle(element)}...` }];
    }

    if (element.type === 'iframe' || element.type === 'embeddable') {
      return [{ fontFamily: FONT_FAMILY['Liberation Sans'], text: exportEmbeddableText(element) }];
    }

    return [];
  });
}

export function renderedExportFontInputs(scene: BoardExportScene, doc: Document, typography?: ExportTypography): BoardFontText[] {
  return withExportDrawing(
    scene,
    doc,
    (drawing) =>
      drawing.elements.flatMap((element) => {
        if (element.type === 'text') return [{ fontFamily: element.fontFamily, text: element.text }];

        if (element.type === 'iframe' || element.type === 'embeddable') {
          const label = exportEmbeddableLabel(element, typography);

          return [{ fontFamily: label.fontFamily, text: label.text }];
        }

        return [];
      }),
    typography,
  );
}

export function withExportDrawing<T>(scene: BoardExportScene, doc: Document, draw: (drawing: ExportDrawing) => T, typography?: ExportTypography): T {
  const context = doc.createElement('canvas').getContext('2d');

  if (!context) throw new Error('Text metrics are unavailable');

  const metrics: TextMetricsProvider = {
    getLineWidth(text, font) {
      context.font = typography?.font(font) ?? font;

      return context.measureText(text).width;
    },
  };

  return withBoardTextMetrics(metrics, idleMetrics, scene.elements, () => {
    const prepared = prepareScene(scene.elements);
    const css = doc.defaultView?.CSS;

    if (!css) throw new Error('Board color validation is unavailable');

    for (const element of prepared.elements) {
      for (const color of [element.strokeColor, element.backgroundColor]) {
        if (/var\s*\(|\\/i.test(color) || !css.supports('color', color)) {
          throw new Error('Board contains an invalid color');
        }
      }
    }

    const elements: ExcalidrawElement[] = [];

    for (const original of prepared.elements) {
      const element =
        original.type === 'text' && (typography || original.fontFamily === FONT_FAMILY.Helvetica)
          ? {
              ...original,
              fontFamily: exportFontFamily(original.fontFamily),
              text: typography?.text(exportFontFamily(original.fontFamily), original.text) ?? original.text,
            }
          : original;

      if (element.type === 'frame' || element.type === 'magicframe') {
        const lineHeight = FRAME_STYLE.nameLineHeight;

        if (!Number.isFinite(lineHeight) || lineHeight <= 0) throw new Error('Invalid frame label line height');

        const label = newTextElement({
          x: element.x,
          y: element.y - FRAME_STYLE.nameOffsetY,
          fontFamily: FONT_FAMILY['Liberation Sans'],
          fontSize: FRAME_STYLE.nameFontSize,
          lineHeight: lineHeight as ExcalidrawTextElement['lineHeight'],
          strokeColor: FRAME_STYLE.nameColorLightTheme,
          text: typography?.text(FONT_FAMILY['Liberation Sans'], getFrameLikeTitle(element)) ?? getFrameLikeTitle(element),
        });

        const font = getFontString(label);
        context.font = typography?.font(font) ?? font;
        let text = label.text;

        if (context.measureText(text).width > element.width) {
          for (let length = text.length; length > 0; length--) {
            const shortened = `${text.slice(0, length)}...`;

            if (context.measureText(shortened).width <= element.width) {
              text = shortened;
              break;
            }
          }
        }

        const title = rotateBoardFrameTitle(element, {
          x: label.x,
          y: label.y - label.height,
          width: Math.min(label.width, element.width),
          height: label.height,
        });

        elements.push({ ...label, ...title, angle: element.angle, text });
      }

      elements.push(element);
    }

    const map = new Map(elements.map((element) => [element.id, element]));
    const roots = getRootElements(elements);
    const [minX, minY, maxX, maxY] = roots.length ? getCommonBounds(roots, map) : [0, 0, 1, 1];
    const width = Math.max(1, maxX - minX) + 2 * PADDING;
    const height = Math.max(1, maxY - minY) + 2 * PADDING;

    if (![minX, minY, width, height].every(Number.isFinite)) throw new Error('Board export has invalid bounds');

    return draw({ elements, map, width, height, offsetX: PADDING - minX, offsetY: PADDING - minY, typography });
  });
}
