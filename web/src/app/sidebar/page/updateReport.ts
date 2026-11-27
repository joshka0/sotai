import { FocusElement, OpenPicker } from './command';
import { closeDialog, openDialog } from './dialogs';
import { type Message } from './message';
import { type Dialogs, type Model } from './model';
import { ClearScreenshot, SendReport } from './reportCommand';
import { type Result } from './types';

type Report = Extract<Dialogs, { _tag: 'Report' }>;

export const REPORT_MESSAGE_ID = 'sidebar-report-message';

export const REPORT_FILE_ID = 'sidebar-report-file';

const fresh: Report = { _tag: 'Report', message: '', screenshot: null, error: null, attachReplay: true, replayInfo: false, pending: false };

/**
 * Opens Report a problem. From Help the open dialog changes its content, so focus goes to the message box by hand: the
 * browser focuses a dialog's `autofocus` element only when the dialog opens.
 */
export const openReport = (model: Model): Result => model.dialog?._tag === 'Help'
  ? { model: { ...model, dialog: fresh }, commands: [ClearScreenshot({}), FocusElement({ id: REPORT_MESSAGE_ID })] }
  : openDialog(model, fresh, [ClearScreenshot({})]);

export const submitReport = (model: Model): Result => {
  const dialog = model.dialog;

  if (dialog?._tag !== 'Report') return { model };
  const message = dialog.message.trim();

  if (!message || dialog.pending) return { model };

  return { model: { ...model, dialog: { ...dialog, pending: true, error: null } },
    commands: [SendReport({ message, attachReplay: model.context.replayAvailable && dialog.attachReplay, locale: model.context.locale })] };
};

export const reportUpdate = (model: Model, message: Message): Result | null => {
  const dialog = model.dialog;

  if (dialog?._tag !== 'Report') return null;
  const set = (patch: Partial<Report>, commands: Result['commands'] = []): Result => ({ model: { ...model, dialog: { ...dialog, ...patch } }, commands });

  switch (message._tag) {
    case 'EditedReport': return set({ message: message.value });
    case 'AttachedScreenshot': return set({ screenshot: { name: message.name, previewUrl: message.previewUrl }, error: null });
    case 'RefusedScreenshot': return set({ error: message.error });
    case 'OpenedScreenshotPicker': return { model, commands: [OpenPicker({ id: REPORT_FILE_ID })] };
    case 'RemovedScreenshot': return set({ screenshot: null }, [ClearScreenshot({})]);
    case 'ToggledReplay': return set({ attachReplay: message.value });
    case 'ToggledReplayInfo': return set({ replayInfo: !dialog.replayInfo });
    // A sent report closes the dialog, which lets go of the screenshot. A failed one keeps the dialog, the text and the screenshot.
    case 'ReportSettled': {
      if (!dialog.pending) return { model };

      return message.ok ? closeDialog(model) : set({ pending: false, error: 'feedback.failed' });
    }

    default: return null;
  }
};
