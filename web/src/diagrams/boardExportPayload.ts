import type { ExcalidrawElement } from '@excalidraw/element/types';

export interface BoardExportScene {
  type: 'excalidraw';
  version: 2;
  source: 'sotai';
  elements: ExcalidrawElement[];
  appState: { viewBackgroundColor: string };
  files: Record<string, unknown>;
}

export function snapshotBoardExport(
  elements: readonly ExcalidrawElement[],
  files: Readonly<Record<string, unknown>>,
): BoardExportScene {
  const visible = elements.filter(element => !element.isDeleted && element.type !== 'selection');
  const usedFiles = new Set<string>();

  for (const element of visible) {
    if (element.type !== 'image') continue;

    if (!element.fileId || !Object.hasOwn(files, element.fileId)) throw new Error('Board image is unavailable for export');
    const file = files[element.fileId];

    if (!file || typeof file !== 'object' || !('dataURL' in file) || typeof file.dataURL !== 'string') {
      throw new Error('Board image is unavailable for export');
    }

    usedFiles.add(element.fileId);
  }

  return structuredClone({
    type: 'excalidraw', version: 2, source: 'sotai', elements: visible,
    appState: { viewBackgroundColor: '#ffffff' },
    files: Object.fromEntries([...usedFiles].map(id => [id, files[id]])),
  });
}

export function encodeBoardSvgPayload(
  scene: BoardExportScene,
  deflate: (input: Uint8Array) => Promise<Uint8Array>,
): Promise<string> {
  let input: Uint8Array;

  try { input = new TextEncoder().encode(JSON.stringify(scene)); }
  catch (error) { return Promise.reject(error); }

  return Promise.resolve().then(() => deflate(input)).then(compressed => {
    if (compressed.length === 0) throw new Error('Board scene compression failed');
    const chunks: string[] = [];

    for (let index = 0; index < compressed.length; index += 8192) {
      chunks.push(String.fromCharCode(...compressed.subarray(index, index + 8192)));
    }

    // Excalidraw stores compressed UTF-8 as a byte string inside a base64 JSON wrapper.
    return btoa(JSON.stringify({ version: '1', encoding: 'bstring', compressed: true, encoded: chunks.join('') }));
  });
}
