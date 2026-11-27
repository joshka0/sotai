import { type TreeNode } from '@shared/contracts';
import { TASKS_FOLDER } from '../../tasks/taskNames';
import { childDirOf, dirname } from '../treeUtils';
import { type PageKindChoice } from './createSchemas';
import { type TreeResponseModel } from './model';

/** The name a task board starts with. */
export const TASK_BOARD_TITLE = 'Task board';

/** The kinds the New page dialog offers, in order, with the fixed English words the React dialog used. */
export const KIND_CHOICES: ReadonlyArray<Readonly<{ kind: PageKindChoice; label: string }>> = [
  { kind: 'doc', label: 'Page' }, { kind: 'board', label: 'Whiteboard' }, { kind: 'table', label: 'Table' }, { kind: 'form', label: 'Form' }, { kind: 'taskboard', label: 'Task board' },
];

/** A place a page can go: a folder (or the top level) with the id the server wants for a parent. */
export type Place = Readonly<{ id: string; path: string }>;

const TOP: Place = { id: '', path: '' };

/** The top level and every folder of the server tree, in tree order, with every page that is not a folder. */
export const placesAndPages = (tree: TreeResponseModel | null): Readonly<{ places: ReadonlyArray<Place>; pages: ReadonlyArray<TreeNode> }> => {
  const places: Place[] = [TOP];
  const pages: TreeNode[] = [];

  const walk = (nodes: ReadonlyArray<TreeNode>) => {
    for (const node of nodes) {
      if (node.kind === 'folder') places.push({ id: node.id, path: childDirOf(node) });
      else pages.push(node);
      walk(node.children);
    }
  };

  if (tree) walk(tree.tree);

  return { places, pages };
};

/** Where the page goes: the task board always goes to the tasks folder, any other kind to the chosen folder (the top level when it is gone). */
export const placeFor = (kind: PageKindChoice, chosenPath: string, places: ReadonlyArray<Place>): Place =>
  kind === 'taskboard' ? { id: '', path: TASKS_FOLDER } : places.find(place => place.path === chosenPath) ?? TOP;

/** A page of that title (ignoring case) in that folder: the name is taken. */
export const clashFor = (pages: ReadonlyArray<TreeNode>, title: string, folderPath: string): TreeNode | undefined =>
  title ? pages.find(page => page.title.toLowerCase() === title.toLowerCase() && dirname(page.path) === folderPath) : undefined;

/** The name after a kind change: a task board starts with its title when the field is empty, and only that untouched title goes away with the kind. */
export const nameAfterKind = (name: string, next: PageKindChoice): string =>
  next === 'taskboard' ? name || TASK_BOARD_TITLE : name === TASK_BOARD_TITLE ? '' : name;
