import { Option } from 'effect';
import { type ChildAttribute, type Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { modal } from '../../fk/kit/modal';
import { childDirOf, collectDirectories, dirname, excludeTemplatesFolder, getTopLevelNodes } from '../treeUtils';
import { canEditContent } from '../../auth/roles';
import { type TreeNode } from '@shared/contracts';
import { extensionForKind, previewSlugPath } from '../slugUtils';
import { icon } from './icons';
import { Message } from './message';
import { type Dialogs, type Model } from './model';
import { locate } from './selectors';
import { slugState, tagState } from './updateDialogs';
import { assistantBody } from './assistantView';
import { createShape } from './createShape';
import { credentialsBody } from './confluenceView';
import { stageBar } from './stageBarView';
import { importBody as confluenceBody, importFooter as confluenceFooter } from './confluenceImportView';
import { helpBody } from './helpView';
import { importBody } from './importView';
import { keyBody } from './keyView';
import { publishBody, publishFooter } from './publishView';
import { reportBody } from './reportView';
import { settingsBody } from './settingsView';
import { tokensBody } from './tokensView';
import { canImport } from './updateImport';
import { type H, type T } from './viewTypes';
import { msgMark } from './agentMarks';

/** The React dialog showed this sentence as fixed English. The bundles are over the file size limit, so it has no key yet: add `sidebar.copy.accessNote` when they are split. */
const ACCESS_NOTE = 'The copy uses the destination’s access. Readers there can read copied content. Source restrictions and grants are not copied.';

const FIELD = 'rounded-md border bg-transparent px-3 py-2 text-sm text-foreground outline-none';

const input = (h: H, config: { label: string; value: string; valid?: boolean; disabled?: boolean; message?: string; messageIsError?: boolean }): Html => h.label([h.Class('flex flex-col gap-1 text-sm')], [
  h.span([h.Class('text-muted')], [config.label]),
  h.input([
    h.Id('sidebar-dialog-input'), h.Type('text'), h.Value(config.value), h.Autofocus(true), h.Disabled(config.disabled ?? false), h.AriaInvalid(config.valid === false),
    h.OnInput(value => Message.ChangedValue({ value })),
    h.OnKeyDownPreventDefault(key => key === 'Enter' ? Option.some(Message.SubmittedDialog()) : Option.none()),
    h.Class(`${FIELD} ${config.valid === false ? 'border-danger' : 'border-border focus:border-border'}`),
  ]),
  ...(config.message ? [h.span([h.Class(`text-xs ${config.messageIsError ? 'text-danger' : 'text-muted'}`)], [config.message])] : []),
]);

const choice = (h: H, selected: boolean, depthPx: number, onClick: Message, content: ReadonlyArray<Html | string>, key: string): Html => h.button([
  h.Key(key), h.Type('button'), h.AriaPressed(String(selected)), h.OnClick(onClick), h.Style({ paddingLeft: `${depthPx}px` }),
  h.Class(`flex w-full items-center gap-2 border-b border-border px-2.5 py-1.5 text-left text-sm last:border-b-0 hover:bg-surface-muted ${selected ? 'bg-surface-muted font-medium' : ''}`),
], content);

type Destination = Readonly<{ key: string; title: string; path: string; depth: number; folder: boolean }>;

const destinations = (nodes: TreeNode[]): Destination[] => {
  const result: Destination[] = [];
  const seen = new Set<string>();

  const walk = (items: TreeNode[], depth: number) => {
    for (const node of items) {
      const path = childDirOf(node);

      if (!seen.has(path)) { seen.add(path); result.push({ key: node.id, title: node.title, path, depth, folder: node.kind === 'folder' }); }

      walk(node.children, depth + 1);
    }
  };

  walk(nodes, 0);

  return result;
};

export type Shape = Readonly<{ title: string; description: string; body: ReadonlyArray<Html | string>; primary: string; disabled: boolean; destructive?: boolean; cancel?: string;
  /** A footer of its own, in place of Cancel and the primary action. */
  footer?: (closeButton: ReadonlyArray<ChildAttribute>) => ReadonlyArray<Html> }>;

const shape = (h: H, t: T, model: Model, dialog: Dialogs, staged: number | null): Shape | null => {
  switch (dialog._tag) {
    case 'CreatePage': case 'NewBase': case 'SaveBase': return createShape(h, model, dialog);
    case 'AssistantKey': return { title: t('assistant.sharedKey.titleSpace'), description: '', primary: '', disabled: false, body: keyBody(h, t, model, dialog),
      footer: closeButton => [button(h, { variant: 'ghost', attributes: closeButton }, [t('ui.close')])] };
    case 'Publish': return { title: t('publish.title', { space: model.spaces?.find(entry => entry.slug === model.context.space)?.name ?? model.context.space }), description: '', primary: '', disabled: false,
      body: publishBody(h, t, model, dialog), footer: closeButton => publishFooter(h, t, dialog, closeButton) };
    case 'MarkdownImport': return { title: t('ingest.markdown.title'), description: '', cancel: t('ingest.markdown.cancel'), body: importBody(h, t, model, dialog),
      primary: dialog.pending ? t('ingest.markdown.importing') : t('ingest.markdown.import'), disabled: !canImport(model) };
    case 'Delete': {
      const row = locate(model, dialog.id);

      if (!row) return null;

      return { title: t('sidebar.tree.deleteConfirmTitle'), destructive: true, primary: t('ui.delete'), disabled: dialog.pending,
        description: t(row.node.children.length > 0 ? 'sidebar.tree.deleteConfirmBodyWithChildren' : 'sidebar.tree.deleteConfirmBody', { title: row.node.title }),
        body: [h.code([h.Class('rounded bg-surface-muted px-1 py-0.5 text-xs')], ['data/.trash']), '.'] };
    }

    case 'Discard': {
      const row = locate(model, dialog.id);

      if (!row) return null;

      return { title: t('offline.tree.discardConfirmTitle'), destructive: true, primary: t('offline.tree.discard'), disabled: dialog.pending, description: t('offline.tree.discardConfirmBody', { title: row.node.title }), body: [] };
    }

    case 'Move': {
      const row = locate(model, dialog.id);

      if (!row || !model.shown) return null;
      const current = dirname(row.node.path);

      return { title: t('sidebar.move.title', { title: row.node.title }), description: t('sidebar.move.subtitle', { space: model.context.space }),
        primary: dialog.pending ? t('sidebar.move.moving') : t('sidebar.move.action'), disabled: dialog.pending || dialog.selected === current,
        body: [h.div([h.Class('max-h-64 overflow-y-auto rounded-md border border-border')], collectDirectories(model.shown.tree).map(dir => choice(h, dialog.selected === dir,
          10 + dir.split('/').filter(Boolean).length * 14, Message.PickedTarget({ value: dir }), [
            icon(h, 'folder', 'size-3.5 shrink-0 opacity-60'), h.span([h.Class('truncate')], [dir === '' ? t('sidebar.move.spaceRoot') : dir]),
            ...(dir === current ? [h.span([h.Class('ml-auto shrink-0 text-xs opacity-50')], [t('sidebar.move.current')])] : []),
          ], dir || '.')))] };
    }

    case 'Copy': {
      const row = locate(model, dialog.id);

      if (!row) return null;
      const writable = (model.spaces ?? []).filter(space => canEditContent(space.myRole));
      const tree = dialog.tree;
      const places = tree._tag === 'Ready' ? destinations(excludeTemplatesFolder(getTopLevelNodes(tree.value))) : [];

      return { title: t('sidebar.copy.title', { title: row.node.title }), description: t('sidebar.copy.accessNote', { defaultValue: ACCESS_NOTE }),
        primary: dialog.pending ? t('sidebar.copy.copying') : t('sidebar.copy.action'), disabled: dialog.pending || !dialog.space || tree._tag === 'Loading',
        body: [
          h.label([h.Class('mb-1 mt-3 block text-sm font-medium')], [t('sidebar.copy.space'),
            h.select([h.Id('sidebar-copy-space'), h.Class('kit-select__control mb-4 mt-1 w-full'), h.OnChange(value => Message.PickedCopySpace({ space: value }))],
              writable.map(space => h.option([h.Key(space.slug), h.Value(space.slug), h.Selected(space.slug === dialog.space)], [space.name])))]),
          h.div([h.Class('mb-1 text-sm font-medium')], [t('sidebar.copy.destination')]),
          h.div([h.Class('max-h-72 overflow-y-auto rounded-md border border-border')], [
            choice(h, dialog.dir === '', 10, Message.PickedTarget({ value: '' }), [icon(h, 'house', 'size-3.5 shrink-0 opacity-60'), t('sidebar.copy.spaceRoot')], 'root'),
            ...places.map(place => choice(h, dialog.dir === place.path, 10 + place.depth * 16, Message.PickedTarget({ value: place.path }),
              [icon(h, place.folder ? 'folder' : 'fileText', 'size-3.5 shrink-0 opacity-60'), h.span([h.Class('truncate')], [place.title])], `${place.key}:${place.path}`)),
            ...(tree._tag === 'Loading' ? [h.div([h.Class('px-3 py-3 text-sm text-muted')], [t('sidebar.tree.loading')])] : []),
            ...(tree._tag === 'Failed' ? [h.div([h.Class('px-3 py-3 text-sm text-danger')], [t('sidebar.tree.loadFailed')])] : []),
          ]),
          h.label([h.Class('mt-2 flex items-center gap-2 text-sm')], [
            h.input([h.Type('checkbox'), h.Checked(dialog.include), h.OnChange(() => Message.ToggledInclude({ value: !dialog.include }))]), t('sidebar.copy.includeChildren')]),
          h.p([h.Class('mt-2 text-xs text-muted')], [t('sidebar.copy.hint')]),
        ] };
    }

    case 'Slug': {
      const state = slugState(model, dialog.id, dialog.value);

      if (!state) return null;
      const { node, freeName, info, valid, trimmed } = state;
      const preview = previewSlugPath(node.path, node.kind, valid ? trimmed : info.slug);

      return { title: t(freeName ? 'sidebar.slug.renameTitle' : 'sidebar.slug.title', { title: node.title }), description: freeName ? t('sidebar.slug.currentName', { name: info.slug }) : t('sidebar.slug.current', { slug: info.slug }),
        primary: dialog.pending ? t('sidebar.slug.changing') : freeName ? t('header.breadcrumbs.rename') : t('sidebar.slug.action'), disabled: !valid || state.unchanged || dialog.pending,
        body: [h.div([h.Class('mt-3 flex flex-col gap-3')], [
          input(h, { label: freeName ? t('sidebar.slug.nameLabel') : t('sidebar.slug.label'), value: dialog.value, valid, messageIsError: !valid,
            message: valid ? (freeName ? t('sidebar.slug.nameHint', { ext: extensionForKind(node.kind) }) : t('sidebar.slug.hint')) : freeName ? t('sidebar.slug.nameInvalid') : t('sidebar.slug.invalid') }),
          h.p([h.Class('truncate text-xs text-muted'), h.Title(preview)], [t('sidebar.slug.preview', { path: preview })]),
          h.p([h.Class('text-xs text-warning')], [freeName ? t('sidebar.slug.renameWarning') : t('sidebar.slug.warning')]),
        ])] };
    }

    case 'CreateSpace': return { title: t('sidebar.createSpace.title'), description: '', primary: dialog.pending ? t('sidebar.createSpace.creating') : t('ui.create'), disabled: dialog.pending || dialog.name.trim() === '',
      body: [h.div([h.Class('flex flex-col gap-3')], [
        input(h, { label: t('sidebar.createSpace.name'), value: dialog.name, disabled: dialog.pending }),
        ...(dialog.error ? [h.p([h.Role('alert'), h.Class('text-sm text-danger')], [dialog.error])] : []),
      ])] };
    case 'ImageStorage': {
      const current = model.spaces?.find(space => space.slug === model.context.space)?.assetMode ?? 'store';

      return { title: t('sidebar.imageStorage.title'), description: t('sidebar.imageStorage.hint'), primary: dialog.pending ? t('sidebar.imageStorage.saving') : t('sidebar.imageStorage.save'), disabled: dialog.pending || dialog.value === current,
        body: [
          h.label([h.Class('mt-3 flex items-center gap-2 text-sm')], [
            h.input([h.Type('checkbox'), h.Attribute('role', 'switch'), h.Checked(dialog.value === 'repo'), h.OnChange(() => Message.PickedTarget({ value: dialog.value === 'repo' ? 'store' : 'repo' }))]),
            t('sidebar.imageStorage.label')]),
          ...(dialog.error ? [h.p([h.Role('alert'), h.Class('mt-3 text-xs text-danger')], [dialog.error])] : []),
        ] };
    }

    case 'Help': return { title: t('help.title'), description: '', primary: '', disabled: false, body: helpBody(h, t, model), footer: () => [] };
    case 'Report': return { title: t('feedback.title'), description: '', primary: dialog.pending ? t('feedback.sending') : t('feedback.send'), disabled: !dialog.message.trim() || dialog.pending,
      body: reportBody(h, t, dialog, model.context.replayAvailable) };
    case 'Settings': return { title: t('settings.title'), description: '', primary: '', disabled: false, body: settingsBody(h, t, dialog, model.context.locale), footer: () => [] };
    case 'Tokens': return { title: t('tokens.title'), description: '', primary: '', disabled: false, body: tokensBody(h, t, model, dialog), footer: () => [] };
    case 'AssistantSettings': return { title: t('assistant.settings.title'), description: '', primary: '', disabled: false, body: assistantBody(h, t, dialog), footer: () => [] };
    // The React dialog titled this one with the fixed word, and so does this: it is the product's name.
    case 'ConfluenceCredentials': return { title: 'Confluence', description: '', primary: '', disabled: false, body: credentialsBody(h, t, dialog), footer: () => [] };
    case 'ConfluenceImport': return { title: t('import.title'), description: '', cancel: t('ui.cancel'), primary: dialog.pending ? t('import.starting') : t('import.start'), disabled: dialog.pending,
      body: staged ? [stageBar(h, t, staged), ...confluenceBody(h, t, model, dialog)] : confluenceBody(h, t, model, dialog), ...(dialog.jobId ? { footer: (closeButton: ReadonlyArray<ChildAttribute>) => confluenceFooter(h, t, dialog, closeButton) } : {}) };
    case 'RenameTag': {
      const state = tagState(dialog.tag, dialog.value);

      return { title: t('tags.rename.title', { tag: dialog.tag }), description: t('tags.rename.hint', { tag: dialog.tag }), primary: dialog.pending ? t('ui.pleaseWait') : t('tags.rename.action'), disabled: !state.valid || state.unchanged || dialog.pending,
        body: [h.div([h.Class('mt-3')], [input(h, { label: t('tags.rename.label'), value: dialog.value, valid: state.valid, messageIsError: true, ...(state.valid ? {} : { message: t('tags.rename.invalid') }) })])] };
    }
  }
};

/** The one open dialog of the sidebar: the kit modal with the fields, the primary action and Cancel. */
/** `staged`: how many fields the agent filled and the person has not kept or reverted yet (spike, malleable UI). */
export const dialogView = (h: H, t: T, model: Model, staged: number | null = null): Html | null => {
  const dialog = model.dialog;
  const content = dialog ? shape(h, t, model, dialog, staged) : null;

  return modal(h, {
    model: model.dialogModel, toParentMessage: message => Message.GotDialog({ message }), isOpen: content !== null,
    title: content?.title ?? '', description: content?.description ?? '', closeLabel: t('ui.close'), body: content?.body ?? [],
    footer: (closeButton: ReadonlyArray<ChildAttribute>) => content?.footer ? content.footer(closeButton) : content ? [
      button(h, { variant: 'ghost', attributes: closeButton }, [content.cancel ?? t('ui.cancel')]),
      button(h, { variant: content.destructive ? 'danger' : 'primary', isDisabled: content.disabled, onClick: Message.SubmittedDialog(), attributes: [msgMark(h, Message.SubmittedDialog())] }, [content.primary]),
    ] : [],
  });
};
