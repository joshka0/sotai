import { Effect, Queue, Stream } from 'effect';
import { clickAndMark } from './agentMarks';
import { type Html, type HtmlBuilder } from 'foldkit/html';
import { Mount } from 'foldkit';
import { defineView } from 'foldkit/submodel';
import { icon } from '../../sidebar/page/icons';
import { translate, type T } from '../../sidebar/page/viewTypes';
import { Message } from './message';
import { type Model } from './model';
import { CONNECTIVITY_TRIGGER, pendingOf } from './update';

/** Closes the panel on a press outside the control or on Escape. The listeners live and die with the control. */
const Outside = Mount.defineStream('HeaderConnectivityOutside', {
  messages: [Message.ClosedConnectivity],
  execute: ({ element }) => Stream.callback<typeof Message.ClosedConnectivity.Type>(queue => Effect.acquireRelease(Effect.sync(() => {
    const onPress = (event: Event) => { if (event.target instanceof Node && !element.contains(event.target)) Queue.offerUnsafe(queue, Message.ClosedConnectivity({ restoreFocus: false })); };

    const onKey = (event: Event) => { if (event instanceof KeyboardEvent && event.key === 'Escape') Queue.offerUnsafe(queue, Message.ClosedConnectivity({ restoreFocus: true })); };

    document.addEventListener('pointerdown', onPress, true);
    document.addEventListener('keydown', onKey);

    return () => { document.removeEventListener('pointerdown', onPress, true); document.removeEventListener('keydown', onKey); };
  }), stop => Effect.sync(stop)).pipe(Effect.flatMap(() => Effect.never))),
});

type H = HtmlBuilder<Message>;

type Mode = 'offline' | 'degraded' | 'syncing' | 'pending';

const TONE: Readonly<Record<Mode, string>> = {
  offline: 'border-border bg-surface-muted text-foreground',
  degraded: 'border-warning bg-warning-muted text-warning',
  syncing: 'border-accent bg-accent-muted text-accent',
  pending: 'border-accent bg-accent-muted text-accent',
};

const panel = (h: H, t: T, model: Model, mode: Mode, pending: number): Html => {
  const { locals, dirty, running, state } = model.connectivity;

  return h.div([
    h.Key('panel'), h.Role('dialog'), h.AriaLabel(t('offline.panel.heading')),
    h.Class('absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-1rem)] rounded-lg border border-border bg-surface p-3 text-sm shadow-lg'),
  ], [
    ...(mode === 'offline' || mode === 'degraded' ? [h.p([h.Class('mb-2 text-xs text-muted')], [t(`offline.title.${mode}`)])] : []),
    h.div([h.Class('mb-1 text-xs font-semibold uppercase tracking-wide text-muted')], [t('offline.panel.heading')]),
    ...(model.connectivity.refused > 0 ? [h.p([h.Role('status')], [t(model.retained.unavailable ? 'offline.readOnlyVolatile' : 'offline.readOnly')])] : []),
    ...(model.retained.foreign > 0 ? [h.p([h.Role('status')], [t('offlineOwnership.foreign', { count: model.retained.foreign })])] : []),
    ...(model.retained.unowned > 0 ? [h.p([h.Role('status')], [t('offlineOwnership.unowned', { count: model.retained.unowned })])] : []),
    ...(model.retained.legacy > 0 ? [h.p([h.Role('status')], [t('offlineOwnership.legacy', { count: model.retained.legacy })])] : []),
    ...(model.retained.unavailable ? [h.p([h.Role('status')], [t('offlineOwnership.unavailable')])] : []),
    pending === 0 ? h.p([h.Class('text-muted')], [t('offline.panel.empty')])
      : h.ul([h.Class('flex max-h-64 flex-col gap-1 overflow-y-auto')], [
        ...locals.map(page => h.li([h.Key(page.id), h.Class('flex items-start gap-2')], [
          h.div([h.Class('min-w-0 flex-1')], [
            h.a([h.Href(`/s/${page.space}/p/${page.id}`), h.OnClick(Message.OpenedPage({ space: page.space, id: page.id })), h.Class('block truncate text-foreground underline-offset-2 hover:underline')], [page.title]),
            h.span([h.Class(`text-xs ${page.state === 'failed' ? 'text-danger' : 'text-muted'}`)], [t(`offline.panel.state.${page.state}`) + (page.state === 'failed' && page.error ? `: ${page.error}` : '')]),
          ]),
          ...(page.state === 'failed' ? [h.button([h.Type('button'), h.OnClick(Message.RetryRequested({ id: page.id })), h.Class('shrink-0 rounded-md border border-border px-2 py-0.5 text-xs hover:bg-surface-muted')], [t('offline.panel.retry')])] : []),
        ])),
        ...(dirty > 0 ? [h.li([h.Key('dirty'), h.Class('text-muted')], [t('offline.panel.unsyncedEdits', { count: dirty })])] : []),
      ]),
    ...(pending > 0 ? [h.button([
      h.Type('button'), h.Disabled(state === 'offline' || running), h.OnClick(Message.SyncRequested()),
      h.Class('mt-3 inline-flex items-center gap-1.5 rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground disabled:opacity-50'),
    ], [icon(h, 'refreshCcw', `size-3 ${running ? 'animate-spin' : ''}`), t(running ? 'offline.status.syncing' : 'offline.panel.syncNow')])] : []),
  ]);
};

/** The connection pill: absent while all is well, otherwise one of four states with a panel of what waits to sync. */
export const connectivityView = defineView<Model, Message, { locale: string }>((model, { locale }, h: H): Html => {
  const t = translate(locale);
  const { state, running, open } = model.connectivity;
  const retained = model.retained.foreign + model.retained.unowned + model.retained.legacy;
  const pending = pendingOf(model);

  if (state === 'online' && pending === 0 && !running && retained === 0 && !model.retained.unavailable) return h.span([h.Key('connectivity-idle')], []);
  const mode: Mode = state === 'offline' ? 'offline' : running ? 'syncing' : state === 'degraded' ? 'degraded' : 'pending';
  const label = mode === 'pending' && pending === 0 ? t('offline.panel.heading') : mode === 'pending' ? t('offline.status.pending', { count: pending }) : t(`offline.status.${mode}`);

  return h.div([h.Key('connectivity'), h.Class('relative shrink-0'), h.OnMount(Outside())], [
    h.button([
      h.Id(CONNECTIVITY_TRIGGER), h.Type('button'), h.DataAttribute('connectivity', mode), h.AriaHasPopup('dialog'), h.AriaExpanded(open),
      h.Title(mode === 'offline' || mode === 'degraded' ? t(`offline.title.${mode}`) : label), ...clickAndMark(h, Message.ToggledConnectivity()),
      h.Class(`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium max-md:min-h-10 ${TONE[mode]}`),
    ], [
      icon(h, mode === 'offline' ? 'cloudOff' : mode === 'degraded' ? 'wifiOff' : 'refreshCcw', `size-[13px] ${mode === 'syncing' ? 'animate-spin' : ''}`),
      h.span([h.Class('max-sm:sr-only')], [label]),
      ...(pending > 0 && mode !== 'pending' ? [h.span([h.AriaLabel(t('offline.status.pending', { count: pending })), h.Class('rounded-full bg-scrim px-1.5 text-[11px] leading-4')], [String(pending)])] : []),
    ]),
    ...(open ? [panel(h, t, model, mode, pending)] : []),
  ]);
});
