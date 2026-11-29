// @vitest-environment jsdom
// FD-20 to FD-24 (docs/foldkit/shell-parity-failures-5.md): Report a problem and the Help link to it.
import { Effect, Fiber, Option, Stream } from 'effect';
import { expect as sceneExpect, given, Mount, role, scene, selector } from 'foldkit/scene';
import { liveViewStateChanges } from 'foldkit/mount';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as sentry from '../../../sentry';
import { dialogMount, dialogScene, names, only, run, runCommand, shows, start, text, useEnglish, type SceneSteps } from './dialogs.steps';
import { Message } from './message';
import { type Model } from './model';
import { clearScreenshot, heldScreenshot, holdScreenshot } from './reportAttachment';
import { SendReport } from './reportCommand';
import { ReportScreenshotInput } from './reportMount';

vi.mock('../../../sentry', async importOriginal => ({ ...(await importOriginal<typeof import('../../../sentry')>()), sendFeedback: vi.fn(async () => {}) }));

beforeAll(useEnglish);

afterEach(() => { clearScreenshot(); vi.clearAllMocks(); vi.unstubAllGlobals(); });

const image = (name: string, bytes = 1024) => new File([new Uint8Array(bytes)], name, { type: 'image/png' });

const opened = (overrides = {}) => run(start(overrides), Message.PickedItem({ item: 'user:report' })).model;

const report = (model: Model) => (model.dialog?._tag === 'Report' ? model.dialog : (() => { throw new Error('Report is not open'); })());

const sends = (model: Model, ...more: Parameters<typeof run>[1][]) => only(run(model, ...more, Message.SubmittedDialog()).commands, 'SidebarSendReport');

describe('FD-20 Send', () => {
  it('a blank or whitespace message sends nothing', () => {
    expect(sends(opened())).toEqual([]);
    expect(sends(opened(), Message.EditedReport({ value: ' \n\t ' }))).toEqual([]);
  });

  it('a second Send while one is pending sends nothing more', () => {
    const first = run(opened(), Message.EditedReport({ value: 'The tree does not open' }), Message.SubmittedDialog());
    expect(only(first.commands, 'SidebarSendReport')).toHaveLength(1);
    expect(report(first.model).pending).toBe(true);
    expect(only(run(first.model, Message.SubmittedDialog(), Message.SubmittedDialog()).commands, 'SidebarSendReport')).toEqual([]);
  });
});

describe('FD-21 the screenshot', () => {
  it('an image over the size limit is refused and the earlier screenshot stays held', () => {
    const first = holdScreenshot(image('first.png'));
    expect(first._tag).toBe('Held');
    expect(holdScreenshot(image('huge.png', sentry.MAX_IMAGE_BYTES + 1))).toEqual({ _tag: 'TooLarge' });
    expect(heldScreenshot()?.name).toBe('first.png');
  });

  it('a refused image shows the tooLarge text and keeps the earlier preview in the dialog', () => {
    const attached = run(opened(), Message.AttachedScreenshot({ name: 'first.png', previewUrl: 'blob:first' }), Message.RefusedScreenshot({ error: 'feedback.tooLarge' })).model;
    expect(report(attached)).toMatchObject({ error: 'feedback.tooLarge', screenshot: { name: 'first.png', previewUrl: 'blob:first' } });
  });

  const paste = async (clipboardFiles: File[]) => {
    class PasteEvent extends Event { clipboardData = { files: clipboardFiles }; }

    vi.stubGlobal('ClipboardEvent', PasteEvent);
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:pasted', revokeObjectURL: () => {} }));
    const element = document.createElement('div');
    const first = Effect.runFork(Stream.runHead(ReportScreenshotInput().f(element, liveViewStateChanges)));
    await new Promise(resolve => setTimeout(resolve, 0));
    const event = new PasteEvent('paste', { cancelable: true });
    element.dispatchEvent(event);

    return { event, message: clearAfter(await Effect.runPromise(Fiber.join(first)).then(Option.getOrNull)) };
  };

  const clearAfter = <A,>(message: A): A => message;

  it('pasting an image attaches it and stops the paste of text', async () => {
    const { event, message } = await paste([image('Screenshot 2026-11-04.png')]);
    expect(event.defaultPrevented).toBe(true);
    expect(message).toEqual(Message.AttachedScreenshot({ name: 'Screenshot 2026-11-04.png', previewUrl: 'blob:pasted' }));
  });
});

