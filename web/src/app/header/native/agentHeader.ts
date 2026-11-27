import { Predicate, Match } from 'effect';
// Spike (malleable UI): header policy (ADR 0049, STATUS.md J13).
// MarkedRead is a command reply; opening the bell marks read. Access decisions stay with the person.
import { type HostConfig } from '../../fk/agentSurface/host.pure';
import { type Exposure, type Policy } from '../../fk/agentSurface/surface.pure';
import { type RecordPolicy } from '../../fk/agentSurface/log.pure';
import { EMOJI_CATEGORIES, filterEmoji } from '../../../emoji/names';
import { seedFavorites } from '../../../emoji/favorites';
import { TIMER_PRESET_MINUTES, phaseOf } from '../../timer/timerMath';
import { Message } from './message';
import { headerScope, init, type Model } from './model';
import { liveTimer } from './timerUpdate';
import { shownIcon } from './iconUpdate';
import { update } from './update';

export type HeaderUi = Readonly<{
  bellOpen: boolean; timerOpen: boolean; iconOpen: boolean; connectivityOpen: boolean;
  iconQuery: string; customMinutes: string; customSeconds: string;
}>;

const ui = (model: Model): HeaderUi => ({
  bellOpen: model.bell.open, timerOpen: model.timer.open, iconOpen: model.icon.open,
  connectivityOpen: model.connectivity.open, iconQuery: model.icon.query,
  customMinutes: model.timer.customMinutes, customSeconds: model.timer.customSeconds,
});

const timerVisible = (model: Model): boolean => !!model.context.timer && !!model.timer.data
  && (!!liveTimer(model.timer) || model.timer.data.canControl);

const connectivityVisible = (model: Model): boolean => model.connectivity.state !== 'online'
  || model.connectivity.running || model.connectivity.locals.length + model.connectivity.dirty > 0
  || model.retained.foreign + model.retained.unowned + model.retained.legacy > 0 || model.retained.unavailable;

const iconOpen = (model: Model): string | null => model.context.icon && model.icon.open ? null : 'the icon picker is not open';

const timerOpen = (model: Model): string | null => timerVisible(model) && model.timer.open ? null : 'the timer panel is not open';

const timerAllowed = (model: Model): boolean => model.timer.data?.canControl !== false;

const startOffered = (model: Model): string | null => timerOpen(model)
  ?? (!model.timer.data?.canControl || liveTimer(model.timer) || model.timer.acting ? 'the timer start controls are not available' : null);

const emojiChoices = (model: Model): ReadonlyArray<string> => [...new Set([
  ...filterEmoji(model.icon.query, model.icon.favorites ?? seedFavorites(undefined)),
  ...EMOJI_CATEGORIES.flatMap(category => filterEmoji(model.icon.query, category.emojis)),
])];

type E = Exposure<Model, Message>;

const expose = (variant: E['variant'], description: string, offered?: E['offered'], allowed?: E['allowed']): E =>
  ({ variant, description, offered, allowed });

