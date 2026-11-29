import * as Dialog from '@foldkit/ui/dialog';
import { Schema } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { Context, HeaderUiPatch, Model } from './model';
import { LocalPage } from '../../sidebar/page/schemas';
import { Notification, NotificationList } from './schemas';
import { TimerData } from './timerModel';
import { actionMessages } from './actionsMessage';
import { exportMessages } from './exportMessage';
import { shareMessages } from './shareMessage';
import { historyMessages } from './historyMessage';
import { accessMessages } from './accessMessage';

export const Message = defineMessageUnion({
  RestoredUi: { space: Schema.String, patch: HeaderUiPatch },
  Synced: { context: Context },
  GotRetainedWork: { retained: Model.fields.retained },
  GotConnectivity: { state: Model.fields.connectivity.fields.state, running: Schema.Boolean, locals: Schema.mutable(Schema.Array(LocalPage)), dirty: Schema.Number, refused: Schema.Number },
  ToggledConnectivity: {},
  ClosedConnectivity: { restoreFocus: Schema.Boolean },
  SyncRequested: {},
  RetryRequested: { id: Schema.String },
  OpenedPage: { space: Schema.String, id: Schema.String },
  GotNotifications: { list: Schema.NullOr(NotificationList) },
  BellToggled: {},
  BellClosed: { restoreFocus: Schema.Boolean },
  NotificationsRefreshed: { opening: Schema.Number, ok: Schema.Boolean },
  MarkedRead: {},
  MoreRequested: {},
  LoadedMore: { generation: Schema.Number, items: Schema.mutable(Schema.Array(Notification)), cursor: Schema.NullOr(Schema.String) },
  LoadMoreFailed: { generation: Schema.Number, text: Schema.String },
  ChangedRole: { id: Schema.String, role: Schema.String },
  Decision: { id: Schema.String, requestId: Schema.String, approve: Schema.Boolean },
  Decided: { id: Schema.String, text: Schema.NullOr(Schema.String) },
  OpenedNotification: { space: Schema.String, pageId: Schema.String, threadId: Schema.NullOr(Schema.String) },
  GotTimer: { data: Schema.NullOr(TimerData), now: Schema.Number },
  TimerBeat: { sequence: Schema.Number, now: Schema.Number },
  TimerToggled: {},
  TimerClosed: { restoreFocus: Schema.Boolean },
  ChangedCustom: { field: Schema.Literals(['minutes', 'seconds']), value: Schema.String },
  PickedPreset: { minutes: Schema.Number },
  StartedCustom: {},
  TimerAction: { action: Schema.Literals(['pause', 'resume', 'add', 'reset']) },
  TimerActed: {},
  TimerChimed: {},
  FlashEnded: { sequence: Schema.Number },
  ToggledMuted: {},
  EnabledSound: {},
  AudioChanged: { muted: Schema.Boolean },
  AudioLockChanged: { locked: Schema.Boolean },
  IconToggled: {},
  IconClosed: { restoreFocus: Schema.Boolean },
  IconQuery: { value: Schema.String },
  IconCustom: { value: Schema.String },
  IconCustomSubmitted: {},
  IconPicked: { emoji: Schema.String },
  IconCleared: {},
  FavoritesLoaded: { emojis: Schema.NullOr(Schema.Array(Schema.String)) },
  FavoriteToggled: { emoji: Schema.String },
  IconSaved: { pageId: Schema.String, text: Schema.NullOr(Schema.String) },
  EffectFinished: {},
  ...actionMessages,
  ...exportMessages,
  ...shareMessages,
  ...historyMessages,
  ...accessMessages,
  GotDialog: { message: Dialog.Message },
});

export type Message = typeof Message.Type;
