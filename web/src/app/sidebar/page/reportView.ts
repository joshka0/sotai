import { type Html } from 'foldkit/html';
import { REPLAY_UNMASK_CLASS } from '../../../sentry';
import { icon } from './icons';
import { Message } from './message';
import { type Dialogs } from './model';
import { ReportScreenshotInput } from './reportMount';
import { REPORT_FILE_ID, REPORT_MESSAGE_ID } from './updateReport';
import { type H, type T } from './viewTypes';

type Report = Extract<Dialogs, { _tag: 'Report' }>;

const SMALL = 'text-xs text-muted';

const screenshot = (h: H, t: T, dialog: Report): Html => dialog.screenshot
  ? h.div([h.Key('screenshot'), h.Class('flex items-center gap-2')], [
    h.img([h.Src(dialog.screenshot.previewUrl), h.Alt(''), h.Class('h-14 w-20 rounded border border-border object-cover')]),
    h.span([h.Class('min-w-0 flex-1 truncate text-xs text-muted')], [dialog.screenshot.name]),
    h.button([h.Type('button'), h.AriaLabel(t('feedback.removeImage')), h.OnClick(Message.RemovedScreenshot()), h.Class('rounded p-1 text-muted hover:bg-surface-muted')], [icon(h, 'x', 'size-3.5')]),
  ])
  : h.button([
    h.Key('attach'), h.Type('button'), h.OnClick(Message.OpenedScreenshotPicker()),
    h.Class('inline-flex items-center gap-1.5 rounded-md border border-dashed border-border px-2.5 py-1.5 text-xs text-muted hover:bg-surface-muted'),
  ], [icon(h, 'image', 'size-3.5'), t('feedback.attach')]);

/** Share the recording of recent actions. Its text is allowed through Session Replay's masking: the person reads it before agreeing. */
const replay = (h: H, t: T, dialog: Report): Html => h.div([h.Class(`text-xs ${REPLAY_UNMASK_CLASS}`)], [
  h.label([h.Class('flex items-center gap-2')], [
    h.input([h.Type('checkbox'), h.Checked(dialog.attachReplay), h.OnChange(() => Message.ToggledReplay({ value: !dialog.attachReplay }))]), t('feedback.attachReplay')]),
  h.button([h.Type('button'), h.AriaExpanded(dialog.replayInfo), h.OnClick(Message.ToggledReplayInfo()),
    h.Class('ml-6 mt-1 text-muted underline underline-offset-2 hover:text-foreground')], [t('feedback.replayWhat')]),
  ...(dialog.replayInfo ? [h.p([h.Role('note'), h.Class('ml-6 mt-1 text-muted')], [t('feedback.replayInfo')])] : []),
]);

/** The message, an optional screenshot, the replay choice where a replay exists, the privacy note and a failure. */
export const reportBody = (h: H, t: T, dialog: Report, replayAvailable: boolean): ReadonlyArray<Html> => [
  h.div([h.Class('flex flex-col gap-3 text-sm'), h.OnMount(ReportScreenshotInput())], [
    h.label([h.Class('block')], [
      h.span([h.Class('mb-1 block text-xs font-medium text-muted')], [t('feedback.messageLabel')]),
      h.textarea([
        h.Id(REPORT_MESSAGE_ID), h.Autofocus(true), h.Rows(5), h.Maxlength(5000), h.Value(dialog.message), h.Placeholder(t('feedback.messagePlaceholder')),
        h.OnInput(value => Message.EditedReport({ value })),
        h.Class('kit-well kit-textarea w-full px-3 py-2 text-body outline-none placeholder:text-muted'),
      ]),
    ]),
    h.div([], [
      h.input([h.Id(REPORT_FILE_ID), h.Type('file'), h.Accept('image/*'), h.Class('hidden'), h.Tabindex(-1), h.AriaHidden(true), h.DataAttribute('testid', 'feedback-file')]),
      screenshot(h, t, dialog),
    ]),
    ...(replayAvailable ? [replay(h, t, dialog)] : []),
    h.p([h.Class(SMALL)], [t('feedback.privacy')]),
    ...(dialog.error ? [h.p([h.Role('alert'), h.Class('text-xs text-danger')], [t(dialog.error)])] : []),
  ]),
];
