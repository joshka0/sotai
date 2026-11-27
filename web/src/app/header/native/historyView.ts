import { Match, Effect } from 'effect';
import { Mount } from 'foldkit';
import { type Html, type HtmlBuilder } from 'foldkit/html';
import { Schema } from 'effect';
import { api } from '../../api';
import { formatDateTime } from '../../formatDate';
import { formatFileSize, formatRelativeDate } from '../../history';
import { type T } from '../../sidebar/page/viewTypes';
import { inlineConfirm } from './confirmView';
import { bodyOf, diffBetween, showBody } from './historyBodies';
import { comparisonOf, type History } from './historyModel';
import { Message } from './message';
import { type Model } from './model';
import { type Slot } from './actionsView';

type H = HtmlBuilder<Message>;

export const RESTORE_CANCEL = 'header-history-restore-cancel';

const BUTTON = 'shrink-0 rounded-md border border-border px-2.5 py-1 text-xs font-medium hover:bg-surface-muted';

/** Tells the Markdown island which version to draw while this element is on screen. */
const ShowVersion = Mount.define('HeaderHistoryShowVersion', {
  args: { rev: Schema.Number },
  messages: [Message.EffectFinished],
  execute: ({ rev }) => Effect.gen(function* () {
    yield* Effect.acquireRelease(Effect.sync(() => showBody(rev)), () => Effect.sync(() => showBody(null)));

    return Message.EffectFinished();
  }),
});

const diffView = (h: H, lines: NonNullable<ReturnType<typeof diffBetween>>): Html => h.div([h.Class('overflow-x-auto rounded-lg border border-border bg-surface-muted font-mono text-xs leading-5')], lines.map((line, index) => h.div([
  h.Key(`${index}-${line.kind}`),
  h.Class(`grid grid-cols-[2rem_minmax(0,1fr)] px-2 ${Match.value(line.kind).pipe(
    Match.when('add', () => 'bg-success-muted text-success'),
    Match.when('remove', () => 'bg-danger-muted text-danger'),
    Match.orElse(() => 'text-muted'),
  )}`),
], [
  h.span([h.Class('select-none opacity-60')], [Match.value(line.kind).pipe(
    Match.when('add', () => '+'),
    Match.when('remove', () => '−'),
    Match.orElse(() => ' '),
  )]),
  h.span([h.Class('whitespace-pre-wrap break-words')], [line.text || ' ']),
])));

/** A pdf or office version: its name, its size, a download of exactly that version and, for a pdf, the file itself. */
const fileView = (h: H, t: T, pageId: string, rev: number, file: NonNullable<History['version']['file']>): Html => {
  const name = file.path.slice(file.path.lastIndexOf('/') + 1);

  return h.div([h.Class('flex flex-col gap-3 text-sm')], [
    h.div([h.Class('text-foreground')], [h.p([], [t('history.panel.fileName', { name })]), h.p([h.Class('text-muted')], [t('history.panel.fileSize', { size: formatFileSize(file.size) })])]),
    h.a([h.Href(api.pageHistoryFileUrl(pageId, rev, true)), h.Class(`w-fit ${BUTTON}`)], [t('history.panel.downloadVersion')]),
    ...(file.ext === '.pdf' ? [h.iframe([h.Src(api.pageHistoryFileUrl(pageId, rev)), h.Title(name), h.Class('h-[50vh] w-full rounded-md border border-border bg-surface')], [])] : []),
  ]);
};

