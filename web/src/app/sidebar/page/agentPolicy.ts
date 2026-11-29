import { Popup as PopupConstructor } from './model';
import { Predicate,  Schema, Match } from 'effect';
// Spike (malleable UI): the page tree's agent surface. Which sidebar Messages an in-page agent may send,
// when the sidebar offers each one, and what the agent may read of the sidebar's model.
//
// The rule behind each `offered`: the agent may send a message only when the view would have drawn a
// control that sends it, for this person, now. Menu items are checked against the same entry builders
// the view uses, so an item hidden from a person is refused to their agent.
import { type TreeNode } from '@shared/contracts';
import { type Exposure, type Policy, type Refusal } from '../../fk/agentSurface/surface.pure';
import { agentEntries, createEntries, rowEntries, spaceEntries, userEntries } from './entries';
import { type MenuEntry } from './menuView';
import { type T } from './viewTypes';
import { translator } from './createCommands';
import '../../i18n/register';
import { PINNED } from './layout.pure';
import { Message } from './message';
import { type Model, type Popup } from './model';
import { update } from './update';
import { confluenceForm, usingSaved } from './updateConfluence';
import { CONFLUENCE_TOKEN_INPUT } from './confluenceCommand';
import { agentNodes, canEdit, canManage, isGuest, isPersonal, locate, role, topNodes } from './selectors';

const PopupVariants = PopupConstructor.pipe(Schema.toTaggedUnion('_tag')).cases;

/** Admission checks keys only; the read view adds the English labels from the same menu builders. */
const keyOnly = (key: string): string => key;

const itemKeys = (entries: ReadonlyArray<MenuEntry>): ReadonlyArray<string> =>
  entries.flatMap(entry => Predicate.isObjectOrArray(entry) && 'key' in entry && !entry.disabled ? [entry.key] : []);

/** The open menu, built with the same entries and availability rules as the person’s controls. */
const openMenuEntries = (model: Model, t: T): ReadonlyArray<MenuEntry> | null => {
  const popup = model.popup;

  if (!popup) return null;

  return Match.value(popup).pipe(
    Match.tag('UserMenu', (_popup) => userEntries(t, { isAdmin: model.context.isAdmin, analytics: model.assistantAccess, errorReporting: model.context.errorReporting })),
    Match.tag('SpaceMenu', (_popup) => spaceEntries(t, canManage(model), isPersonal(model))),
    Match.tag('NewPage', (_popup) => createEntries(t, model.templates)),
    Match.tag('AgentAdd', (_popup) => agentEntries(t)),
    Match.tag('RowAdd', (_popup) => createEntries(t, model.templates)),
    Match.tag('RowMore', (popup) => {
      const row = locate(model, popup.id);

      if (!row) return [];
      const isLocal = model.localPages.some(page => page.id === popup.id);

      return rowEntries(t, row.node, row.siblings, { reordering: model.reordering, duplicating: model.duplicating, replacing: model.replacing }, isLocal);
    }),
    Match.tag('TagMenu', (): ReadonlyArray<MenuEntry> => [{ key: 'tag:rename', label: t('tags.rename.menu'), icon: 'pencil' }]),
    Match.orElse((_popup) => []),
  );
};

/** The keys of the menu that is open now. Null when no menu is open. */
export const openMenuKeys = (model: Model): ReadonlyArray<string> | null => {
  const entries = openMenuEntries(model, keyOnly);

  return entries ? itemKeys(entries) : null;
};

/** Items an instance admin or a space manager sees that this person does not: refused as forbidden, not as unavailable. */
const privilegedKeys = (model: Model): ReadonlySet<string> => {
  const asAdmin = itemKeys(userEntries(keyOnly, { isAdmin: true, analytics: true, errorReporting: model.context.errorReporting }));
  const asManager = itemKeys(spaceEntries(keyOnly, true));

  const mine = new Set([
    ...itemKeys(userEntries(keyOnly, { isAdmin: model.context.isAdmin, analytics: model.assistantAccess, errorReporting: model.context.errorReporting })),
    ...itemKeys(spaceEntries(keyOnly, canManage(model), isPersonal(model))),
  ]);

  return new Set([...asAdmin, ...asManager].filter(key => !mine.has(key)));
};

