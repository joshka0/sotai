import { officeFormat, type TreeNode } from '@shared/contracts';
import { Match, Option } from 'effect';
import { createKeyedLazy, type Html } from 'foldkit/html';
import { treeNodeDisplayTitle } from '../treeUtils';
import { guestRoleKey, type GuestEntry } from '../../guestAccess';
import { rowEntries, createEntries } from './entries';
import { icon, type IconName } from './icons';
import { menuPanel } from './menuView';
import { msgMark, typingMark } from './agentMarks';
import { Message } from './message';
import { RowAddPopup, RowMorePopup, type Drop, type Model, type Scope } from './model';
import { type TemplateValue } from './schemas';
import { translate as translateFor, type H, type T } from './viewTypes';
import '../tree.css';

const kindIcon = (node: TreeNode): IconName => {
  switch (node.kind) {
    case 'folder': return 'folder';
    case 'board': return 'board';
    case 'table': return 'table';
    case 'pdf': return 'pdf';
    case 'form': return 'form';
    case 'base': return 'database';
    case 'office': return Match.value(officeFormat(node.path)).pipe(
      Match.withReturnType<IconName>(),
      Match.when('xlsx', () => 'sheet'),
      Match.when('pptx', () => 'presentation'),
      Match.orElse(() => 'fileText'),
    );
    default: return 'fileText';
  }
};

const rowIcon = (h: H, node: TreeNode): Html => node.kind !== 'folder' && node.icon
  ? h.span([h.Class('w-[14px] text-center text-[13px] leading-none')], [node.icon])
  : icon(h, kindIcon(node), 'size-[14px] shrink-0 opacity-60');

/** What one row needs to draw itself. Everything is a value or a stable reference, so a row that did not change is not drawn again. */
export type RowState = Readonly<{
  depth: number;
  siblings: TreeNode[];
  active: boolean;
  open: boolean;
  canEdit: boolean;
  isLocal: boolean;
  renaming: string | null;
  dragged: boolean;
  drop: Drop['zone'] | null;
  legal: string | null;
  menu: 'add' | 'more' | null;
  busy: Readonly<{ reordering: boolean; duplicating: boolean; replacing: boolean }>;
  templates: ReadonlyArray<TemplateValue>;
  /** A guest's top-level entry: its role label, and New page when the server allows create there (ADR 0038). */
  guest: GuestEntry | null;
  /** The list the row is in: the tree or `.agent`. */
  scope: Scope;
}>;

const actionButton = (h: H, id: string, scope: Scope, kind: 'add' | 'more', label: string, open: boolean, glyph: IconName): Html => h.button([
  h.Id(`sidebar-row-${kind}-${id}`), msgMark(h, Message.OpenedPopup({ popup: (kind === 'add' ? RowAddPopup : RowMorePopup).make({ id, scope }) })), h.Type('button'), h.DataAttribute('row-action', kind), h.AriaLabel(label), h.AriaHasPopup('menu'), h.AriaExpanded(open),
  h.DataAttribute('slot', 'button'), h.Class('button button--ghost button--icon-only button--md size-6 max-md:size-10 shrink-0'),
], [icon(h, glyph, 'size-[13px]')]);

export const rowHeader = (h: H, t: T, node: TreeNode, siblings: TreeNode[], depth: number, active: boolean, open: boolean, canEdit: boolean, isLocal: boolean,
  renaming: string | null, dragged: boolean, drop: Drop['zone'] | null, legal: string | null, menu: 'add' | 'more' | null,
  reordering: boolean, duplicating: boolean, replacing: boolean, templates: ReadonlyArray<TemplateValue>, guest: GuestEntry | null, scope: Scope): Html => {
  const state = { siblings, depth, active, open, canEdit, isLocal, renaming, dragged, drop, legal, menu, busy: { reordering, duplicating, replacing }, templates, guest, scope };

  return rowElement(h, t, node, state);
};

