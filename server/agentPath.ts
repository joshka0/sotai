/**
 * Recognize the space-root .agent folder for assistant context and demo guards.
 * Kernel grants and restrictions decide content access on its ordinary nodes.
 */

import { AGENT_FOLDER } from '../shared/contracts.js';

export { AGENT_FOLDER };

/** True for the page that owns the `.agent` folder: `.agent.md` (or another page kind) at the space root, the parent of everything under `.agent`. */
export function ownsAgentFolder(relPath: string): boolean {
  return relPath.startsWith(`${AGENT_FOLDER}.`) && !relPath.includes('/');
}

/** True for the `.agent` page/folder itself and everything nested under it. */
export function isAgentPath(relPath: string): boolean {
  return relPath === AGENT_FOLDER || relPath.startsWith(`${AGENT_FOLDER}/`);
}