/** Items that open a credential or end the session. The person does these by hand. */
export const PERSON_ONLY_ITEMS: ReadonlySet<string> = new Set([
  'user:signOut', 'user:tokens', 'user:assistantSettings', 'user:confluence', 'user:report', 'space:assistantKey',
]);

const rowOffered = (model: Model, id: string, want: 'page' | 'folder' | 'parent'): string | null => {
  const row = locate(model, id);

  if (!row) return `no row ${id} in this space's tree`;

  if (want === 'page' && row.node.kind === 'folder') return `${id} is a folder: use sidebar.FolderClicked`;

  if (want === 'folder' && row.node.kind !== 'folder') return `${id} is not a folder`;

  if (want === 'parent' && row.node.children.length === 0) return `${id} has no children to expand`;

  return null;
};

/** A refusal for a role the person lacks: `forbidden`, so the agent does not try another way in. */
const lacks = (reason: string): Refusal => ({ code: 'forbidden', reason });

const rowActions = (model: Model, id: string, scope: 'tree' | 'agent'): string | Refusal | null => {
  if (scope === 'agent' ? !canManage(model) : !canEdit(model)) return lacks('you cannot edit rows here');
  const row = locate(model, id);

  if (!row || row.scope !== scope) return `no row ${id} in the ${scope} section`;

  if (row.node.kind === 'folder') return 'a folder row has no actions menu';

  return null;
};

const hasTag = (model: Model, tag: string): string | null => (model.tags ?? []).some(entry => entry.tag === tag || entry.tag.startsWith(`${tag}/`)) ? null : `no tag ${tag}`;

const popupOffered = (model: Model, popup: Popup): string | Refusal | null => {
  return Match.value(popup).pipe(
    Match.tag('UserMenu', 'SpaceMenu', (_popup) => null),
    Match.tag('NewPage', (_popup) => canEdit(model) ? null : lacks('you cannot create pages here')),
    Match.tag('AgentAdd', (_popup) => canManage(model) ? null : lacks('the .agent section is for space managers')),
    Match.tag('RowMore', 'RowAdd', (popup) => rowActions(model, popup.id, popup.scope)),
    Match.tag('TagMenu', (popup) => canEdit(model) ? hasTag(model, popup.tag) : lacks('you cannot rename tags here')),
    Match.orElse((_popup) => 'this menu is not offered to agents'),
  );
};

type E = Exposure<Model, Message>;

// SAFETY: Each exposure pairs this tagged Message schema with the callback for that same variant; admission decodes it before calling offered.
const expose = <Tag extends Message['_tag']>(variant: E['variant'], description: string, rules: {
  allowed?: (model: Model) => boolean;
  offered?: (model: Model, message: Extract<Message, Schema.TaggedStruct<Tag, {}>['Type']>) => string | Refusal | null;
} = {}): E => ({ variant, description, allowed: rules.allowed, offered: rules.offered as E['offered'] });

const formOffered = (model: Model): string | null => confluenceForm(model) ? null : 'no editable Confluence import form is open';

