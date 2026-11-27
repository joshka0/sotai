import { Effect, Queue, Stream } from 'effect';
import { Mount } from 'foldkit';
import { Message } from './message';
import { firstImage, holdScreenshot } from './reportAttachment';

type Emitted = typeof Message.AttachedScreenshot.Type | typeof Message.RefusedScreenshot.Type;

/**
 * The screenshot sources of a report: an image pasted into the message box and an image chosen with the file input.
 * Both hand the file to `reportAttachment` at once and send only its name and preview address: a Message is recorded by
 * DevTools. A pasted image does not paste as text. The listeners live and die with the dialog body.
 */
export const ReportScreenshotInput = Mount.defineStream('SidebarReportScreenshotInput', {
  messages: [Message.AttachedScreenshot, Message.RefusedScreenshot],
  execute: ({ element }) => Stream.callback<Emitted>(queue => Effect.acquireRelease(Effect.sync(() => {
    const take = (file: File) => {
      const held = holdScreenshot(file);
      Queue.offerUnsafe(queue, held._tag === 'Held' ? Message.AttachedScreenshot({ name: held.name, previewUrl: held.previewUrl }) : Message.RefusedScreenshot({ error: 'feedback.tooLarge' }));
    };

    const paste = (event: Event) => {
      const file = event instanceof ClipboardEvent ? firstImage(event.clipboardData?.files) : null;

      if (!file) return;
      event.preventDefault();
      take(file);
    };

    const change = (event: Event) => {
      const input = event.target;

      if (!(input instanceof HTMLInputElement) || input.type !== 'file') return;
      const file = firstImage(input.files);
      // The same file can be chosen twice in a row only when the input is empty again.
      input.value = '';

      if (file) take(file);
    };

    element.addEventListener('paste', paste);
    element.addEventListener('change', change);

    return () => { element.removeEventListener('paste', paste); element.removeEventListener('change', change); };
  }), stop => Effect.sync(stop)).pipe(Effect.flatMap(() => Effect.never))),
});