const exposures = {
  BellToggled: expose(Message.BellToggled, 'Open or close notifications. Opening refreshes the list and marks notifications read.'),
  BellClosed: expose(Message.BellClosed, 'Close notifications; restoreFocus chooses whether to focus the bell.', model => model.bell.open ? null : 'notifications are closed'),
  TimerToggled: expose(Message.TimerToggled, 'Open or close the timer panel.', model => timerVisible(model) ? null : 'the timer control is not shown'),
  TimerClosed: expose(Message.TimerClosed, 'Close the timer panel; restoreFocus chooses whether to focus its button.', timerOpen),
  ChangedCustom: expose(Message.ChangedCustom, 'Edit minutes or seconds in the timer start form.', startOffered, timerAllowed),
  PickedPreset: expose(Message.PickedPreset, 'Start a timer with one of the minutes presets in the view.', (model, message) => startOffered(model)
    ?? (Predicate.isTagged(message, 'PickedPreset') && TIMER_PRESET_MINUTES.some(minutes => minutes === message.minutes) ? null : 'choose a shown preset'), timerAllowed),
  StartedCustom: expose(Message.StartedCustom, 'Start the custom timer. Invalid fields show the same error as a form submit.', startOffered, timerAllowed),
  TimerAction: expose(Message.TimerAction, 'Use a shown timer control: pause, resume, add a minute, or reset.', (model, message) => {
    const unavailable = timerOpen(model);

    if (unavailable) return unavailable;
    const live = liveTimer(model.timer);

    if (!live || model.timer.acting || !model.timer.data?.canControl) return 'timer controls are not available';
    const phase = phaseOf(live, model.timer.now, model.timer.data.offsetMs);

    return Predicate.isTagged(message, 'TimerAction') && (message.action === 'add' || message.action === 'reset'
      || message.action === 'pause' && phase === 'running' || message.action === 'resume' && phase === 'paused') ? null : 'that timer action is not shown';
  }, timerAllowed),
  IconToggled: expose(Message.IconToggled, 'Open or close the page icon picker.', model => model.context.icon ? null : 'there is no page icon control'),
  IconClosed: expose(Message.IconClosed, 'Close the icon picker; restoreFocus chooses whether to focus its button.', iconOpen),
  IconQuery: expose(Message.IconQuery, 'Search the open emoji picker.', iconOpen),
  IconPicked: expose(Message.IconPicked, 'Save an emoji from the choices in the open picker.', (model, message) => iconOpen(model)
    ?? (Predicate.isTagged(message, 'IconPicked') && emojiChoices(model).includes(message.emoji) ? null : 'that emoji is not shown')),
  IconCleared: expose(Message.IconCleared, 'Remove the page icon.', model => iconOpen(model) ?? (shownIcon(model) ? null : 'the page has no icon')),
  FavoriteToggled: expose(Message.FavoriteToggled, 'Star or unstar an emoji from the choices in the open picker.', (model, message) => iconOpen(model)
    ?? (Predicate.isTagged(message, 'FavoriteToggled') && emojiChoices(model).includes(message.emoji) ? null : 'that emoji is not shown')),
  ToggledConnectivity: expose(Message.ToggledConnectivity, 'Open or close the connection status panel.', model => connectivityVisible(model) ? null : 'the connection status control is not shown'),
  ClosedConnectivity: expose(Message.ClosedConnectivity, 'Close connection status; restoreFocus chooses whether to focus its button.', model => connectivityVisible(model) && model.connectivity.open ? null : 'connection status is closed'),
} satisfies Readonly<Record<string, E>>;

const LOCAL_EFFECTS = new Set([
  'HeaderFocusControl', 'HeaderUnlockAudio', 'HeaderWaitBeat', 'HeaderWaitFlash', 'HeaderPlayTimeUp', 'HeaderSetMute', 'HeaderArmAudio', 'HeaderLoadFavorites',
]);

const effects = (model: Model, message: Message): ReadonlyArray<string> =>
  (update(model, message).commands ?? []).map(command => command.name).filter(name => !LOCAL_EFFECTS.has(name));

const notifications = (model: Model) => {
  if (!model.bell.open) return [];
  const space = headerScope(model);

  const notifications2 = model.bell.list?.items ?? [];

  const moreNotifications = model.bell.more?.items ?? [];

  return [...notifications2, ...moreNotifications].flatMap(item => {
    if (model.bell.fresh && item.comment?.space === space) return [{ id: item.id, kind: item.kind, space, title: item.comment.pageTitle, read: item.readAt !== null }];

    if (model.bell.fresh && item.task?.space === space) return [{ id: item.id, kind: item.kind, space, title: item.task.pageTitle, read: item.readAt !== null }];

    if (item.accessRequest?.space === space) return [{ id: item.id, kind: item.kind, space, title: item.accessRequest.spaceName, read: item.readAt !== null }];

    return [];
  });
};

/** Person controls outside this milestone; payloads stay out of recordings and agent tools. */
export const HEADER_PERSON_ONLY = [
  'Decision', 'ChangedRole', 'MoreRequested', 'OpenedNotification', 'IconCustom', 'IconCustomSubmitted',
  'ToggledMuted', 'EnabledSound', 'SyncRequested', 'RetryRequested', 'OpenedPage',
  'StarToggled', 'MoreToggled', 'MoreClosed', 'FormRequested', 'ReplaceRequested', 'FileChosen',
  'ExportToggled', 'ExportClosed', 'ExportChildren', 'ExportView', 'ExportRequested',
  'ShareToggled', 'ShareClosed', 'ShareMarkdown', 'ShareExpiry', 'ShareCreateRequested', 'ShareCopyRequested',
  'ShareRevokeAsked', 'ShareRevokeCancelled', 'ShareRevokeConfirmed',
  'HistoryOpened', 'HistoryRetried', 'HistoryPicked', 'DiffToggled', 'RestoreAsked', 'RestoreCancelled', 'RestoreConfirmed',
  'AccessOpened', 'AccessQuery', 'AccessPersonActive', 'AccessPicked', 'AccessRole', 'AccessSubmitted', 'AccessRoleChanged',
  'AccessRemoved', 'AccessRestricted', 'AccessShowAll', 'AccessHistoryToggled', 'AccessHistoryShowAll',
  'InviteClosed', 'InviteFormOpened', 'InviteFormCancelled', 'InviteRole', 'InviteDays', 'InviteEmail', 'InviteSubmitted',
  'InviteDismissed', 'InviteCopyRequested', 'InviteRevokeAsked', 'InviteRevokeCancelled', 'InviteRevokeConfirmed', 'GotDialog',
] as const;

