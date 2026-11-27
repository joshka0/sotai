import { ShapeCache } from '@excalidraw/element';
import type { ExcalidrawEmbeddableElement, ExcalidrawIframeElement } from '@excalidraw/element/types';
import type { RoughSVG } from 'roughjs/bin/svg';
import { exportEmbeddableLabel } from './exportLabel';
import { appendSvgElement, elementTransform, type SvgContext } from './svgContext';
import { renderSvgText } from './svgText';

export function renderSvgEmbeddable(context: SvgContext, svg: RoughSVG, element: ExcalidrawEmbeddableElement | ExcalidrawIframeElement): void {
  const shape = ShapeCache.generateElementShape(element, { isExporting: true, canvasBackgroundColor: '#ffffff', embedsValidationStatus: new Map() });

  if (!shape || Array.isArray(shape)) throw new Error('Board embed could not be rendered');
  const node = svg.draw({ ...shape, options: { ...shape.options, fixedDecimalPlaceDigits: 2 } });
  node.setAttribute('stroke-linecap', 'round');
  node.setAttribute('transform', elementTransform(element, context.drawing));
  appendSvgElement(context, element, node);
  renderSvgText(context, exportEmbeddableLabel(element, context.drawing.typography));
}
