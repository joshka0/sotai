import { type TreeNode } from '@shared/contracts';
import { canReorder } from '../reorderPages';
import { isFreeNameKind } from '../slugUtils';
import { type MenuEntry } from './menuView';
import { type TemplateValue } from './schemas';
import { type T } from './viewTypes';

/** The create menu of the header and of a row: a page of each kind, a base, an upload, then the templates. */
export const createEntries = (t: T, templates: ReadonlyArray<TemplateValue>, withBase = true): ReadonlyArray<MenuEntry> => [
  { key: 'create:doc', label: t('sidebar.newPage'), icon: 'fileText' },
  { key: 'create:board', label: t('sidebar.newBoard'), icon: 'board' },
  { key: 'create:table', label: t('sidebar.newTable'), icon: 'table' },
  { key: 'create:form', label: t('sidebar.newForm'), icon: 'form' },
  ...(withBase ? [{ key: 'base', label: t('sidebar.newBase'), icon: 'database' } as const, { key: 'upload', label: t('sidebar.uploadFile'), icon: 'upload' } as const] : []),
  ...(templates.length === 0 ? [] : ['separator' as const, ...templates.map(template => ({ key: `template:${template.id}`, label: t('sidebar.fromTemplate', { title: template.title }), icon: 'template' } as const))]),
];

/** The `.agent` section's create menu: page, whiteboard and table only. */
export const agentEntries = (t: T): ReadonlyArray<MenuEntry> => [
  { key: 'create:doc', label: t('sidebar.newPage'), icon: 'fileText' },
  { key: 'create:board', label: t('sidebar.newBoard'), icon: 'board' },
  { key: 'create:table', label: t('sidebar.newTable'), icon: 'table' },
];

/** The user menu: Settings, then Tools, then Administration (instance admin) or the Import item alone, then the last group. */
export const userEntries = (t: T, user: { isAdmin: boolean; analytics: boolean; errorReporting: boolean }): ReadonlyArray<MenuEntry> => [
  { key: 'user:settings', label: t('auth.userMenu.settings'), icon: 'slidersHorizontal' },
  { key: 'user:sharedLinks', label: t('sharedLinks.title'), icon: 'link' },
  { key: 'user:layout', label: t('sidebar.layout.menu'), icon: 'slidersHorizontal' },
  'separator',
  { heading: t('auth.userMenu.sections.tools') },
  { key: 'user:tokens', label: t('tokens.title'), icon: 'keyRound' },
  { key: 'user:confluence', label: 'Confluence', icon: 'gitBranch' },
  { key: 'user:assistantSettings', label: t('assistant.menu.label'), icon: 'bot' },
  ...(!user.isAdmin && user.analytics ? [{ key: 'user:analytics', label: t('auth.userMenu.assistantAnalytics'), icon: 'chartColumn' } as const] : []),
  'separator',
  ...(user.isAdmin ? [
    { heading: t('auth.userMenu.sections.admin') },
    { key: 'user:users', label: t('auth.userMenu.users'), icon: 'users' } as const,
    { key: 'user:spaces', label: t('auth.userMenu.spaces'), icon: 'building' } as const,
    { key: 'user:analytics', label: t('auth.userMenu.assistantAnalytics'), icon: 'chartColumn' } as const,
    { key: 'user:activity', label: t('activity.title'), icon: 'chartColumn' } as const,
    { key: 'user:general', label: t('auth.userMenu.general'), icon: 'languages' } as const,
    { key: 'user:trash', label: t('trash.title'), icon: 'trash' } as const,
  ] : []),
  { key: 'user:import', label: t('import.title'), icon: 'hardDrive' },
  'separator',
  { key: 'user:tours', label: t('tours.menuLabel'), icon: 'compass' },
  { key: 'user:help', label: t('auth.userMenu.help'), icon: 'circleHelp' },
  ...(user.errorReporting ? [{ key: 'user:report', label: t('auth.userMenu.reportProblem'), icon: 'bug' } as const] : []),
  { key: 'user:signOut', label: t('auth.userMenu.signOut'), icon: 'logOut', destructive: true },
];

/** The space menu. A personal space is never published, so it has no publish item (ADR 0047). */
export const spaceEntries = (t: T, canManage: boolean, personal = false): ReadonlyArray<MenuEntry> => {
  const entries: ReadonlyArray<MenuEntry> = [
  { key: 'space:import', label: t('ingest.markdown.menu'), icon: 'fileUp' },
  ...(canManage ? [
    { key: 'space:members', label: t('members.menuLabel'), icon: 'users' } as const,
    { key: 'space:settings', label: t('sidebar.spaceMenu.siteSettings'), icon: 'palette' } as const,
    { key: 'space:assistantKey', label: t('sidebar.spaceMenu.assistantKey'), icon: 'keyRound' } as const,
    { key: 'space:publish', label: t('sidebar.spaceMenu.publish'), icon: 'globe' } as const,
    { key: 'space:imageStorage', label: t('sidebar.spaceMenu.imageStorage'), icon: 'image' } as const,
    { key: 'space:trash', label: t('trash.title'), icon: 'trash' } as const,
  ] : []),
  ];

  return personal ? entries.filter(entry => entry === 'separator' || !('key' in entry) || entry.key !== 'space:publish') : entries;
};

/** The row menu. A page that exists only on this device offers one action: throwing it away. */
export const rowEntries = (t: T, node: TreeNode, siblings: ReadonlyArray<TreeNode>, busy: { reordering: boolean; duplicating: boolean; replacing: boolean }, isLocal: boolean): ReadonlyArray<MenuEntry> => {
  if (isLocal) return [{ key: 'row:discard', label: t('offline.tree.discard'), icon: 'trash', destructive: true }];
  const file = node.kind === 'pdf' || node.kind === 'office' || node.kind === 'artifact';

  return [
    { key: 'row:up', label: t('sidebar.tree.moveUp'), icon: 'arrowUp', disabled: busy.reordering || !canReorder(siblings, node.id, 'up') },
    { key: 'row:down', label: t('sidebar.tree.moveDown'), icon: 'arrowDown', disabled: busy.reordering || !canReorder(siblings, node.id, 'down') },
    'separator',
    { key: 'row:copyLink', label: t('sidebar.tree.copyLink'), icon: 'copy' },
    // A file page, or a base, has no title of its own to edit: its name is its file.
    ...(node.kind !== 'pdf' && node.kind !== 'office' && node.kind !== 'base' && node.kind !== 'artifact' ? [{ key: 'row:rename', label: t('header.breadcrumbs.rename'), icon: 'pencil' } as const] : []),
    isFreeNameKind(node.kind)
      ? { key: 'row:slug', label: t('header.breadcrumbs.rename'), icon: 'pencil' }
      : { key: 'row:slug', label: t('sidebar.slug.menuLabel'), icon: 'link' },
    ...(file ? [{ key: 'row:replace', label: t('files.replace.action'), icon: 'refresh', disabled: busy.replacing } as const] : []),
    { key: 'row:move', label: t('sidebar.tree.move'), icon: 'move' },
    { key: 'row:duplicate', label: t('sidebar.tree.duplicate'), icon: 'files', disabled: busy.duplicating },
    { key: 'row:copyTo', label: t('sidebar.tree.copyTo'), icon: 'copyPlus' },
    { key: 'row:delete', label: t('ui.delete'), icon: 'trash', destructive: true },
  ];
};