const rowElement = (h: H, t: T, node: TreeNode, state: RowState): Html => {
  const isFolder = node.kind === 'folder';
  const title = treeNodeDisplayTitle(node, state.siblings);
  const editable = state.canEdit && !isFolder;
  const renaming = state.renaming !== null;
  const draggable = editable && !renaming && !state.isLocal;
  const legal = state.legal;

  return h.div([
    h.Key(node.id),
    h.DataAttribute('tree-page-id', node.id),
    ...(isFolder ? [h.DataAttribute('folder-path', node.path)] : []),
    h.DataAttribute('active', String(state.active)),
    h.DataAttribute('title', node.title),
    h.DataAttribute('folder', String(isFolder)),
    h.DataAttribute('contain', String(node.kind !== 'pdf' && node.kind !== 'office' && node.kind !== 'artifact')),
    h.DataAttribute('context', isFolder || renaming ? 'browser' : 'row'),
    h.DataAttribute('draggable', String(draggable)),
    ...(legal === null ? [] : [h.DataAttribute('legal', legal)]),
    ...(state.drop === 'into' ? [h.DataAttribute('drop', 'into')] : []),
    h.Attribute('draggable', String(draggable)),
    h.Style({ paddingLeft: `${state.depth * 14 + 8}px`, '--depth': String(state.depth) }),
    h.Class(`sotai-tree-row group relative flex cursor-pointer items-center gap-1.5 rounded-md py-2 pr-1 text-[15px] md:py-[6px] ${state.dragged ? 'opacity-40' : ''}`),
  ], [
    ...(state.drop === 'before' || state.drop === 'after'
      ? [h.span([h.Key('line'), h.AriaHidden(true), h.Class(`sotai-tree-row__line ${state.drop === 'before' ? 'top-0' : 'bottom-0'}`)], [])] : []),
    rowIcon(h, node),
    renaming
      ? h.input([
        h.Id('sidebar-rename-input'), typingMark(h, 'EditedRename'), msgMark(h, Message.CommittedRename()), h.Type('text'), h.Value(state.renaming ?? ''), h.AriaLabel(t('header.breadcrumbs.rename')),
        h.OnInput(draft => Message.EditedRename({ draft })), h.OnBlur(Message.CommittedRename()),
        h.OnKeyDownPreventDefault(key => Match.value(key).pipe(
          Match.when('Enter', () => Option.some(Message.CommittedRename())),
          Match.when('Escape', () => Option.some(Message.CancelledRename())),
          Match.orElse(() => Option.none()),
        )),
        h.DataAttribute('no-open', ''),
        h.Class('min-w-0 flex-1 rounded border border-border bg-surface px-1 py-0 text-sm text-foreground outline-none'),
      ])
      : h.button([h.Type('button'), msgMark(h, isFolder ? Message.FolderClicked({ id: node.id, path: node.path }) : Message.RowClicked({ id: node.id })), h.Title(title === node.title ? node.title : `${node.title} · ${node.path}`),
        h.Class('min-w-0 flex-1 truncate text-left focus-visible:outline-2 focus-visible:outline-accent')], [title]),
    ...(!renaming && state.isLocal ? [h.span([h.Class('inline-flex shrink-0 text-muted'), h.Title(t('offline.tree.localMarker')), h.AriaLabel(t('offline.tree.localMarker')), h.Role('img')], [icon(h, 'cloudOff', 'size-3')])] : []),
    ...(!renaming && state.guest ? guestMarks(h, t, state.guest, title) : []),
    ...(!renaming && editable ? [h.div([h.Class(`ml-auto flex shrink-0 items-center gap-0.5 focus-within:opacity-100 group-hover:opacity-100 ${state.menu ? 'opacity-100' : 'opacity-0'}`)], [
      actionButton(h, node.id, state.scope, 'add', t('sidebar.tree.addPage'), state.menu === 'add', 'plus'),
      actionButton(h, node.id, state.scope, 'more', t('sidebar.tree.moreActions'), state.menu === 'more', 'more'),
    ])] : []),
    node.children.length > 0
      ? pill(h, t, node.id, title, node.children.length, state.open)
      : isFolder || node.kind === 'doc' ? h.span([], []) : h.span([h.Class('sotai-tree-kind')], [node.kind]),
    ...(state.menu === 'add' ? [menuPanel(h, { id: `sidebar-row-add-menu`, label: t('sidebar.tree.addPage'), buttonId: `sidebar-row-add-${node.id}`, entries: createEntries(t, state.templates) })] : []),
    ...(state.menu === 'more' ? [menuPanel(h, { id: `sidebar-row-more-menu`, label: t('sidebar.tree.moreActions'), buttonId: `sidebar-row-more-${node.id}`, placement: 'bottom-end',
      entries: rowEntries(t, node, state.siblings, state.busy, state.isLocal) })] : []),
  ]);
};

