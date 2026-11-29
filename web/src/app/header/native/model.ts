import * as Dialog from '@foldkit/ui/dialog';
import { Schema } from 'effect';
import { LocalPage } from '../../sidebar/page/schemas';
import { Actions, ActionsTarget, initActions } from './actionsModel';
import { Icon, IconTarget, initIcon } from './iconModel';
import { Bell, initBell } from './notificationsModel';
import { initTimer, Timer, TimerTarget } from './timerModel';

export const Context = Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number, locale: Schema.String, viewer: Schema.Struct({ subject: Schema.String, isAdmin: Schema.Boolean }), timer: Schema.NullOr(TimerTarget), icon: Schema.NullOr(IconTarget), actions: Schema.NullOr(ActionsTarget) });

export type Context = typeof Context.Type;

/** What the header's native controls show. Each control owns its own part of the model. */
export const Model = Schema.Struct({
  context: Context,
  connectivity: Schema.Struct({
    state: Schema.Literals(['online', 'degraded', 'offline']),
    running: Schema.Boolean,
    locals: Schema.mutable(Schema.Array(LocalPage)),
    dirty: Schema.Number,
    refused: Schema.Number,
    open: Schema.Boolean,
  }),
  retained: Schema.Struct({ foreign: Schema.Number, unowned: Schema.Number, legacy: Schema.Number, unavailable: Schema.Boolean }),
  bell: Bell,
  timer: Timer,
  icon: Icon,
  actions: Actions,
  /** The one modal of the header: the history of the page, and its access. */
  dialog: Dialog.Model,
});

export type Model = typeof Model.Type;

export const HeaderUiPatch = Schema.Struct({
  bellOpen: Schema.optional(Schema.Boolean), timerOpen: Schema.optional(Schema.Boolean),
  iconOpen: Schema.optional(Schema.Boolean), connectivityOpen: Schema.optional(Schema.Boolean),
  iconQuery: Schema.optional(Schema.String), customMinutes: Schema.optional(Schema.String), customSeconds: Schema.optional(Schema.String),
});

export const headerScope = (model: Model): string =>
  model.context.timer?.space ?? model.context.icon?.space ?? model.context.actions?.space ?? '';

export const init = (context: Context): Model => ({
  retained: { foreign: 0, unowned: 0, legacy: 0, unavailable: false },
  context, connectivity: { state: 'online', running: false, locals: [], dirty: 0, refused: 0, open: false }, bell: initBell, timer: initTimer, icon: initIcon, actions: initActions,
  dialog: Dialog.init({ id: `header-dialog-${context.lifetime}`, focusSelector: '[autofocus]' }),
});
