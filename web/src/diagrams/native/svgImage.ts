import { getCornerRadius, getUncroppedWidthAndHeight } from '@excalidraw/element';
import type { ExcalidrawImageElement } from '@excalidraw/element/types';
import type { BoardExportScene } from '../boardExportPayload';
import { boardImageFile } from './exportImages';
import { appendSvgElement, elementTransform, svgNode, type SvgContext } from './svgContext';

export function renderSvgImage(context: SvgContext, element: ExcalidrawImageElement, files: BoardExportScene['files']): void {
  if (!element.fileId) throw new Error('Board image is unavailable for export');
  const file = boardImageFile(files[element.fileId]);
  const doc = context.root.ownerDocument;
  const id = context.nextId('image-clip');
  const radius = element.roundness ? getCornerRadius(Math.min(element.width, element.height), element) : 0;
  const clip = svgNode(doc, 'clipPath', { id, clipPathUnits: 'userSpaceOnUse' });
  clip.append(svgNode(doc, 'rect', { x: 0, y: 0, width: element.width, height: element.height, rx: radius, ry: radius }));
  context.defs.append(clip);
  const group = svgNode(doc, 'g', { transform: elementTransform(element, context.drawing) });
  const clipped = svgNode(doc, 'g', { 'clip-path': `url(#${id})` });
  const size = element.crop ? getUncroppedWidthAndHeight(element) : { width: element.width, height: element.height };
  const cropX = element.crop ? element.crop.x / (element.crop.naturalWidth / size.width) : 0;
  const cropY = element.crop ? element.crop.y / (element.crop.naturalHeight / size.height) : 0;

  const image = svgNode(doc, 'image', { href: file.dataURL, x: -cropX, y: -cropY, width: size.width, height: size.height,
    preserveAspectRatio: 'none', transform: `translate(${element.width / 2} ${element.height / 2}) scale(${element.scale[0]} ${element.scale[1]}) translate(${-element.width / 2} ${-element.height / 2})` });

  clipped.append(image);
  group.append(clipped);
  appendSvgElement(context, element, group);
}
