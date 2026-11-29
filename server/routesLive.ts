/**
 * A board write from a REST route: a live room receives the scene through
 * `editBoardScene` (its blank-overwrite guard active), otherwise the direct
 * `writeBoardSvg` path runs. `force` applies only to the direct path.
 */
import type { PageMeta } from '../shared/contracts.js';
import * as collab from './collab.js';
import { decodeScenePayload, extractScenePayload } from './confluenceWhiteboard.js';
import { badRequest } from './errors.js';
import * as storage from './storage.js';

export async function writeBoardSvgLiveAware(id: string, svg: string, force: boolean): Promise<PageMeta> {
  if (!collab.isLiveBoard(id)) return storage.writeBoardSvg(id, svg, force);
  const payload = extractScenePayload(svg);

  if (!payload) throw badRequest('no embedded excalidraw scene payload found');
  let scene;

  try {
    scene = decodeScenePayload(payload);
  } catch (err) {
    throw badRequest(`failed to decode scene payload: ${err instanceof Error ? err.message : String(err)}`);
  }

  return collab.editBoardScene(id, scene);
}
