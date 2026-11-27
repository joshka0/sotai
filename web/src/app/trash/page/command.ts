import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import i18next from 'i18next';
import { ApiError } from '../../api';
import { WriteOutcomeUnknownError } from '../../api-transport';
import { apiErrorText } from '../../errorText';
import { TrashApi, TrashFilters, TrashItem, TrashRestore, TrashRequestFailed } from '../../fk/api/trash';
import { NavigationEffect, TrashEffects, type ToastNotice } from '../../fk/uiEffects';
import { Message } from './message';

const toast = (notice: ToastNotice) => Effect.flatMap(TrashEffects, service => service.toast(notice));

const denied = (error: unknown): boolean => error instanceof TrashRequestFailed &&
  error.cause instanceof ApiError && (error.cause.status === 401 || error.cause.status === 403);

const errorText = (locale: string, error: unknown, fallback: string): string => {
  const t = i18next.getFixedT(locale, 'app');
  const translate = (key: string, values?: Record<string, unknown>) => String(t(key, values));

  return apiErrorText(translate, error instanceof TrashRequestFailed ? error.cause : error, fallback);
};

export const LoadList = Command.define('LoadTrash', {
  args: { filters: TrashFilters, generation: Schema.Number },
  messages: [Message.LoadedList, Message.FailedList],
  execute: ({ filters, generation }) => Effect.gen(function* () {
    const api = yield* TrashApi;
    const data = yield* api.list(filters);

    return Message.LoadedList({ generation, data });
  }).pipe(Effect.catch(error => Effect.succeed(Message.FailedList({ generation, denied: denied(error) })))),
});

export const LoadSettings = Command.define('LoadTrashSettings', {
  args: { generation: Schema.Number },
  messages: [Message.LoadedSettings, Message.FailedSettings],
  execute: ({ generation }) => Effect.gen(function* () {
    const api = yield* TrashApi;
    const settings = yield* api.settings();

    return Message.LoadedSettings({ generation, ...settings });
  }).pipe(Effect.catch(() => Effect.succeed(Message.FailedSettings({ generation })))),
});

export const RestoreItem = Command.define('RestoreTrashItem', {
  args: { item: TrashItem, locale: Schema.String },
  messages: [Message.Restored, Message.FailedRestore],
  execute: ({ item, locale }) => Effect.gen(function* () {
    const api = yield* TrashApi;
    const result = yield* api.restore(item.id);

    return Message.Restored({ item, result });
  }).pipe(Effect.catch(error => Effect.succeed(Message.FailedRestore({
    text: errorText(locale, error, 'trash.restoreFailed'), denied: denied(error),
  })))),
});

export const PurgeItem = Command.define('PurgeTrashItem', {
  args: { id: Schema.String, locale: Schema.String },
  messages: [Message.Purged, Message.FailedPurge],
  execute: ({ id, locale }) => Effect.gen(function* () {
    const api = yield* TrashApi;
    yield* api.purge(id);

    return Message.Purged();
  }).pipe(Effect.catch(error => Effect.succeed(Message.FailedPurge({
    text: errorText(locale, error, 'trash.deleteFailed'), denied: denied(error),
  })))),
});

export const EmptyTrash = Command.define('EmptyTrash', {
  args: { space: Schema.String, locale: Schema.String },
  messages: [Message.Emptied, Message.FailedEmpty, Message.EmptyOutcomeUnknown],
  execute: ({ space, locale }) => Effect.gen(function* () {
    const api = yield* TrashApi;
    const result = yield* api.empty(space);

    return Message.Emptied(result);
  }).pipe(Effect.catch(error => {
    const unknown = error instanceof TrashRequestFailed && error.cause instanceof WriteOutcomeUnknownError;

    return Effect.succeed(unknown
      ? Message.EmptyOutcomeUnknown({ text: String(i18next.getFixedT(locale, 'app')('trash.emptyOutcomeUnknown')) })
      : Message.FailedEmpty({ text: errorText(locale, error, 'trash.deleteFailed'), denied: denied(error) }));
  })),
});

export const SaveRetention = Command.define('SaveTrashRetention', {
  args: { retentionDays: Schema.NullOr(Schema.Number), locale: Schema.String },
  messages: [Message.SavedRetention, Message.FailedRetention],
  execute: ({ retentionDays, locale }) => Effect.gen(function* () {
    const api = yield* TrashApi;
    const result = yield* api.setRetention(retentionDays);

    return Message.SavedRetention(result);
  }).pipe(Effect.catch(error => Effect.succeed(Message.FailedRetention({
    text: errorText(locale, error, 'trash.retention.failed'), denied: denied(error),
  })))),
});

export const Navigate = Command.define('NavigateTrash', {
  args: { url: Schema.String },
  messages: [Message.NavigationSent],
  execute: ({ url }) => Effect.flatMap(NavigationEffect, service => service.navigate(url)).pipe(Effect.as(Message.NavigationSent())),
});

export const Invalidate = Command.define('InvalidateTrashRelated', {
  args: { space: Schema.NullOr(Schema.String), spaces: Schema.Boolean },
  messages: [Message.Invalidated],
  execute: args => Effect.flatMap(TrashEffects, service => service.invalidate(args)).pipe(Effect.as(Message.Invalidated())),
});

export const ErrorToast = Command.define('ShowTrashError', {
  args: { text: Schema.String },
  messages: [Message.ToastSent],
  execute: ({ text }) => toast({ text, tone: 'error', href: null, label: null }).pipe(Effect.as(Message.ToastSent())),
});

export const RestoredToast = Command.define('ShowTrashRestored', {
  args: { item: TrashItem, result: TrashRestore, locale: Schema.String },
  messages: [Message.ToastSent],
  execute: ({ item, result, locale }) => {
    const t = i18next.getFixedT(locale, 'app');

    const text = item.kind === 'space'
      ? t('trash.restoredSpace', { space: result.pageId })
      : item.restricted
        ? t('trash.restoredRestricted')
        : result.renamed
          ? t('trash.restoredConflict', { path: result.restoredPath })
          : t('trash.restored', { path: result.restoredPath });

    const href = item.restricted ? null : item.kind === 'space'
      ? `/s/${encodeURIComponent(result.space)}`
      : `/s/${encodeURIComponent(result.space)}/p/${encodeURIComponent(result.pageId)}`;

    return toast({ text: String(text), tone: 'info', href, label: href ? String(t('trash.open')) : null })
      .pipe(Effect.as(Message.ToastSent()));
  },
});

export const EmptiedToast = Command.define('ShowTrashEmptied', {
  args: { removed: Schema.Number, locale: Schema.String },
  messages: [Message.ToastSent],
  execute: ({ removed, locale }) => toast({
    text: String(i18next.getFixedT(locale, 'app')('trash.emptied', { count: removed })), tone: 'info', href: null, label: null,
  }).pipe(Effect.as(Message.ToastSent())),
});

export const RetentionToast = Command.define('ShowTrashRetentionSaved', {
  args: { locale: Schema.String },
  messages: [Message.ToastSent],
  execute: ({ locale }) => toast({
    text: String(i18next.getFixedT(locale, 'app')('trash.retention.saved')), tone: 'info', href: null, label: null,
  }).pipe(Effect.as(Message.ToastSent())),
});
