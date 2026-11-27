import { getContainerElement, getElementAbsoluteCoords, getLineHeightInPx, LinearElementEditor } from '@excalidraw/element';
import { getFontFamilyString, getVerticalOffset, isRTL } from '@excalidraw/common';
import type { ExcalidrawTextElement } from '@excalidraw/element/types';
import { appendSvgElement, elementTransform, svgNode, type SvgContext } from './svgContext';

export function renderSvgText(context: SvgContext, element: ExcalidrawTextElement): void {
  const drawing = context.drawing;
  let transform = elementTransform(element, drawing);
  const container = getContainerElement(element, drawing.map);

  if (container?.type === 'arrow' && element.containerId) {
    const position = LinearElementEditor.getBoundTextElementPosition(container, { ...element, containerId: element.containerId }, drawing.map);
    const [x1, y1, x2, y2] = getElementAbsoluteCoords(container, drawing.map);
    const cx = (x1 + x2) / 2 - position.x, cy = (y1 + y2) / 2 - position.y;
    transform = `translate(${position.x + drawing.offsetX} ${position.y + drawing.offsetY}) rotate(${element.angle * 180 / Math.PI} ${cx} ${cy})`;
  }

  const group = svgNode(context.root.ownerDocument, 'g', { transform });
  const lines = element.text.replace(/\r\n?/g, '\n').split('\n');
  const lineHeight = getLineHeightInPx(element.fontSize, element.lineHeight);
  const x = element.textAlign === 'center' ? element.width / 2 : element.textAlign === 'right' ? element.width : 0;
  const baseline = getVerticalOffset(element.fontFamily, element.fontSize, lineHeight);
  const direction = isRTL(element.text) ? 'rtl' : 'ltr';
  const anchor = element.textAlign === 'center' ? 'middle' : element.textAlign === 'right' || direction === 'rtl' ? 'end' : 'start';

  for (const [index, line] of lines.entries()) {
    const family = getFontFamilyString(element);

    const text = svgNode(context.root.ownerDocument, 'text', { x, y: index * lineHeight + baseline,
      'font-family': drawing.typography?.family(family) ?? family, 'font-size': `${element.fontSize}px`, fill: element.strokeColor,
      'text-anchor': anchor, style: 'white-space: pre;', direction, 'dominant-baseline': 'alphabetic' });

    text.textContent = line;
    group.append(text);
  }

  appendSvgElement(context, element, group);
}