const exposures = {
  ChoseTheme: expose<'ChoseTheme'>(Message.ChoseTheme, 'Choose light, dark or system theme in Settings. Open the user menu and choose Settings first.', {
    offered: model => model.dialog?._tag === 'Settings' ? null : 'the Settings dialog is not open',
  }),
  ChoseWidth: expose<'ChoseWidth'>(Message.ChoseWidth, 'Choose narrow or wide page content in Settings. Open the user menu and choose Settings first.', {
    offered: model => model.dialog?._tag === 'Settings' ? null : 'the Settings dialog is not open',
  }),
  EditedConfluenceField: expose<'EditedConfluenceField'>(Message.EditedConfluenceField, 'Fill pageUrl, email or newSpaceName in the open Confluence import. The person submits.', { offered: formOffered }),
  PickedAuthKind: expose<'PickedAuthKind'>(Message.PickedAuthKind, 'Choose pat or basic authentication in the open Confluence import.', { offered: formOffered }),
  ToggledConfluenceFlag: expose<'ToggledConfluenceFlag'>(Message.ToggledConfluenceFlag, 'Toggle saveForNextTime or includeChildren in the open Confluence import.', { offered: formOffered }),
  PickedConfluenceTarget: expose<'PickedConfluenceTarget'>(Message.PickedConfluenceTarget, 'Choose a new or existing target space for the Confluence import.', { offered: formOffered }),
  PickedConfluenceSpace: expose<'PickedConfluenceSpace'>(Message.PickedConfluenceSpace, 'Choose the existing target space for the Confluence import.', { offered: formOffered }),
  PickedConfluencePath: expose<'PickedConfluencePath'>(Message.PickedConfluencePath, 'Choose the target folder path for the Confluence import.', { offered: formOffered }),
  RowToggled: expose<'RowToggled'>(Message.RowToggled, 'Expand or collapse a row of the page tree that has children. `id` is a row id from the view.', {
    offered: (model, message) => rowOffered(model, message.id, 'parent'),
  }),
  RowClicked: expose<'RowClicked'>(Message.RowClicked, 'Open the page of a tree row in the main area (and expand it). Not for folders.', {
    offered: (model, message) => rowOffered(model, message.id, 'page'),
  }),
  FolderClicked: expose<'FolderClicked'>(Message.FolderClicked, 'Open a folder row: `id` and `path` exactly as the view lists them.', {
    offered: (model, message) => rowOffered(model, message.id, 'folder') ?? (locate(model, message.id)?.node.path === message.path ? null : 'the path does not match the folder'),
  }),
  ToggledStar: expose<'ToggledStar'>(Message.ToggledStar, 'Star or unstar a page of this space (kind "page", a row id), or this space itself (kind "space", the space slug). Sending it again undoes it.', {
    offered: (model, message) => message.kind === 'space'
      ? (message.id === model.context.space ? null : 'only the open space can be starred from here')
      : (locate(model, message.id) ? null : `no page ${message.id} in this space`),
  }),
  OpenedPopup: expose<'OpenedPopup'>(Message.OpenedPopup, 'Open a menu from `view.menus`: pass its popup as `popup`. Then `view.menu.items` lists { key, label } objects. Read each English label and pass its key to sidebar.PickedItem. RowMore and RowAdd take a row id and its scope ("tree" or "agent").', {
    offered: (model, message) => popupOffered(model, message.popup),
  }),
  ClosedPopup: expose<'ClosedPopup'>(Message.ClosedPopup, 'Close the open menu.', { offered: model => model.popup ? null : 'no menu is open' }),
  PickedItem: expose<'PickedItem'>(Message.PickedItem, 'Pick an item of the open menu: read its label in `view.menu.items`, then pass that object’s key as `item`. Items that open a dialog leave the confirmation to the person.', {
    offered: (model, message) => {
      const keys = openMenuKeys(model);

      if (keys === null) return 'no menu is open: send sidebar.OpenedPopup first';

      if (privilegedKeys(model).has(message.item)) return { code: 'forbidden', reason: `${message.item} needs a role you do not have` };

      if (PERSON_ONLY_ITEMS.has(message.item)) return { code: 'forbidden', reason: 'this item is for the person to do by hand' };

      return keys.includes(message.item) ? null : `the open menu has no item ${message.item}`;
    },
  }),
  EditedRename: expose<'EditedRename'>(Message.EditedRename, 'Type the new title while a row is being renamed (after the row menu item "row:rename"). Replaces the whole draft.', {
    allowed: canEdit, offered: model => model.rename && !model.rename.committing ? null : 'no row is being renamed',
  }),
  CommittedRename: expose<'CommittedRename'>(Message.CommittedRename, 'Save the rename draft as the row\'s new title.', {
    allowed: canEdit, offered: model => model.rename && !model.rename.committing ? null : 'no row is being renamed',
  }),
  CancelledRename: expose<'CancelledRename'>(Message.CancelledRename, 'Stop renaming without saving.', { offered: model => model.rename ? null : 'no row is being renamed' }),
  ToggledTags: expose<'ToggledTags'>(Message.ToggledTags, 'Open or close the Tags section.', { offered: model => (model.tags?.length ?? 0) > 0 ? null : 'this space has no tags' }),
  ToggledTagNode: expose<'ToggledTagNode'>(Message.ToggledTagNode, 'Expand or collapse a tag that has child tags (written with slashes).', { offered: (model, message) => hasTag(model, message.tag) }),
  PickedTag: expose<'PickedTag'>(Message.PickedTag, 'Search the space for pages with this tag (opens the search).', { offered: (model, message) => hasTag(model, message.tag) }),
  ToggledAgent: expose<'ToggledAgent'>(Message.ToggledAgent, 'Open or close the .agent section (space managers).', { allowed: canManage }),
  UndoRequested: expose<'UndoRequested'>(Message.UndoRequested, 'Undo one of your recent tree changes by its id from `view.undo`, or the latest with null.', {
    allowed: canEdit,
    offered: (model, message) => message.id === null || (model.changes ?? []).some(change => change.id === message.id && change.space === model.context.space) ? null : `no recent change ${message.id}`,
  }),
  RetriedTree: expose<'RetriedTree'>(Message.RetriedTree, 'Load the page tree again after it failed.', { offered: model => model.treeStatus === 'error' ? null : 'the tree did not fail' }),
  HomeClicked: expose<'HomeClicked'>(Message.HomeClicked, 'Go to the home page of this space.'),
  GraphClicked: expose<'GraphClicked'>(Message.GraphClicked, 'Open the graph of this space.'),
  ToggledLayoutEditor: expose<'ToggledLayoutEditor'>(Message.ToggledLayoutEditor, 'Show or hide the sidebar layout editor, so the person sees what you change.'),
  MovedSection: expose<'MovedSection'>(Message.MovedSection, 'Move a sidebar section one place up or down. Sections: starred, tree, agent, tags, graph. Saved for this person.'),
  ArrangedSections: expose<'ArrangedSections'>(Message.ArrangedSections, 'Put the sidebar sections in this order, top first. Sections you leave out follow in their current order. Saved for this person.'),
  ShowedSection: expose<'ShowedSection'>(Message.ShowedSection, 'Show or hide a sidebar section. The page tree ("tree") always shows. Saved for this person.', {
    offered: (_model, message) => !message.visible && PINNED.has(message.section) ? `${message.section} always shows` : null,
  }),
  ChoseDensity: expose<'ChoseDensity'>(Message.ChoseDensity, 'Set the row spacing of the sidebar: "comfortable" or "compact". Saved for this person.'),
  ResetLayout: expose<'ResetLayout'>(Message.ResetLayout, 'Put the sidebar layout back to the default.'),
} satisfies Record<string, E>;

