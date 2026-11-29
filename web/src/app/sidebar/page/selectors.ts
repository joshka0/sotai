import { AGENT_FOLDER, type SpaceRole, type TreeNode } from '@shared/contracts';
import { canEditContent, canManageMembers, resolveSpaceRole } from '../../auth/roles';
import { mergeLocalPages } from '../../offline/treeMerge';
import { childDirOf, excludeAgentFolder, excludeTemplatesFolder, findAgentFolderNode, getTopLevelNodes } from '../treeUtils';
import { type Model, type Scope, type TreeResponseModel } from './model';
import { type GuestEntry } from '../../guestAccess';

export const role = (model: Model): SpaceRole | undefined =>
  resolveSpaceRole(model.context.memberships as Record<string, SpaceRole>, model.spaces ?? undefined, model.context.space);

export const canEdit = (model: Model): boolean => canEditContent(role(model));

export const canManage = (model: Model): boolean => canManageMembers(role(model));

/** The open space is someone's personal space (ADR 0047): it is never published. */
export const isPersonal = (model: Model): boolean => model.spaces?.find(space => space.slug === model.context.space)?.kind === 'personal';

/** The person reads this space only through folder or page grants (ADR 0038). */
export const isGuest = (model: Model): boolean =>
  (model.context.memberships[model.context.space] ?? model.spaces?.find(space => space.slug === model.context.space)?.myRole) === 'guest';

const NO_ENTRIES: ReadonlyMap<string, GuestEntry> = new Map();

let lastEntries: Model['guestEntries'] = null;

let lastMap: ReadonlyMap<string, GuestEntry> = NO_ENTRIES;

/** A guest's top-level entries by id, one stable map per answer so unchanged rows are not drawn again; empty for a member. */
export const guestEntryMap = (model: Model): ReadonlyMap<string, GuestEntry> => {
  if (!isGuest(model) || model.guestEntries === null) return NO_ENTRIES;

  if (model.guestEntries !== lastEntries) { lastEntries = model.guestEntries; lastMap = new Map(model.guestEntries.map(entry => [entry.id, entry])); }

  return lastMap;
};

/** The server tree with this device's pages laid in. A pure function of its two inputs: the model keeps the result. */
export const merged = (tree: TreeResponseModel | null, model: Pick<Model, 'localPages' | 'context'>): TreeResponseModel | null =>
  tree ? mergeLocalPages(tree, model.localPages, model.context.space) : null;

/** The top level of the page tree: no `_templates` folder and no `.agent` folder, which has its own section. */
export const topNodes = (shown: TreeResponseModel): TreeNode[] => excludeAgentFolder(excludeTemplatesFolder(getTopLevelNodes(shown)));

export const agentNodes = (shown: TreeResponseModel): TreeNode[] => findAgentFolderNode(shown.tree)?.children ?? [];

export type Located = Readonly<{ node: TreeNode; siblings: TreeNode[]; parentPath: string; scope: Scope }>;

const search = (nodes: TreeNode[], parentPath: string, id: string, scope: Scope): Located | null => {
  for (const node of nodes) {
    if (node.id === id) return { node, siblings: nodes, parentPath, scope };
    const inner = search(node.children, childDirOf(node), id, scope);

    if (inner) return inner;
  }

  return null;
};

/** A row with the list it sits in and the directory of that list. */
export const locate = (model: Model, id: string): Located | null => {
  const shown = model.shown;

  if (!shown) return null;

  return search(topNodes(shown), '', id, 'tree') ?? search(agentNodes(shown), AGENT_FOLDER, id, 'agent');
};

/** The tree as a flat index by id, for starred pages. */
export const indexTree = (nodes: ReadonlyArray<TreeNode>, into = new Map<string, TreeNode>()): Map<string, TreeNode> => {
  for (const node of nodes) { into.set(node.id, node); indexTree(node.children, into); }

  return into;
};
