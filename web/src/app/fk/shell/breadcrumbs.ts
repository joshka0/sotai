import type { TreeNode } from '@shared/contracts';
import { childDirOf } from '../../sidebar/treeUtils';

export function humanize(segment: string): string {
  return segment.replace(/[-_]+/g, ' ').replace(/\b\w/g, character => character.toUpperCase());
}

export function breadcrumbAncestorTitle(nodes: TreeNode[], dirPath: string): string | undefined {
  for (const node of nodes) {
    if ((node.kind === 'folder' || node.children.length > 0) && childDirOf(node) === dirPath) return node.title;
    const nested = breadcrumbAncestorTitle(node.children, dirPath);

    if (nested) return nested;
  }

  return undefined;
}

export function breadcrumbAncestors(pagePath: string | null, tree: TreeNode[], guest = false): { path: string; title: string }[] {
  const segments = pagePath?.includes('/') ? pagePath.split('/').slice(0, -1) : [];

  return segments.flatMap((segment, index) => {
    const path = segments.slice(0, index + 1).join('/');
    const title = breadcrumbAncestorTitle(tree, path);

    return guest && title === undefined ? [] : [{ path, title: title ?? humanize(segment) }];
  });
}
