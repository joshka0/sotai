import { newTextElement, wrapText } from '@excalidraw/element';
import { FONT_FAMILY, getFontString } from '@excalidraw/common';
import type { ExcalidrawEmbeddableElement, ExcalidrawIframeElement } from '@excalidraw/element/types';
import type { ExportTypography } from './exportTypography';

export function exportEmbeddableText(element: ExcalidrawEmbeddableElement | ExcalidrawIframeElement): string {
  return element.type === 'iframe' ? 'IFrame element' : element.link || 'Empty Web-Embed';
}

export function exportEmbeddableLabel(element: ExcalidrawEmbeddableElement | ExcalidrawIframeElement, typography?: ExportTypography) {
  const original = exportEmbeddableText(element);
  const text = typography?.text(FONT_FAMILY['Liberation Sans'], original) ?? original;
  const fontSize = Math.max(Math.min(element.width / 2, element.width / text.length), element.width / 30);
  const font = getFontString({ fontSize, fontFamily: FONT_FAMILY['Liberation Sans'] });

  return newTextElement({ x: element.x + element.width / 2, y: element.y + element.height / 2,
    strokeColor: element.strokeColor !== 'transparent' ? element.strokeColor : 'black', backgroundColor: 'transparent',
    fontFamily: FONT_FAMILY['Liberation Sans'], fontSize, text: wrapText(text, font, element.width - 20),
    textAlign: 'center', verticalAlign: 'middle', angle: element.angle });
}
