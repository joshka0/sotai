import * as Dialog from '@foldkit/ui/dialog';
import { LoadStored } from './command';
import { ClearTokenReveal } from './tokensCommand';
import { ReadMicrosoftLinkReturn } from './microsoftLinkCommand';
import { type Context, type Model } from './model';
import { defaultLayout } from './layout.pure';
import { LoadLayout } from './layoutCommand';
import { type Result } from './types';

export const init = (context: Context): Result => ({
  model: {
    context, stored: null, tree: null, treeStatus: 'loading', localPages: [], shown: null, reveal: null,
    spaces: null, guestEntries: null, assistantAccess: false, stars: null, starredPages: {}, tags: null, changes: null, templates: [], templatesFromEndpoint: null,
    popup: null, spaceSearch: '', rename: null, pick: null, reordering: false, duplicating: false, replacing: false, undoing: false,
    changesSequence: 0, drag: null, drop: null, springSequence: 0, dialog: null,
    dialogModel: Dialog.init({ id: `sidebar-dialog-${context.lifetime}`, focusSelector: '[autofocus]' }),
    layout: defaultLayout(), layoutEditor: false, browser: null,
  },
  // A sidebar that starts again (a new session, a new shell) holds no new token of an earlier one.
  commands: [LoadStored({ space: context.space }), LoadLayout({ subject: context.subject }), ClearTokenReveal(), ReadMicrosoftLinkReturn()],
});

/** The space changed under the sidebar: what belongs to the old space goes, the shared lists stay. */
export const resetForSpace = (model: Model, context: Context): Result => ({
  model: {
    ...model, context, stored: null, tree: null, treeStatus: 'loading', shown: null, guestEntries: null, tags: null, changes: null, templates: [], templatesFromEndpoint: null,
    popup: null, spaceSearch: '', rename: null, pick: null, drag: null, drop: null, springSequence: model.springSequence + 1, dialog: null,
    reordering: false, duplicating: false, replacing: false, undoing: false,
  },
  commands: [LoadStored({ space: context.space }), ...(model.dialog?._tag === 'Tokens' ? [ClearTokenReveal()] : [])],
});