/** What the version shows: its text drawn as Markdown by the island (or as a diff), a board's image, a file, or why there is nothing. */
const content = (h: H, t: T, model: Model, slot: Slot): ReadonlyArray<Html | null> => {
  const state = model.actions.history;
  const target = model.context.actions;
  const rev = state.selected;

  if (!target || rev === null) return [];
  const { status, kind, file } = state.version;

  if (status === 'loading') return [h.p([h.Class('text-sm text-muted')], [t('history.panel.loadingVersion')])];

  if (status === 'failed') return [h.p([h.Class('text-sm text-danger')], [t('history.panel.contentLoadFailed')])];

  if (kind === 'svg') {
    const svg = bodyOf(rev);

    return svg === undefined ? [] : [h.img([h.Src(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`), h.Alt(t('history.panel.boardVersionAlt')), h.Class('mx-auto max-w-full')])];
  }

  if (kind === 'file' && file) return [fileView(h, t, target.pageId, rev, file)];

  if (kind === 'markdown') {
    const before = comparisonOf(state);
    const lines = state.showDiff && before ? diffBetween(before.rev, rev) : null;

    return [
      ...(state.showDiff && state.comparison === 'loading' ? [h.p([h.Key('diff-loading'), h.Class('text-sm text-muted')], [t('history.panel.loadingDiff')])] : []),
      lines ? diffView(h, lines)
        // The Markdown renderer is still React: the island draws into this place, from the text the command kept.
        : h.div([h.Key(`markdown-${rev}`), h.Class('text-[13px] [&_.sotai-markdown]:max-w-none'), h.OnMount(ShowVersion({ rev }))], [slot('history', 'contents')]),
    ];
  }

  return [h.p([h.Class('text-sm text-muted')], [t('history.panel.versionEmpty')])];
};

const preview = (h: H, t: T, model: Model, slot: Slot): Html => {
  const state = model.actions.history;
  const target = model.context.actions;
  const entries = state.list._tag === 'Ready' ? state.list.entries : [];
  const entry = entries.find(item => item.rev === state.selected);

  if (!target || !entry) return h.p([h.Class('p-4 text-sm text-muted')], [t('history.panel.selectVersionRight')]);
  const before = comparisonOf(state);

  return h.div([], [
    h.div([h.Class('sticky top-0 z-10 mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface pb-3')], [
      h.span([h.Class('text-sm text-muted')], [t('history.panel.versionFrom', { date: formatDateTime(entry.createdAt, model.context.locale) })]),
      h.div([h.Class('flex items-center gap-2')], [
        ...(state.version.status === 'ready' && state.version.kind === 'markdown' && before ? [h.button([h.Type('button'), h.OnClick(Message.DiffToggled()), h.Class(BUTTON)], [t(state.showDiff ? 'history.panel.hideDiff' : 'history.panel.showDiff')])] : []),
        ...(target.canEdit ? [h.button([
          h.Type('button'), h.Disabled(state.version.status === 'loading'), h.OnClick(Message.RestoreAsked()),
          h.Class('shrink-0 rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground hover:bg-accent disabled:opacity-50'),
        ], [t('history.panel.restoreThisVersion')])] : []),
      ]),
    ]),
    ...(state.confirming ? [inlineConfirm(h, {
      title: t('history.panel.restoreConfirmTitle'), confirmLabel: t('history.panel.restoreConfirmAction'), cancelLabel: t('ui.cancel'), busy: state.restoring, cancelId: RESTORE_CANCEL,
      body: t(state.version.file ? 'history.panel.restoreConfirmBodyFile' : 'history.panel.restoreConfirmBody', { date: formatRelativeDate(entry.createdAt) }),
      onCancel: Message.RestoreCancelled(), onConfirm: Message.RestoreConfirmed(), tone: 'primary',
    })] : []),
    ...content(h, t, model, slot),
  ]);
};

/** One dated sequence, newest first. The marker and the line are decoration: a row says its revision and its date. */
const timeline = (h: H, t: T, state: History): Html => {
  const entries = state.list._tag === 'Ready' ? state.list.entries : [];

  return h.ol([h.Class('m-0 list-none p-0')], entries.map((entry, index) => {
    const current = state.selected === entry.rev;

    return h.li([h.Key(String(entry.rev)), h.Class('flex gap-2')], [
      h.div([h.AriaHidden(true), h.Class('flex w-3 shrink-0 flex-col items-center pt-3.5')], [
        h.span([h.Class(`size-2.5 shrink-0 rounded-full border-2 ${current ? 'border-accent bg-accent' : 'border-border bg-surface'}`)], []),
        ...(index < entries.length - 1 ? [h.span([h.Class('mt-1 w-px flex-1 bg-border')], [])] : []),
      ]),
      h.button([
        h.Type('button'), h.OnClick(Message.HistoryPicked({ rev: entry.rev })), ...(current ? [h.AriaCurrent('true')] : []),
        h.Class(`block min-w-0 flex-1 rounded-md px-2 py-1.5 text-left ${current ? 'bg-surface-muted' : 'hover:bg-surface-muted'}`),
      ], [
        h.div([h.Class('truncate text-sm font-medium text-foreground')], [t('history.panel.revision', { rev: entry.rev })]),
        h.div([h.Class('truncate text-xs text-muted')], [formatRelativeDate(entry.createdAt)]),
      ]),
    ]);
  }));
};

/** The body of the History dialog: the preview on the left, the list on the right; on a phone the list sits under the preview. */
export const historyBody = (h: H, t: T, model: Model, slot: Slot): Html => {
  const state = model.actions.history;
  const list = state.list;

  return h.div([h.Class('flex h-[min(72vh,calc(100dvh-9rem))] flex-col gap-4 md:flex-row')], [
    h.div([h.Class('min-h-0 min-w-0 flex-1 overflow-y-auto md:h-full md:pr-3')], [preview(h, t, model, slot)]),
    h.div([h.Class('max-h-40 w-full shrink-0 overflow-y-auto border-t border-border pt-3 md:h-full md:max-h-none md:w-72 md:border-l md:border-t-0 md:pl-3 md:pt-0')], [
      ...(list._tag === 'Loading' ? [h.p([h.Class('p-1 text-sm text-muted')], [t('ui.loading')])] : []),
      ...(list._tag === 'Failed' ? [h.p([h.Class('p-1 text-sm text-danger')], [t('history.panel.loadFailed'), ' ',
        h.button([h.Type('button'), h.OnClick(Message.HistoryRetried()), h.Class('underline underline-offset-2')], [t('auth.retry')])])] : []),
      ...(list._tag === 'Ready' && list.entries.length === 0 ? [h.p([h.Class('p-1 text-sm text-muted')], [t('history.panel.empty')])] : []),
      timeline(h, t, state),
    ]),
  ]);
};
