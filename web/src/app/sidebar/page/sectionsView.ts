import { type TreeNode } from '@shared/contracts';
import { type Html } from 'foldkit/html';
import { icon } from './icons';
import { menuPanel } from './menuView';
import { Message } from './message';
import { type Model } from './model';
import { buildTagTree, type TagNode } from '../tagTree';
import { canEdit, indexTree } from './selectors';
import { type H, type T } from './viewTypes';
import { clickAndMark, msgMark } from './agentMarks';

const starGlyph = (h: H): Html => icon(h, 'star', 'size-[13px] shrink-0 fill-current text-warning');

const starredRow = (h: H, t: T, model: Model, id: string, index: Map<string, TreeNode>): Html => {
  const node = index.get(id);
  const info = model.starredPages[id];

  const remove = h.button([
    h.Type('button'), h.Title(t('sidebar.starred.remove')), h.AriaLabel(t('sidebar.starred.remove')), h.OnClick(Message.ToggledStar({ kind: 'page', id })), msgMark(h, Message.ToggledStar({ kind: 'page', id })),
    h.Class('shrink-0 rounded p-0.5 opacity-0 hover:bg-surface-muted hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100'),
  ], [icon(h, 'x', 'size-3')]);

  if (!node && info?._tag === 'Gone') {
    return h.div([h.Key(`page:${id}`), h.Class('group flex items-center gap-2 rounded-md px-2 py-1 text-sm text-muted')], [
      starGlyph(h),
      h.span([h.Class('min-w-0 flex-1 truncate italic'), h.Title(t(info.deleted ? 'sidebar.starred.deletedHint' : 'sidebar.starred.noAccessHint'))], [t(info.deleted ? 'sidebar.starred.deleted' : 'sidebar.starred.noAccess')]),
      remove,
    ]);
  }

  const space = node?.space ?? (info?._tag === 'Ready' ? info.space : undefined);
  const title = node?.title ?? (info?._tag === 'Ready' ? info.title : undefined);

  if (!space || title === undefined) return h.div([h.Key(`page:${id}`), h.Class('flex items-center gap-2 rounded-md px-2 py-1 text-sm text-muted')], [starGlyph(h), h.span([h.Class('truncate')], [t('ui.loading')])]);

  return h.button([
    h.Key(`page:${id}`), h.Type('button'), h.OnClick(Message.OpenedPage({ space, id })),
    h.Class('flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-foreground hover:bg-surface-muted md:py-1'),
  ], [starGlyph(h), h.span([h.Class('min-w-0 flex-1 truncate')], [title])]);
};

/** Starred pages of the person, in the stored order. Nothing shows when no page is starred. */
export const starredSection = (h: H, t: T, model: Model): Html | null => {
  const pages = model.stars?.pages ?? [];

  if (pages.length === 0) return null;
  const index = model.shown ? indexTree(model.shown.tree) : new Map<string, TreeNode>();

  return h.div([h.Key('starred'), h.Class('mt-2 px-0')], [
    h.div([h.Class('px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-muted')], [t('sidebar.starred.title')]),
    h.div([h.Class('flex flex-col gap-0.5')], pages.map(id => starredRow(h, t, model, id, index))),
  ]);
};

const tagRow = (h: H, t: T, model: Model, node: TagNode, depth: number, expanded: ReadonlyArray<string>, editable: boolean): Html => {
  const hasChildren = node.children.length > 0;
  const open = expanded.includes(node.tag);
  const menuOpen = model.popup?._tag === 'TagMenu' && model.popup.tag === node.tag;
  const triggerId = `sidebar-tag-menu-${node.tag}`;

  return h.div([h.Key(node.tag)], [
    h.div([h.Class('group flex items-center rounded-md hover:bg-surface-muted'), h.Style({ paddingLeft: `${depth * 12}px` })], [
      hasChildren
        ? h.button([h.Type('button'), h.AriaLabel(t(open ? 'tags.collapse' : 'tags.expand', { tag: node.tag })), h.AriaExpanded(open), h.OnClick(Message.ToggledTagNode({ tag: node.tag })), msgMark(h, Message.ToggledTagNode({ tag: node.tag })),
          h.Class('shrink-0 rounded p-1 text-muted hover:text-foreground')], [icon(h, open ? 'chevronDown' : 'chevronRight', 'size-3')])
        : h.span([h.Class('inline-block w-6 shrink-0'), h.AriaHidden(true)], []),
      h.button([h.Type('button'), h.Title(t('tags.search', { tag: node.tag })), h.OnClick(Message.PickedTag({ tag: node.tag })), msgMark(h, Message.PickedTag({ tag: node.tag })),
        h.Class('flex min-w-0 flex-1 items-center gap-1.5 py-2 text-left text-sm text-foreground md:py-1')], [
        icon(h, 'hash', 'size-3 shrink-0 opacity-50'), h.span([h.Class('min-w-0 flex-1 truncate')], [node.name]),
        ...(node.pages === null ? [] : [h.span([h.Class('shrink-0 text-xs text-muted')], [String(node.pages)])]),
      ]),
      ...(editable ? [h.span([h.Class('shrink-0 opacity-0 focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100')], [
        h.button([h.Id(triggerId), h.Type('button'), h.AriaLabel(t('tags.menu', { tag: node.tag })), h.AriaHasPopup('menu'), h.AriaExpanded(menuOpen),
          ...clickAndMark(h, menuOpen ? Message.ClosedPopup({ restoreFocus: false }) : Message.OpenedPopup({ popup: { _tag: 'TagMenu', tag: node.tag } })),
          h.Class('button button--ghost button--icon-only button--md size-6 max-md:size-10')], [icon(h, 'more', 'size-[13px]')]),
        ...(menuOpen ? [menuPanel(h, { id: 'sidebar-tag-menu', label: t('tags.menu', { tag: node.tag }), buttonId: triggerId, placement: 'bottom-end',
          entries: [{ key: 'tag:rename', label: t('tags.rename.menu'), icon: 'pencil' }] })] : []),
      ])] : []),
    ]),
    ...(hasChildren && open ? [h.div([h.Class('flex flex-col gap-0.5')], node.children.map(child => tagRow(h, t, model, child, depth + 1, expanded, editable)))] : []),
  ]);
};

/** Tags of the space as the tree their slashes describe. Absent while the space has no tags or the list failed to load. */
export const tagsSection = (h: H, t: T, model: Model): Html | null => {
  const tags = model.tags;
  const stored = model.stored;

  if (!tags || !stored) return null;
  const tree = buildTagTree(tags);

  if (tree.length === 0) return null;
  const open = stored.tagsOpen;

  return h.div([h.Key('tags'), h.Class('mt-2')], [
    h.button([h.Type('button'), h.AriaExpanded(open), h.OnClick(Message.ToggledTags()), msgMark(h, Message.ToggledTags()),
      h.Class('flex w-full items-center gap-1.5 rounded-md px-1 py-1.5 text-left text-sm text-muted hover:bg-surface-muted')], [
      icon(h, open ? 'chevronDown' : 'chevronRight', 'size-[13px] shrink-0 opacity-60'), icon(h, 'tags', 'size-3.5 shrink-0 opacity-70'),
      h.span([h.Class('min-w-0 flex-1 truncate font-medium')], [t('tags.title')]), h.span([h.Class('shrink-0 text-xs text-muted')], [String(tags.length)]),
    ]),
    ...(open ? [h.div([h.Class('flex flex-col gap-0.5')], tree.map(node => tagRow(h, t, model, node, 0, stored.tagsExpanded, canEdit(model))))] : []),
  ]);
};