describe('FD-22 letting go of the screenshot', () => {
  it('opening, removing and closing each clear it', () => {
    const open = run(start(), Message.PickedItem({ item: 'user:report' }));
    expect(names(open.commands)).toContain('SidebarClearScreenshot');
    const removed = run(open.model, Message.RemovedScreenshot());
    expect(names(removed.commands)).toEqual(['SidebarClearScreenshot']);
    expect(names(run(open.model, Message.ClosedDialog()).commands)).toContain('SidebarClearScreenshot');
  });

  it('opening from Help clears it as well', () => {
    const fromHelp = run(start(), Message.PickedItem({ item: 'user:help' }), Message.OpenedReport());
    expect(names(fromHelp.commands)).toContain('SidebarClearScreenshot');
  });

  it('the replay flag is sent only when a replay exists and the box is ticked', () => {
    const typed = Message.EditedReport({ value: 'Sync keeps spinning' });
    expect(sends(opened({ replayAvailable: true }), typed)[0]?.args).toMatchObject({ attachReplay: true });
    expect(sends(opened({ replayAvailable: false }), typed)[0]?.args).toMatchObject({ attachReplay: false });
    expect(sends(opened({ replayAvailable: true }), typed, Message.ToggledReplay({ value: false }))[0]?.args).toMatchObject({ attachReplay: false });
  });
});

describe('FD-23 the answer', () => {
  it('a sent report closes the dialog, and the command shows the thanks toast', async () => {
    const sending = run(opened(), Message.EditedReport({ value: 'The tree does not open' }), Message.SubmittedDialog());
    const { message, toasts } = await runCommand(only(sending.commands, 'SidebarSendReport')[0]!);
    expect(toasts.map(toast => toast.text)).toEqual(['Thank you, the report was sent.']);
    expect(run(sending.model, message).model.dialog).toBeNull();
    expect(sentry.sendFeedback).toHaveBeenCalledWith(expect.objectContaining({ message: 'The tree does not open', attachReplay: true }));
  });

  it('a failed report keeps the dialog, the text and the screenshot, and Send works again', async () => {
    vi.mocked(sentry.sendFeedback).mockRejectedValueOnce(new Error('offline'));
    const sending = run(opened(), Message.EditedReport({ value: 'The tree does not open' }), Message.AttachedScreenshot({ name: 'a.png', previewUrl: 'blob:a' }), Message.SubmittedDialog());
    const { message, toasts } = await runCommand(SendReport({ message: 'The tree does not open', attachReplay: true, locale: 'en' }));
    expect(message).toEqual(Message.ReportSettled({ ok: false }));
    expect(toasts).toEqual([]);
    const failed = run(sending.model, message).model;
    expect(report(failed)).toMatchObject({ message: 'The tree does not open', screenshot: { name: 'a.png' }, pending: false, error: 'feedback.failed' });
    expect(sends(failed)).toHaveLength(1);
  });
});

describe('FD-20 FD-22 FD-24 what the dialogs draw', () => {
  const draws = (model: Model, ...steps: SceneSteps) => scene(dialogScene, given(model),
    Mount.resolveAll(dialogMount, [ReportScreenshotInput(), Message.RefusedScreenshot({ error: 'feedback.tooLarge' })]), ...steps);

  const send = role('button', { name: text('feedback.send') });

  it('Send is off for a blank message and on for a typed one', () => {
    draws(opened(), sceneExpect(send).toBeDisabled());
    draws(run(opened(), Message.EditedReport({ value: 'The tree does not open' })).model, sceneExpect(send).toBeEnabled());
  });

  it('Send is off and says Sending while a report is on its way', () => {
    draws(run(opened(), Message.EditedReport({ value: 'The tree does not open' }), Message.SubmittedDialog()).model, sceneExpect(role('button', { name: text('feedback.sending') })).toBeDisabled());
  });

  it('the replay checkbox shows only where a replay exists', () => {
    const replay = selector('input[type="checkbox"]');
    draws(opened({ replayAvailable: true }), sceneExpect(replay).toBeChecked());
    draws(opened({ replayAvailable: false }), sceneExpect(replay).not.toExist());
  });

  it('the Help link to Report a problem shows only with error reporting on', () => {
    const link = role('button', { name: text('auth.userMenu.reportProblem') });
    shows(given(run(start({ errorReporting: true }), Message.PickedItem({ item: 'user:help' })).model), sceneExpect(link).toExist());
    shows(given(run(start({ errorReporting: false }), Message.PickedItem({ item: 'user:help' })).model), sceneExpect(link).not.toExist());
  });
});
