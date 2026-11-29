import { getElementAbsoluteCoords } from '@excalidraw/element';
import { FRAME_STYLE } from '@excalidraw/common';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import { boardElementFrame } from '../boardFrame';
import { boardLink } from '../boardLink';
import type { ExportDrawing } from './exportScene';

const NS = 'http://www.w3.org/2000/svg';

export function svgNode(doc: Document, name: string, attributes: Record<string, string | number> = {}): SVGElement {
  const node = doc.createElementNS(NS, name);

  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));

  return node;
}

export interface SvgContext {
  root: SVGSVGElement;
  defs: SVGElement;
  drawing: ExportDrawing;
  frameClips: Map<string, string>;
  nextId: (prefix: string) => string;
}

export function createSvgContext(doc: Document, drawing: ExportDrawing): SvgContext {
  const root = doc.createElementNS(NS, 'svg');
  root.setAttribute('version', '1.1');
  root.setAttribute('xmlns', NS);
  root.setAttribute('viewBox', `0 0 ${drawing.width} ${drawing.height}`);
  root.setAttribute('width', String(drawing.width));
  root.setAttribute('height', String(drawing.height));
  const defs = svgNode(doc, 'defs');
  const frameClips = new Map<string, string>();
  let counter = 0;
  const nextId = (prefix: string) => `${prefix}-${counter++}`;

  for (const frame of drawing.elements) {
    if (frame.type !== 'frame' && frame.type !== 'magicframe') continue;
    const id = nextId('frame');
    frameClips.set(frame.id, id);
    const x = frame.x + drawing.offsetX, y = frame.y + drawing.offsetY;
    const clip = svgNode(doc, 'clipPath', { id, clipPathUnits: 'userSpaceOnUse' });

    const rect = svgNode(doc, 'rect', { x, y, width: frame.width, height: frame.height, rx: FRAME_STYLE.radius,
      transform: `rotate(${frame.angle * 180 / Math.PI} ${x + frame.width / 2} ${y + frame.height / 2})` });

    clip.append(rect);
    defs.append(clip);
  }

  return { root, defs, drawing, frameClips, nextId };
}

export function elementTransform(element: ExcalidrawElement, drawing: ExportDrawing, x = element.x, y = element.y): string {
  const [x1, y1, x2, y2] = getElementAbsoluteCoords(element, drawing.map);
  const cx = (x1 + x2) / 2 - x, cy = (y1 + y2) / 2 - y;

  return `translate(${x + drawing.offsetX} ${y + drawing.offsetY}) rotate(${element.angle * 180 / Math.PI} ${cx} ${cy})`;
}

export function appendSvgElement(context: SvgContext, element: ExcalidrawElement, node: SVGElement): void {
  const doc = context.root.ownerDocument;
  const frame = boardElementFrame(element, context.drawing.map);
  const opacity = element.opacity * (frame?.opacity ?? 100) / 10000;

  if (opacity !== 1) node.setAttribute('opacity', String(opacity));
  let output: SVGElement = node;
  const clip = frame && context.frameClips.get(frame.id);

  if (clip) {
    const group = svgNode(doc, 'g', { 'clip-path': `url(#${clip})` });
    group.append(output);
    output = group;
  }

  const href = boardLink(element.link, doc.baseURI);

  if (href) {
    const link = svgNode(doc, 'a', { href, target: '_blank', rel: 'noopener noreferrer' });
    link.append(output);
    output = link;
  }

  context.root.append(output);
}
