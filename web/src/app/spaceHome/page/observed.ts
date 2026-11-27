import { type TreeNode } from '@shared/contracts';
import { Schema } from 'effect';
import { ApiError, type TreeResponse } from '../../api';
import { failureOf } from '../../fk/failure';
import { rowsOf } from '../../folder/page/rules';
import { Space, TreeResult } from '../../sidebar/page/schemas';
import { type Snapshot } from '../../sidebar/page/store';
import { excludeTemplatesFolder, findNodeByPath, findSpaceRootPage, getTopLevelNodes, treeNodeLabel } from '../../sidebar/treeUtils';
import { isRootHome, lastUpdated, listPages, recentPages, spaceNodes } from './data';
import { type Info, type Overview, type Resolve, type Section, type Tree } from './model';

const NOT_SHAPED = { status: null, message: '' } as const;

const PageId = Schema.Struct({ id: Schema.NonEmptyString });

/** Data wins over a later failed refetch, as the page did: a page that opened stays open. A 404 asks the tree, a 403 is the no access screen. */
export const resolveOf = (snapshot: Snapshot<unknown>): Resolve => {
  if (snapshot.data !== undefined) return Schema.is(PageId)(snapshot.data) ? { _tag: 'Ready', id: snapshot.data.id } : { _tag: 'Failed', failure: NOT_SHAPED };
  const error = snapshot.error;

  if (error === null || error === undefined) return { _tag: 'Loading' };

  if (error instanceof ApiError && error.status === 404) return { _tag: 'Missing' };

  if (error instanceof ApiError && error.status === 403) return { _tag: 'Forbidden' };

  return { _tag: 'Failed', failure: failureOf(error) };
};

/** This space's entry of the space list, or null when the list failed, is not shaped, or does not name the space. */
export const infoOf = (snapshot: Snapshot<unknown>, space: string): Info | null => {
  const data = snapshot.data;

  if (typeof data !== 'object' || data === null || !('spaces' in data) || !Array.isArray(data.spaces)) return null;
  const entry = data.spaces.filter(Schema.is(Space)).find(item => item.slug === space);

  return entry ? { name: entry.name, importJobId: entry.importJobId || null, role: entry.myRole ?? null } : null;
};

const pageUrl = (space: string, node: TreeNode): string => node.kind === 'folder' ? `/s/${space}/d/${node.path}` : `/s/${space}/p/${node.id}`;

const sectionIcon = (node: TreeNode): Section['icon'] => {
  switch (node.kind) {
    case 'folder': return 'folder';
    case 'board': return 'board';
    case 'table': return 'table';
    case 'form': return 'form';
    case 'pdf': return 'pdf';
    case 'base': return 'database';
    default: return 'fileText';
  }
};

/** The tree as rows in reading order. Iterative: a deep tree cannot overflow the stack. */
export const sectionsOf = (space: string, top: TreeNode[]): Section[] => {
  const rows: Section[] = [];

  const stack: Array<{ node: TreeNode; siblings: TreeNode[]; depth: number; parent: string }> =
    [...top].reverse().map(node => ({ node, siblings: top, depth: 0, parent: '' }));

  for (let item = stack.pop(); item; item = stack.pop()) {
    const { node, siblings, depth, parent } = item;
    rows.push({
      id: node.id, label: treeNodeLabel(node, siblings), emoji: node.icon ?? '', icon: sectionIcon(node),
      depth, parent, expandable: node.children.length > 0, to: pageUrl(space, node),
    });

    for (let i = node.children.length - 1; i >= 0; i--) stack.push({ node: node.children[i], siblings: node.children, depth: depth + 1, parent: node.id });
  }

  return rows;
};

export const overviewOf = (space: string, data: TreeResponse): Overview => {
  const nodes = spaceNodes(data);
  const pages = listPages(nodes);
  const index = findNodeByPath(nodes, 'index.md');

  return {
    pages: pages.length,
    updated: lastUpdated(pages) ?? null,
    sections: sectionsOf(space, nodes.filter(node => !isRootHome(node))),
    recent: recentPages(pages).map(({ node, section }) => ({ id: node.id, title: node.title, section: section ?? '', updatedAt: node.updatedAt, to: `/s/${space}/p/${node.id}` })),
    index: index ? { id: index.id, updatedAt: index.updatedAt } : null,
    hasOtherPage: pages.some(({ node }) => !isRootHome(node)),
    baseIds: pages.filter(({ node }) => node.kind === 'base').map(({ node }) => node.id),
  };
};

/** Data wins over a later failed refetch. A 404 means the space is gone; any other failure is its own text. */
export const treeOf = (snapshot: Snapshot<unknown>, space: string): Tree => {
  const data = snapshot.data;

  if (data !== undefined) {
    if (!Schema.is(TreeResult)(data)) return { _tag: 'Failed', failure: NOT_SHAPED };

    return {
      _tag: 'Ready', rootPage: findSpaceRootPage(data)?.id ?? null,
      rows: rowsOf(space, excludeTemplatesFolder(getTopLevelNodes(data))), overview: overviewOf(space, data),
    };
  }

  const error = snapshot.error;

  if (error === null || error === undefined) return { _tag: 'Loading' };

  return error instanceof ApiError && error.status === 404 ? { _tag: 'Missing' } : { _tag: 'Failed', failure: failureOf(error) };
};
