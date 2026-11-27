import { type AppearanceFile, type TreeNode } from '@shared/contracts';
import { type TreeResponse } from '../../api';
import { canManageMembers } from '../../auth/roles';
import { findSpaceRootPage, getTopLevelNodes } from '../../sidebar/treeUtils';
import {
  changedParts, changesFor, isDraftDirty, parseSiteJson, siteFieldErrors, TAB_FILES, type FilesState, type SettingsTab,
} from '../appearanceLogic';
import { type Model, type Role } from './model';

export type Screen = 'Loading' | 'NoAccess' | 'Page';

/** The session's membership first, then the role the space list gives: a stale session never makes a member read-only. */
export const roleOf = (model: Model): Role | null =>
  model.role ?? (model.spaces._tag === 'Ready' ? model.spaces.info?.role ?? null : null);

/** Admins see the page. Anyone else waits for the space list, then sees the no access text. */
export const screenOf = (model: Model): Screen =>
  canManageMembers(roleOf(model) ?? undefined) ? 'Page' : model.spaces._tag === 'Loading' ? 'Loading' : 'NoAccess';

export const spaceName = (model: Model): string => model.spaces._tag === 'Ready' ? model.spaces.info?.name ?? model.space : model.space;

/** The editor's text of a file: the draft, else the stored text. */
export const valueOf = (model: Model, file: AppearanceFile): string => {
  const stored = model.appearance._tag === 'Ready' ? model.appearance.data.files.find(item => item.file === file) : undefined;

  return model.drafts[file]?.draft ?? model.drafts[file]?.base.content ?? stored?.content ?? '';
};

export const filesOf = (model: Model): FilesState => model.drafts;

export const tabDirty = (model: Model, tab: SettingsTab): boolean => TAB_FILES[tab].some(file => isDraftDirty(model.drafts[file]));

export const anyDirty = (model: Model): boolean => Object.values(model.drafts).some(entry => isDraftDirty(entry));

/** What a tab's Save would write: the changed keys of a JSON file, else the file's name. */
export const changesOf = (model: Model, tab: SettingsTab): string[] =>
  TAB_FILES[tab].filter(file => isDraftDirty(model.drafts[file])).flatMap(file => {
    const entry = model.drafts[file];

    return entry && entry.draft !== null ? changedParts(file, entry.base.content, entry.draft) : [];
  });

export const pendingChanges = (model: Model, tab: SettingsTab) => changesFor(model.drafts, TAB_FILES[tab]);

/** Save is refused while the Site tab holds a `site.json` that is not valid. */
export const tabInvalid = (model: Model, tab: SettingsTab): boolean => {
  if (tab !== 'site') return false;
  const parsed = parseSiteJson(valueOf(model, 'site.json'));

  return !parsed.ok || Object.keys(siteFieldErrors(parsed.value)).length > 0;
};

/** A save may start when the tab has changes, is valid, and no save runs. */
export const canSave = (model: Model, tab: SettingsTab): boolean => model.saving === null && tabDirty(model, tab) && !tabInvalid(model, tab);

/** The page "Test PDF" prints: the space home page, else the first document in the tree. */
export const pickHomePage = (tree: TreeResponse): TreeNode | undefined => {
  const home = findSpaceRootPage(tree);

  if (home) return home;

  const firstDoc = (nodes: TreeNode[]): TreeNode | undefined => {
    for (const node of nodes) {
      if (node.kind === 'doc') return node;
      const inner = firstDoc(node.children);

      if (inner) return inner;
    }

    return undefined;
  };

  return firstDoc(getTopLevelNodes(tree));
};
