/** Content helpers for collabBoards.test.ts, split out to keep the test file small. */
import { readCommittedBody } from './content/pagePath.js';
import { decodeScenePayload, extractScenePayload } from './confluenceWhiteboard.js';
import type { ExcalidrawScene } from './confluenceWhiteboard.js';

export async function readFileScene(id: string): Promise<ExcalidrawScene> {
  const svg = await readCommittedBody(id);
  const payload = extractScenePayload(svg);

  if (!payload) throw new Error('no embedded scene payload');

  return decodeScenePayload(payload);
}

export function liveElementCount(scene: ExcalidrawScene): number {
  return scene.elements.filter((e) => !e.isDeleted).length;
}