/**
 * A row as the agent reads it. Children of a collapsed row are listed too, with `expanded: false`: the person
 * reaches them with one click that needs no right, so making the agent expand first only costs turns.
 */
type RowView = { id: string; title: string; kind: string; path: string; expanded?: boolean; children?: RowView[] };

const MAX_ROWS = 400;

const rowsOf = (nodes: ReadonlyArray<TreeNode>, expanded: ReadonlySet<string>, budget: { left: number }): RowView[] => {
  const out: RowView[] = [];

  for (const node of nodes) {
    if (budget.left-- <= 0) break;
    const open = expanded.has(node.id);
    const childRows = node.children.length > 0 ? { expanded: open, children: rowsOf(node.children, expanded, budget) } : {};

    out.push({
      id: node.id, title: node.title, kind: node.kind, path: node.path,
      ...childRows,
    });
  }

  return out;
};

/**
 * What the agent reads: this space only, as the person sees it. Left out by construction: the person's
 * roles in other spaces, the list of spaces, starred pages and undo entries of other spaces, every
 * credential dialog, key, publishing setting and copy tree of another space. The editable import form
 * exposes its ordinary fields and only the presence of a token.
 */
export const sidebarView = (model: Model) => {
  const shown = model.shown;
  const stored = model.stored;
  const space = model.context.space;
  const index = new Map<string, TreeNode>();
  const walk = (nodes: ReadonlyArray<TreeNode>) => { for (const node of nodes) { index.set(node.id, node); walk(node.children); } };

  if (shown) walk(shown.tree);

  const starredHere = (model.stars?.pages ?? []).flatMap(id => {
    const node = index.get(id);
    const info = model.starredPages[id];

    if (node) return [{ id, title: node.title }];

    return info?._tag === 'Ready' && info.space === space ? [{ id, title: info.title }] : [];
  });

  const t = translator('en');
  const entries = openMenuEntries(model, t);

  const menus = [
    { popup: PopupVariants.UserMenu.make({}), label: t('auth.userMenu.label') },
    { popup: PopupVariants.SpaceMenu.make({}), label: t('sidebar.spaceMenu.label') },
    { popup: PopupVariants.NewPage.make({}), label: t('sidebar.newPageMenu.label') },
    { popup: PopupVariants.AgentAdd.make({}), label: t('sidebar.tree.addPage') },
  ] satisfies ReadonlyArray<Readonly<{ popup: Popup; label: string }>>;

  const agentSection2: Schema.JsonObject = canManage(model) && shown && stored ? { agentSection: { open: stored.agentOpen, rows: rowsOf(agentNodes(shown), new Set(stored.agentExpanded), { left: MAX_ROWS }) } } : {};

  const undoChanges: Schema.JsonObject = canEdit(model) ? { undo: (model.changes ?? []).filter(change => change.space === space).slice(0, 10).map(change => ({ id: change.id, action: change.action, title: change.after.title })) } : {};

  const settings: Schema.JsonObject = Predicate.isTagged(model.dialog, 'Settings') ? { theme: model.dialog.theme, width: model.dialog.width,
        language: 'Language changes reload the interface and are not offered to agents.' } : {};

  return {
    screen: 'sidebar',
    space,
    spaceName: model.spaces?.find(entry => entry.slug === space)?.name ?? space,
    scope: 'Everything below belongs to this space only. You cannot see other spaces: say so when asked about one.',
    you: { role: role(model) ?? 'none', canEdit: canEdit(model), canManage: canManage(model), guest: isGuest(model), instanceAdmin: model.context.isAdmin },
    openPage: model.context.activeId,
    tree: {
      status: model.treeStatus,
      rows: shown && stored ? rowsOf(topNodes(shown), new Set(stored.expanded), { left: MAX_ROWS }) : [],
    },
    ...agentSection2,
    starred: { spaceStarred: model.stars?.spaces.includes(space) ?? false, pages: starredHere },
    tags: { open: stored?.tagsOpen ?? false, list: (model.tags ?? []).map(tag => ({ tag: tag.tag, pages: tag.pages })) },
    ...undoChanges,
    menus: menus.filter(menu => popupOffered(model, menu.popup) === null),
    menu: model.popup && entries ? { kind: model.popup._tag, items: entries.flatMap(entry =>
      Predicate.isObjectOrArray(entry) && 'key' in entry && !entry.disabled && !PERSON_ONLY_ITEMS.has(entry.key)
        ? [{ key: entry.key, label: entry.label }] : []) } : null,
    rename: model.rename ? { id: model.rename.id, draft: model.rename.draft, committing: model.rename.committing } : null,
    dialog: model.dialog ? { kind: model.dialog._tag, pending: 'pending' in model.dialog ? model.dialog.pending : false,
      ...settings } : null,
    form: confluenceForm(model) ? { ...confluenceForm(model)!, hasToken: model.dialog?._tag === 'ConfluenceImport' && model.dialog.hasToken } : null,
    layout: { order: model.layout.order, hidden: model.layout.hidden, density: model.layout.density, editorOpen: model.layoutEditor },
  };
};

