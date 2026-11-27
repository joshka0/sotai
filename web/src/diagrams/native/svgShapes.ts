import { getBoundTextElement, getFreeDrawSvgPath, isPathALoop, LinearElementEditor, ShapeCache } from '@excalidraw/element';
import { FRAME_STYLE } from '@excalidraw/common';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import type { Drawable } from 'roughjs/bin/core';
import type { RoughSVG } from 'roughjs/bin/svg';
import { appendSvgElement, elementTransform, svgNode, type SvgContext } from './svgContext';

const config = { isExporting: true, canvasBackgroundColor: '#ffffff', embedsValidationStatus: new Map() };

function draw(svg: RoughSVG, shape: Drawable): SVGGElement {
  return svg.draw({ ...shape, options: { ...shape.options, fixedDecimalPlaceDigits: 2 } });
}

export function renderSvgShape(context: SvgContext, svg: RoughSVG, element: ExcalidrawElement): boolean {
  const doc = context.root.ownerDocument;
  const transform = elementTransform(element, context.drawing);

  if (element.type === 'rectangle' || element.type === 'diamond' || element.type === 'ellipse') {
    const shape = ShapeCache.generateElementShape(element, null);

    if (!shape || Array.isArray(shape)) throw new Error('Board shape could not be rendered');
    const node = draw(svg, shape);
    node.setAttribute('stroke-linecap', 'round');
    node.setAttribute('transform', transform);
    appendSvgElement(context, element, node);

    return true;
  }

  if (element.type === 'line' || element.type === 'arrow') {
    const shapes = ShapeCache.generateElementShape(element, config);

    if (!Array.isArray(shapes)) throw new Error('Board line could not be rendered');
    const group = svgNode(doc, 'g', { 'stroke-linecap': 'round' });
    const label = getBoundTextElement(element, context.drawing.map);

    if (label) {
      const id = context.nextId('mask');

      const mask = svgNode(doc, 'mask', { id, maskUnits: 'userSpaceOnUse', x: 0, y: 0,
        width: context.drawing.width, height: context.drawing.height });

      mask.append(svgNode(doc, 'rect', { x: 0, y: 0, width: context.drawing.width, height: context.drawing.height, fill: '#fff' }));
      const position = LinearElementEditor.getBoundTextElementPosition(element, label, context.drawing.map);
      mask.append(svgNode(doc, 'rect', { x: position.x + context.drawing.offsetX, y: position.y + context.drawing.offsetY,
        width: label.width, height: label.height, fill: '#000' }));
      context.defs.append(mask);
      group.setAttribute('mask', `url(#${id})`);
    }

    for (const shape of shapes) {
      const node = draw(svg, shape);
      node.setAttribute('transform', transform);

      if (element.type === 'line' && isPathALoop(element.points) && element.backgroundColor !== 'transparent') {
        node.setAttribute('fill-rule', 'evenodd');
      }

      group.append(node);
    }

    appendSvgElement(context, element, group);

    return true;
  }

  if (element.type === 'freedraw') {
    const shape = ShapeCache.generateElementShape(element, config);

    if (Array.isArray(shape)) throw new Error('Board stroke could not be rendered');
    const node = shape ? draw(svg, shape) : svgNode(doc, 'g');
    node.setAttribute('transform', transform);
    node.setAttribute('stroke', 'none');
    node.append(svgNode(doc, 'path', { fill: element.strokeColor, d: getFreeDrawSvgPath(element) }));
    appendSvgElement(context, element, node);

    return true;
  }

  if (element.type === 'frame' || element.type === 'magicframe') {
    const node = svgNode(doc, 'rect', { width: element.width, height: element.height,
      rx: FRAME_STYLE.radius, ry: FRAME_STYLE.radius, fill: 'none', stroke: FRAME_STYLE.strokeColor,
      'stroke-width': FRAME_STYLE.strokeWidth, transform });

    appendSvgElement(context, element, node);

    return true;
  }

  return false;
}