export const headerPolicy: Policy<Model, Message> = {
  screen: 'header', exposures, effects,
  view: model => ({ screen: 'header', space: headerScope(model), popups: {
    bell: model.bell.open, timer: timerVisible(model) && model.timer.open,
    icon: !!model.context.icon && model.icon.open, connectivity: connectivityVisible(model) && model.connectivity.open,
  }, icon: model.context.icon ? { value: shownIcon(model), query: model.icon.query,
    choices: model.icon.open ? emojiChoices(model) : [], favorites: model.icon.favorites ?? seedFavorites(undefined) } : null,
  timer: timerVisible(model) ? { state: liveTimer(model.timer), now: model.timer.now,
    canControl: model.timer.data?.canControl ?? false, acting: model.timer.acting,
    presets: TIMER_PRESET_MINUTES, customMinutes: model.timer.customMinutes, customSeconds: model.timer.customSeconds } : null,
  connectivity: { visible: connectivityVisible(model), state: model.connectivity.state }, notifications: notifications(model) }),
};

/** Keyframes use a constructed empty header, then copy only named UI and current-space state. */
export const headerRecordPolicy: RecordPolicy<Model, Message> = {
  screen: 'header',
  scrubModel: model => {
    const space = headerScope(model);

    const clean = init({ ...model.context, actions: null,
      timer: model.context.timer?.space === space ? model.context.timer : null,
      icon: model.context.icon?.space === space ? model.context.icon : null });

    return { ...clean,
      connectivity: { ...clean.connectivity, state: model.connectivity.state, running: model.connectivity.running, open: model.connectivity.open },
      bell: { ...clean.bell, open: model.bell.open },
      icon: { ...clean.icon, open: model.icon.open, query: model.icon.query, favorites: model.icon.favorites, pending: model.icon.pending },
      timer: { ...model.timer, data: model.timer.data ? { ...model.timer.data,
        timer: model.timer.data.timer ? { ...model.timer.data.timer, startedByName: '' } : null } : null },
    };
  },
  scrubMessage: message => {
    if (Object.hasOwn(exposures, message._tag)) return message;

    return Match.value(message).pipe(
    Match.tag('RestoredUi', 'TimerActed', 'MarkedRead', 'AudioChanged', 'AudioLockChanged', (message) => message),
    Match.orElse((_message) => null),
  );
  },
  personTags: new Set([...Object.keys(exposures), ...HEADER_PERSON_ONLY]),
};

export const headerHostConfig = (): HostConfig<Model, Message, HeaderUi> => ({
  surface: headerPolicy, record: headerRecordPolicy,
  tour: { surface: headerPolicy, personSteps: {},
    typing: { IconQuery: message => Predicate.isTagged(message, 'IconQuery') ? message.value : '',
      ChangedCustom: message => Predicate.isTagged(message, 'ChangedCustom') ? message.value : '' },
    step: (model, message) => update(model, message).model },
  ui, restore: (model, patch) => Message.RestoredUi({ space: headerScope(model), patch }), scope: headerScope,
  // A page icon change is a server step with an inverse: put back the icon it replaced, guarded by the icon it set.
  // The icon save does not need the picker open, so the inverse does not depend on what the picker shows.
  inverseOf: (before, message) => {
    const target = before.context.icon;
    const next = savedIcon(before, message);

    if (!target || next === undefined) return null;
    const prev = shownIcon(before);
    const key = iconFact(target.pageId);

    return {
      undo: prev === null ? Message.IconCleared() : Message.IconPicked({ emoji: prev }),
      redo: next === null ? Message.IconCleared() : Message.IconPicked({ emoji: next }),
      before: { [key]: prev }, after: { [key]: next },
    };
  },
  serverFact: (model, key) => model.context.icon && key === iconFact(model.context.icon.pageId) ? shownIcon(model) : null,
});

/** The icon a message saves: an emoji, null for Remove icon, or undefined for a message that saves none. */
const savedIcon = (model: Model, message: Message): string | null | undefined =>
  Match.value(message).pipe(
    Match.tag('IconPicked', picked => picked.emoji),
    Match.tag('IconCleared', () => null),
    Match.tag('IconCustomSubmitted', () => model.icon.custom.trim() || undefined),
    Match.orElse(() => undefined),
  );

/** The server fact of a page's icon: `icon:<pageId>`, the icon shown (null for none). */
const iconFact = (pageId: string): string => `icon:${pageId}`;
