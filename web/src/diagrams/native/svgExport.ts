import { getBoundTextElement, pathsCache, ShapeCache } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import rough from 'roughjs/bin/rough';
import type { BoardExportScene } from '../boardExportPayload';
import { withExportDrawing } from './exportScene';
import { createSvgContext, svgNode } from './svgContext';
import { renderSvgEmbeddable } from './svgEmbeddable';
import { renderSvgImage } from './svgImage';
import { renderSvgShape } from './svgShapes';
import { renderSvgText } from './svgText';
import type { ExportTypography } from './exportTypography';

export function renderBoardSvg(scene: BoardExportScene, fontCss: string, payload: string, doc: Document, typography?: ExportTypography): SVGSVGElement {
  return withExportDrawing(scene, doc, drawing => {
    const context = createSvgContext(doc, drawing);
    const { root, defs } = context;
    const metadata = svgNode(doc, 'metadata');
    metadata.append(doc.createComment(' payload-type:application/vnd.excalidraw+json '),
      doc.createComment(' payload-version:2 '), doc.createComment(' payload-start '),
      doc.createTextNode(payload), doc.createComment(' payload-end '));
    root.append(doc.createComment(' svg-source:excalidraw '), metadata, defs);
    const style = svgNode(doc, 'style', { class: 'style-fonts' });
    style.textContent = fontCss;
    defs.append(style);
    root.append(svgNode(doc, 'rect', { x: 0, y: 0, width: drawing.width, height: drawing.height, fill: '#ffffff' }));
    const svg = rough.svg(root);

    const render = (element: ExcalidrawElement) => {
      if (element.type === 'text') renderSvgText(context, element);
      else if (element.type === 'image') renderSvgImage(context, element, scene.files);
      else if (element.type === 'iframe' || element.type === 'embeddable') renderSvgEmbeddable(context, svg, element);
      else if (!renderSvgShape(context, svg, element)) throw new Error('Unsupported board element');
    };

    try {
      for (const element of drawing.elements) {
        if (element.isDeleted || element.type === 'iframe' || element.type === 'embeddable') continue;

        if (element.type === 'text' && element.containerId && drawing.map.has(element.containerId)) continue;
        render(element);
        const text = getBoundTextElement(element, drawing.map);

        if (text) render(text);
      }

      for (const element of drawing.elements) {
        if (!element.isDeleted && (element.type === 'iframe' || element.type === 'embeddable')) render(element);
      }

      return root;
    } finally {
      for (const element of drawing.elements) {
        ShapeCache.delete(element);

        if (element.type === 'freedraw') pathsCache.delete(element);
      }
    }
  }, typography);
}