/**
 * Commands that stay in this browser: storage, focus, scrolling, timers and the dialog element. Every other
 * command counts as a server effect: an unknown name is a server effect, so Cmd-Z treats it as a barrier.
 */
export const LOCAL_EFFECTS: ReadonlySet<string> = new Set([
  'SidebarSaveLayout', 'SidebarLoadLayout', 'SidebarSaveStored', 'SidebarLoadStored', 'SidebarFocusElement', 'SidebarScrollToRow',
  'SidebarWaitChangesClose', 'SidebarWaitCopiedClear', 'SidebarWaitSpringOpen', 'SidebarClearReveal',
  'ShowDialog', 'CloseDialog', 'ReleaseDialogResources',
  'SidebarApplyTheme', 'SidebarApplyWidth',
]);

export const serverEffects = (commands: ReadonlyArray<{ name: string }>): ReadonlyArray<string> =>
  commands.flatMap(command => LOCAL_EFFECTS.has(command.name) ? [] : [command.name]);

export const sidebarPolicy: Policy<Model, Message> = {
  screen: 'sidebar', exposures, view: sidebarView,
  secrets: {
    FillConfluenceToken: {
      description: 'Fill the Confluence token input. This value is write-only and is never returned. The person starts the import.',
      target: CONFLUENCE_TOKEN_INPUT, filled: Message.TypedConfluenceToken({ filled: true }),
      offered: model => formOffered(model) ?? (model.dialog?._tag === 'ConfluenceImport' && !usingSaved(model.dialog) ? null : 'the token input is not shown'),
    },
  },
  effects: (model, message) => serverEffects(update(model, message).commands ?? []),
};
