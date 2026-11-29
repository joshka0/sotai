import type { TreeNode } from '@shared/contracts';
import type { TreeResponse } from '../../api';
import { excludeAgentFolder, excludeTemplatesFolder, getTopLevelNodes } from '../../sidebar/treeUtils';

/** Number of pages that "Recently updated" lists. */
export const RECENT_PAGES = 8;

/** An edit to the home page counts when it comes at least this long after the page was created. */
const EDIT_AFTER_CREATE_MS = 2000;

/** The space's own nodes: the tree without the templates folder and the `.agent` folder. */
export function spaceNodes(data: TreeResponse): TreeNode[] {
  return excludeAgentFolder(excludeTemplatesFolder(getTopLevelNodes(data)));
}

/** The space's front page is a root `index.md` or `README.md`; it is shown above the panel, not inside it. */
export function isRootHome(node: TreeNode): boolean {
  return node.kind !== 'folder' && (node.path === 'index.md' || node.path === 'README.md');
}

export interface SpacePage {
  node: TreeNode;
  /** Title of the nearest ancestor, or undefined for a page at the top level. */
  section: string | undefined;
}

/** Every page (folders are not pages) in reading order, with its section. Iterative: a deep tree cannot overflow the stack. */
export function listPages(nodes: TreeNode[]): SpacePage[] {
  const pages: SpacePage[] = [];
  const stack: { node: TreeNode; section: string | undefined }[] = [...nodes].reverse().map((node) => ({ node, section: undefined }));

  for (let item = stack.pop(); item; item = stack.pop()) {
    if (item.node.kind !== 'folder') pages.push({ node: item.node, section: item.section });

    for (let i = item.node.children.length - 1; i >= 0; i--) stack.push({ node: item.node.children[i], section: item.node.title });
  }

  return pages;
}

const time = (iso: string): number => {
  const ms = Date.parse(iso);

  return Number.isNaN(ms) ? -Infinity : ms;
};

/** The newest `updatedAt` of the pages, or undefined when none has a valid date. */
export function lastUpdated(pages: SpacePage[]): string | undefined {
  let newest: string | undefined;

  for (const { node } of pages) if (Number.isFinite(time(node.updatedAt)) && (newest === undefined || time(node.updatedAt) > time(newest))) newest = node.updatedAt;

  return newest;
}

/** The pages changed most recently, newest first. The home page is left out. */
export function recentPages(pages: SpacePage[], limit = RECENT_PAGES): SpacePage[] {
  return pages
    .filter(({ node }) => !isRootHome(node) && Number.isFinite(time(node.updatedAt)))
    .sort((a, b) => time(b.node.updatedAt) - time(a.node.updatedAt) || a.node.title.localeCompare(b.node.title))
    .slice(0, limit);
}

/** The home page was edited after it was created: its last change comes later than its first version. */
export function homeEdited(updatedAt: string, firstVersionAt: string): boolean {
  return time(updatedAt) - time(firstVersionAt) > EDIT_AFTER_CREATE_MS;
}
