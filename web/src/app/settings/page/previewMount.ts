import { Effect, Schema } from 'effect';
import { Command, Mount } from 'foldkit';
import { syncPreviewStyle, watchPreviewDocument } from '../previewCss';
import { Message } from './message';

const PREVIEW_DEBOUNCE_MS = 250;

/**
 * The draft stylesheet the preview frame shows. The frame is a DOM object, so this plain module keeps what it shows and the
 * way to apply it; the Model holds the draft text itself.
 */
let shown = '';

let apply: (() => void) | null = null;

let timer: ReturnType<typeof setTimeout> | undefined;

const readDocument = (frame: HTMLIFrameElement): Document | null => {
  try {
    return frame.contentDocument ?? null;
  } catch {
    return null;
  }
};

/** The public site in a same-origin frame. The draft goes into the frame's own head, and again after the frame loads a page. */
export const PreviewFrame = Mount.define('SettingsPreviewFrame', {
  args: { css: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ element, css }) =>
    Effect.gen(function* () {
      if (!(element instanceof HTMLIFrameElement)) return Message.EffectFinished();
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          shown = css;
          let stop: (() => void) | null = null;

          const onLoad = () => {
            stop?.();
            const doc = readDocument(element);
            stop = doc ? watchPreviewDocument(doc, () => shown) : null;
          };

          apply = () => {
            const doc = readDocument(element);

            if (doc) syncPreviewStyle(doc, shown);
          };

          element.addEventListener('load', onLoad);

          return () => {
            element.removeEventListener('load', onLoad);
            stop?.();
            apply = null;
            clearTimeout(timer);
          };
        }),
        (release) => Effect.sync(release),
      );

      return Message.EffectFinished();
    }),
});

/** Shows the draft in the frame after a quiet moment of typing. */
export const ShowPreview = Command.define('SettingsShowPreview', {
  args: { css: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ css }) =>
    Effect.sync(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        shown = css;
        apply?.();
      }, PREVIEW_DEBOUNCE_MS);

      return Message.EffectFinished();
    }),
});
