import type { ExcalidrawElement } from '@excalidraw/element/types';
import { isBindableElement } from '@excalidraw/element';
import { boardLink } from './boardLink';

export interface BoardElementEntry {
  id: string;
  kind: string;
  label: string | null;
  locked: boolean;
  connectable: boolean;
  link?: string;
}

export function boardElementList(elements: readonly ExcalidrawElement[], base: string): BoardElementEntry[] {
  return elements.flatMap(element => {
    if (element.isDeleted || element.type === 'selection') return [];

    const label = element.type === 'text' ? element.text
      : element.type === 'frame' || element.type === 'magicframe' ? element.name : null;

    const link = boardLink(element.link, base);

    return [{ id: element.id, kind: element.type, label: typeof label === 'string' && label ? label : null,
      locked: element.locked === true, connectable: isBindableElement(element, false), ...(link ? { link } : {}) }];
  });
}
