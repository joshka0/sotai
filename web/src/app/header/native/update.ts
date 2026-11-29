import { type Command } from 'foldkit';
import { type TrashEffects } from '../../fk/uiEffects';
import { type QueryStore } from '../../sidebar/page/store';
import { FocusControl, RequestSync, RetryPage } from './command';
import { Message } from './message';
import { headerScope, init, type Model } from './model';
import { initTimer } from './timerModel';
import { initIcon } from './iconModel';
import { bellUpdate } from './notificationsUpdate';
import { timerUpdate } from './timerUpdate';
import { iconUpdate } from './iconUpdate';
import { initActions } from './actionsModel';
import { actionsUpdate } from './actionsUpdate';
import { exportUpdate } from './exportUpdate';
import { shareUpdate } from './shareUpdate';
import { historyUpdate } from './historyUpdate';
import { accessUpdate } from './accessUpdate';
import { inviteUpdate } from './inviteUpdate';
import { closeDialog, gotDialog } from './dialogs';

export { init };

export type Commands = ReadonlyArray<Command.Command<Message, never, QueryStore | TrashEffects>>;

export type Out = Readonly<{ _tag: 'Navigate'; url: string; threadId?: string }>;

export type Result = Readonly<{ model: Model; commands?: Commands; outs?: ReadonlyArray<Out> }>;

export const CONNECTIVITY_TRIGGER = 'header-connectivity-trigger';

/** Pages and edits the server has not seen. */
export const pendingOf = (model: Model): number => model.connectivity.locals.length + model.connectivity.dirty;

/** A new target starts the timer over: its panel closes and its notices and pulse go. */
const syncedContext = (model: Model, context: Model['context']): Result => {
  const same = JSON.stringify(context.timer) === JSON.stringify(model.context.timer);
  const page = JSON.stringify(context.icon) === JSON.stringify(model.context.icon);
  // A new page starts its actions over: no panel, dialog or typed value of the old page stays.
  const newPage = context.actions?.pageId !== model.context.actions?.pageId;

  const next: Model = { ...model, context, actions: newPage ? { ...initActions, stars: model.actions.stars } : model.actions, icon: page ? model.icon : { ...initIcon, favorites: model.icon.favorites },
    timer: same ? model.timer : { ...initTimer, muted: model.timer.muted, audioLocked: model.timer.audioLocked, now: model.timer.now, beat: model.timer.beat + 1 } };

  // An open dialog of the old page would stay as an empty modal: it closes with the page.
  return newPage && next.dialog.isOpen ? closeDialog(next) : { model: next };
};

export const update = (model: Model, message: Message): Result => {
  const state = model.connectivity;

  switch (message._tag) {
    case 'RestoredUi': {
      if (message.space !== headerScope(model)) return { model };
      const patch = message.patch;

      return { model: { ...model,
        bell: { ...model.bell, open: patch.bellOpen ?? model.bell.open },
        timer: { ...model.timer, open: patch.timerOpen ?? model.timer.open,
          customMinutes: patch.customMinutes ?? model.timer.customMinutes, customSeconds: patch.customSeconds ?? model.timer.customSeconds },
        icon: { ...model.icon, open: patch.iconOpen ?? model.icon.open, query: patch.iconQuery ?? model.icon.query },
        connectivity: { ...state, open: patch.connectivityOpen ?? state.open },
      } };
    }

    case 'GotRetainedWork': return { model: { ...model, retained: message.retained } };
    case 'Synced': return JSON.stringify(message.context) === JSON.stringify(model.context) ? { model } : syncedContext(model, message.context);
    case 'GotConnectivity': {
      const next = { ...state, state: message.state, running: message.running, locals: message.locals, dirty: message.dirty, refused: message.refused };
      // The pill leaves when everything is settled: its panel goes with it.
      const idle = model.retained.foreign + model.retained.unowned + model.retained.legacy === 0 && !model.retained.unavailable && message.state === 'online' && message.locals.length + message.dirty === 0 && !message.running;

      return { model: { ...model, connectivity: { ...next, open: idle ? false : state.open } } };
    }

    case 'ToggledConnectivity': return { model: { ...model, connectivity: { ...state, open: !state.open } } };
    case 'ClosedConnectivity': return state.open
      ? { model: { ...model, connectivity: { ...state, open: false } }, commands: message.restoreFocus ? [FocusControl({ id: CONNECTIVITY_TRIGGER })] : [] } : { model };
    case 'SyncRequested': return state.state === 'offline' || state.running ? { model } : { model, commands: [RequestSync()] };
    case 'RetryRequested': return { model, commands: [RetryPage({ id: message.id })] };
    case 'OpenedPage': return { model: { ...model, connectivity: { ...state, open: false } }, outs: [{ _tag: 'Navigate', url: `/s/${message.space}/p/${message.id}` }] };
    case 'EffectFinished': return { model };
    case 'GotDialog': return gotDialog(model, message.message);
    default: return bellUpdate(model, message) ?? timerUpdate(model, message) ?? iconUpdate(model, message) ?? actionsUpdate(model, message) ?? exportUpdate(model, message) ?? shareUpdate(model, message) ?? historyUpdate(model, message) ?? accessUpdate(model, message) ?? inviteUpdate(model, message) ?? { model };
  }
};
