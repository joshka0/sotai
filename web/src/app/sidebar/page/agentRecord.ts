import { Predicate, Match } from 'effect';
// Spike (malleable UI): the page tree's recording, UI undo and guided-tour policies.
import { type RecordPolicy } from '../../fk/agentSurface/log.pure';
import { type TourPolicy } from '../../fk/agentSurface/tour.pure';
import { sidebarPolicy } from './agentPolicy';
import { Message } from './message';
import { type Context, type Model, type SidebarUi } from './model';
import { type TreeResponseValue } from './schemas';
import { update } from './update';
import { locate } from './selectors';
import { confluenceForm } from './updateConfluence';

const scrubContext = (context: Context): Context => ({ ...context,
  memberships: Object.fromEntries(Object.entries(context.memberships).filter(([space]) => space === context.space)),
});

const scrubTree = (tree: Model['tree'], space: string): Model['tree'] => {
  const nodes = (items: NonNullable<Model['tree']>['tree']): NonNullable<Model['tree']>['tree'] =>
    items.filter(node => node.space === space).map(node => ({ ...node, children: nodes(node.children) }));

  if (!tree) return null;
  const { home, ...rest } = tree;

  const homeNode = home?.space === space ? { home: { ...home, children: nodes(home.children) } } : {};

  return { ...rest, tree: nodes(tree.tree), ...homeNode };
};

const pageIds = (tree: Model['shown']): Set<string> => {
  const ids = new Set<string>();
  const walk = (nodes: TreeResponseValue['tree']) => { for (const node of nodes) { ids.add(node.id); walk(node.children); } };

  if (tree) { walk(tree.tree);

 if (tree.home) walk([tree.home]); }

  return ids;
};

const scrubModel = (model: Model): Model => {
  const space = model.context.space;
  const tree = scrubTree(model.tree, space);
  const shown = scrubTree(model.shown, space);
  const ids = pageIds(shown ?? tree);

  const starredPages = Object.fromEntries(Object.entries(model.starredPages).filter(([id, page]) =>
    Predicate.isTagged(page, 'Ready') ? page.space === space : ids.has(id)));

  return { ...model, context: scrubContext(model.context), dialog: null, pick: null,
    tree, shown, localPages: model.localPages.filter(page => page.space === space),
    stored: model.stored?.space === space ? model.stored : null,
    reveal: model.reveal?.space === space ? model.reveal : null,
    spaces: model.spaces?.filter(entry => entry.slug === space) ?? null,
    starredPages,
    stars: model.stars ? { ...model.stars, spaces: model.stars.spaces.filter(entry => entry === space),
      pages: model.stars.pages.filter(id => ids.has(id) || Object.hasOwn(starredPages, id)) } : null,
    changes: model.changes?.filter(change => change.space === space) ?? null,
  };
};

// Only these extra control tags may be marked as a person's action. Payload retention is a separate allow-list.
const personControls = [
  'ChoseStage', 'OpenedPage', 'RowContextMenu', 'RowActionClicked', 'ChangedSpaceSearch', 'PickedUpload', 'PickedReplacement',
  'DragStarted', 'DragOver', 'DragLeft', 'DragEnded', 'Dropped', 'ChangesHovered', 'ClosedDialog',
  'ChangedValue', 'PickedTarget', 'PickedCopySpace', 'ToggledInclude', 'SubmittedDialog',
  'PickedImportTarget', 'PickedImportFolder', 'PickedInput', 'DroppedInput', 'InputDragged', 'RetriedPublish',
  'ChangedPublishField', 'ToggledPublishFlag', 'PickedPrimaryHost', 'AskedVisibility', 'CancelledVisibility',
  'ConfirmedVisibility', 'SavedPublishRequested', 'CopiedUrl', 'TypedKey', 'AskedRemoveKey', 'CancelledRemoveKey',
  'ConfirmedRemoveKey', 'OpenedHelp', 'OpenedReport', 'EditedReport', 'OpenedScreenshotPicker', 'RemovedScreenshot',
  'ToggledReplay', 'ToggledReplayInfo', 'EditedName', 'CommittedName', 'RevertedName', 'EditedUsername',
  'CommittedUsername', 'RevertedUsername', 'ChoseTheme', 'ChoseWidth', 'ChoseLanguage', 'OpenedSharedLinks',
  'RequestedMicrosoftLink', 'OpenedCreateToken', 'CancelledCreateToken', 'EditedTokenName', 'ToggledTokenScope',
  'SubmittedToken', 'DismissedReveal', 'PickedMcpTab', 'CopyRequested', 'AskedConfirm', 'CancelledConfirm',
  'ConfirmedConfirm', 'TypedAssistantKey', 'SubmittedAssistantKey', 'RequestedKeyCheck', 'ChoseAssistantModel',
  'EditedConfluenceField', 'TypedConfluenceToken', 'PickedAuthKind', 'ToggledConfluenceFlag', 'UsedManualCredential',
  'PickedConfluenceTarget', 'PickedConfluenceSpace', 'PickedConfluencePath', 'SubmittedConfluenceImport',
  'OpenedImportedSpace', 'OpenedTaskBoard', 'OpenedNewPage', 'OpenedPublish', 'OpenedNewBase', 'OpenedSaveBase',
  'EditedPageName', 'ChosePageKind', 'ChosePagePlace', 'ToggledPageFold', 'OpenedExistingPage', 'EditedBaseField',
  'ToggledBasePicker', 'PickedBaseDir', 'ChoseBaseScope',
];

