import { officeFormat, type TreeNode } from '@shared/contracts';
import { Schema } from 'effect';
import { ApiError } from '../../api';
import { Node } from '../../header/native/accessModel';
import { childDirOf, findNodeByPath, treeNodeDisplayTitle } from '../../sidebar/treeUtils';
import { TreeResult } from '../../sidebar/page/schemas';
import { type Authz, type Listing, type Model, type Place, type Row } from './model';

/** What a query of the shared cache says: its status, its data and its error. The error is read first, because a failed refetch keeps the old data. */
export type Observed = Readonly<{ status: 'loading' | 'error' | 'ready'; data: unknown; error: unknown }>;

export const humanize = (segment: string): string => segment.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

/** The title before the tree says what the folder is called. */
export const fallbackTitle = (space: string, path: string): string => humanize(path.split('/').filter(Boolean).pop() ?? space);

const kindIcon = (node: TreeNode): Row['icon'] => {
  switch (node.kind) {
    case 'folder': return 'folder';
    case 'board': return 'board';
    case 'table': return 'table';
    case 'form': return 'form';
    case 'pdf': return 'pdf';
    case 'base': return 'database';
    case 'office': return officeFormat(node.path) === 'xlsx' ? 'sheet' : officeFormat(node.path) === 'pptx' ? 'presentation' : 'fileText';
    default: return 'fileText';
  }
};

/** A folder opens its listing by path. Any other page opens by id: a table has a real page id, unlike a synthetic folder node. */
export const rowsOf = (space: string, entries: TreeNode[]): Row[] => entries.map(child => {
  const label = treeNodeDisplayTitle(child, entries);

  return {
    id: child.id, label, icon: kindIcon(child),
    to: child.kind === 'folder' ? `/s/${space}/d/${child.path}` : `/s/${space}/p/${child.id}`,
    hint: label === child.title ? child.title : `${child.title} · ${child.path}`,
  };
});

/**
 * Where the folder may move: the space root, then every node of the tree except the folder and everything under it.
 * The space root is its own entry, so the first choice is the value that is sent.
 */
export const destinationsOf = (space: string, tree: TreeNode[], folder: { id: string; path: string }): Place[] => {
  const places: Place[] = [{ id: space, path: '' }];

  const walk = (nodes: TreeNode[]) => {
    for (const node of nodes) {
      const dir = childDirOf(node);
      const inside = folder.path !== '' && (dir === folder.path || dir.startsWith(`${folder.path}/`));

      if (node.id !== folder.id && node.id !== space && !inside) places.push({ id: node.id, path: dir });
      walk(node.children);
    }
  };

  walk(tree);

  return places.filter(place => place.id !== folder.id);
};

export const listingOf = (observed: Observed, space: string, path: string): Listing => {
  const error = observed.error;

  if (error instanceof ApiError && error.status === 404) return { _tag: 'NoSpace' };

  if (error instanceof ApiError && error.status === 403) return { _tag: 'NoAccess' };

  if (error !== null && error !== undefined) return { _tag: 'Failed' };

  if (observed.status === 'loading') return { _tag: 'Loading' };

  if (!Schema.is(TreeResult)(observed.data)) return { _tag: 'Failed' };
  const node = findNodeByPath(observed.data.tree, path);

  if (!node || node.kind !== 'folder') return { _tag: 'NoFolder', found: node ? { path: node.path, title: node.title } : null };
  const folder = { id: node.id, path: node.path, title: node.title };

  return { _tag: 'Ready', folder, rows: rowsOf(space, node.path === '' ? node.children.filter(child => child.path !== '_templates') : node.children), destinations: destinationsOf(space, observed.data.tree, folder) };
};

export const authzOf = (observed: Observed): Authz => {
  if (observed.error !== null && observed.error !== undefined) return { _tag: 'Failed' };

  if (observed.status === 'loading') return { _tag: 'Loading' };

  if (!Schema.is(Node)(observed.data)) return { _tag: 'Failed' };
  const { type, can } = observed.data;

  return { _tag: 'Ready', folder: type === 'folder', create: can['create'] === true, move: can['move'] === true, remove: can['delete'] === true };
};

/** The folder's name in the header and the tab title: the node found at the path, or what the path says while the tree has not come. */
export const folderName = (model: Model): string => {
  const listing = model.listing;

  if (listing._tag === 'Ready') return listing.folder.title;

  if (listing._tag === 'NoFolder' && listing.found) return listing.found.title;

  return fallbackTitle(model.space, model.path);
};

/** What the shell header shows: only a node the tree holds. */
export const headerInfoOf = (model: Model): Readonly<{ pagePath: string; title: string }> | null => {
  const listing = model.listing;

  if (listing._tag === 'Ready') return { pagePath: listing.folder.path, title: listing.folder.title };

  if (listing._tag === 'NoFolder' && listing.found) return { pagePath: listing.found.path, title: listing.found.title };

  return null;
};