/**
 * A guest's role on a top-level entry, in the words of the space home notice, and on a folder where the server allows
 * create a New page button that opens the create dialog in that folder. Members never get these.
 */
const guestMarks = (h: H, t: T, entry: GuestEntry, title: string): ReadonlyArray<Html> => {
  const role = t(guestRoleKey(entry.role));

  return [
    h.span([h.DataAttribute('guest-role', entry.role), h.Title(t('guestAccess.roleLabel', { role })), h.AriaLabel(t('guestAccess.roleLabel', { role })), h.Role('img'),
      h.Class('ml-auto shrink-0 rounded px-1 text-[11px] leading-4 text-muted ring-1 ring-border')], [role]),
    ...(entry.kind === 'folder' && entry.canCreate ? [h.button([
      h.Type('button'), h.DataAttribute('no-open', ''), h.DataAttribute('guest-create', entry.id), h.AriaLabel(t('guestAccess.newPageIn', { folder: title })),
      h.Title(t('guestAccess.newPageIn', { folder: title })), h.OnClick(Message.OpenedNewPage({ path: entry.path })),
      h.DataAttribute('slot', 'button'), h.Class('button button--ghost button--icon-only button--md size-6 max-md:size-10 shrink-0'),
    ], [icon(h, 'plus', 'size-[13px]')])] : []),
  ];
};

/** The expand control: the number of pages inside and a chevron. Its name says which row and how many pages. */
const pill = (h: H, t: T, id: string, title: string, count: number, open: boolean): Html => h.button([
  h.Type('button'), msgMark(h, Message.RowToggled({ id })), h.DataAttribute('row-action', 'toggle'), h.AriaExpanded(open),
  h.AriaLabel(`${open ? t('sidebar.tree.collapse') : t('sidebar.tree.expand')} ${title}, ${count} ${count === 1 ? 'page' : 'pages'}`),
  h.Class('sotai-tree-pill'),
], [String(count), icon(h, open ? 'chevronDown' : 'chevronRight', 'size-3')]);

export type RowEnv = Readonly<{
  model: Model; scope: Scope; expanded: ReadonlySet<string>; canEdit: boolean; localIds: ReadonlySet<string>;
  /** A guest's top-level entries by id; empty for a member. */
  guest: ReadonlyMap<string, GuestEntry>;
}>;

let lazyKey = '';

let lazy = createKeyedLazy();

/** The rows of one list, each as its own cached element, with the children of an open node below it. */
export const rows = (h: H, env: RowEnv, nodes: TreeNode[], depth: number): ReadonlyArray<Html | null> => {
  const { model } = env;
  const key = `${model.context.generation}:${model.context.space}`;

  if (key !== lazyKey) { lazyKey = key; lazy = createKeyedLazy(); }

  const t = translateFor(model.context.locale);
  const drag = model.drag;

  return nodes.flatMap(node => {
    const open = env.expanded.has(node.id);
    const popup = model.popup;
    const menu = popup && (popup._tag === 'RowAdd' || popup._tag === 'RowMore') && popup.id === node.id ? (popup._tag === 'RowAdd' ? 'add' as const : 'more' as const) : null;
    const active = node.kind === 'folder' ? model.context.folderPath === node.path : model.context.activeId === node.id;

    const head = lazy(node.id, rowHeader, [
      h, t, node, nodes, depth, active, open, env.canEdit || env.scope === 'agent', env.localIds.has(node.id),
      model.rename?.id === node.id ? model.rename.draft : null, drag?.id === node.id, model.drop?.id === node.id ? model.drop.zone : null,
      drag && drag.scope === env.scope ? drag.legal[node.id] ?? '' : null, menu,
      model.reordering, model.duplicating, model.replacing, menu === 'add' ? model.templates : NO_TEMPLATES,
      depth === 0 && env.scope === 'tree' ? env.guest.get(node.id) ?? null : null, env.scope,
    ]);

    const below = open && node.children.length > 0
      ? [h.div([h.Key(`children-${node.id}`)], rows(h, env, node.children, depth + 1))] : [];

    return [head, ...below];
  });
};

const NO_TEMPLATES: ReadonlyArray<TemplateValue> = [];