export const sidebarRecordPolicy: RecordPolicy<Model, Message> = {
  screen: 'sidebar', scrubModel,
  scrubMessage: (message, model) => {
    if (Predicate.isTagged(message, 'RestoredForm') || Predicate.isTagged(message, 'EditedConfluenceField')
      || Predicate.isTagged(message, 'PickedAuthKind') || Predicate.isTagged(message, 'ToggledConfluenceFlag')
      || Predicate.isTagged(message, 'PickedConfluenceTarget') || Predicate.isTagged(message, 'PickedConfluenceSpace')
      || Predicate.isTagged(message, 'PickedConfluencePath')) return null;

    if (Predicate.isTagged(message, 'TypedConfluenceToken')) return message;

    if (Object.hasOwn(sidebarPolicy.exposures, message._tag)) return message;

    return Match.value(message).pipe(
    Match.tag('RowActionClicked', 'RowContextMenu', (message) => model && locate(model, message.id)?.node.space === model.context.space ? message : null),
    Match.tag('OpenedPage', (message) => model && message.space === model.context.space
        && locate(model, message.id)?.node.space === model.context.space ? message : null),
    Match.tag('SubmittedDialog', 'ClosedDialog', 'RestoredUi', (message) => message),
    Match.tag('Synced', (message) => ({ ...message, context: scrubContext(message.context) })),
    Match.tag('GotTree', (message) => model && message.space === model.context.space
        ? { ...message, tree: scrubTree(message.tree, model.context.space) } : null),
    Match.tag('GotStars', (message) => model ? { ...message, stars: scrubModel({ ...model, stars: message.stars }).stars } : null),
    Match.tag('GotTags', (message) => model ? message : null),
    Match.tag('GotLocalPages', (message) => model ? { ...message, pages: message.pages.filter(page => page.space === model.context.space) } : null),
    Match.tag('LoadedStored', (message) => model && message.stored.space === model.context.space ? message : null),
    Match.tag('GotReveal', (message) => model && (message.reveal === null || message.reveal.space === model.context.space) ? message : null),
    Match.orElse((_message) => null),
  );
  },
  personTags: new Set([...Object.keys(sidebarPolicy.exposures), ...personControls]),
};

export const sidebarUi = (model: Model): SidebarUi => ({
  space: model.context.space, expanded: model.stored?.expanded ?? [], tagsOpen: model.stored?.tagsOpen ?? false,
  tagsExpanded: model.stored?.tagsExpanded ?? [], agentOpen: model.stored?.agentOpen ?? false,
  agentExpanded: model.stored?.agentExpanded ?? [], popup: model.popup, layout: model.layout, layoutEditor: model.layoutEditor,
  theme: model.browser?.theme ?? null, width: model.browser?.width ?? null,
});

export const sidebarTourPolicy = (): TourPolicy<Model, Message> => ({
  surface: sidebarPolicy,
  personSteps: {
    SubmittedConfluenceImport: {
      variant: Message.SubmittedConfluenceImport, description: 'The person starts the Confluence import after checking its fields.',
      offered: model => confluenceForm(model) ? null : 'no editable Confluence import form is open',
    },
    SubmittedDialog: {
      variant: Message.SubmittedDialog, description: 'The person confirms the open dialog.',
      offered: model => !model.dialog ? 'no dialog is open'
        : 'pending' in model.dialog && model.dialog.pending ? 'the dialog is pending' : null,
    },
  },
  typing: { EditedRename: message => Predicate.isTagged(message, 'EditedRename') ? message.draft : '' },
  step: (model, message) => update(model, message).model,
});
