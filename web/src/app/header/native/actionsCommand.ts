import { type QueryClient } from '@tanstack/react-query';
import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { api } from '../../api';
import { applyStarToggle, EMPTY_STARS } from '../../stars';
import { toast } from '../../sidebar/page/command';
import { QueryStore } from '../../sidebar/page/store';
import { TrashEffects } from '../../fk/uiEffects';
import { Message } from './message';
import { errorText, textOf } from './text';
import { attempt } from '../../fk/attempt';

export const FILE_INPUT = 'header-replace-file-input';

/** Stars or unstars a page in the shared cache at once, puts the old value back on failure and reads it again after. */
export const ToggleStar = Command.define('HeaderToggleStar', {
  args: { id: Schema.String, starred: Schema.Boolean },
  messages: [Message.EffectFinished],
  execute: ({ id, starred }) =>
    Effect.gen(function* () {
      const client = (yield* QueryStore).client();
      yield* Effect.promise(() => client.cancelQueries({ queryKey: ['stars'] }));
      const previous = client.getQueryData<typeof EMPTY_STARS>(['stars']);
      client.setQueryData<typeof EMPTY_STARS>(['stars'], (current) => applyStarToggle(current ?? EMPTY_STARS, 'page', id, starred));
      yield* attempt(() => api.setPageStar(id, starred)).pipe(
        Effect.catch(() =>
          Effect.sync(() => {
            if (previous) client.setQueryData(['stars'], previous);
          }),
        ),
      );
      yield* Effect.promise(() => client.invalidateQueries({ queryKey: ['stars'] }));

      return Message.EffectFinished();
    }),
});

/** Writes the form of a table page. The tree reads again, and the answer names the new form. A failure is a toast. */
export const CreateForm = Command.define('HeaderCreateForm', {
  args: { pageId: Schema.String, space: Schema.String, locale: Schema.String },
  messages: [Message.FormSettled],
  execute: ({ pageId, space, locale }) =>
    attempt(() => api.createFormFromTable(pageId)).pipe(
      Effect.tap(() => Effect.flatMap(QueryStore, (store) => Effect.promise(() => store.client().invalidateQueries({ queryKey: ['tree', space] })))),
      Effect.map((meta) => Message.FormSettled({ pageId, created: meta.id })),
      Effect.catch((error) =>
        toast(textOf(locale)('routes.form.createFromTableFailed', { message: errorText(locale, error) }), 'error').pipe(
          Effect.as(Message.FormSettled({ pageId, created: null })),
        ),
      ),
    ),
});

/** Opens the file picker of the hidden input of the header. */
export const OpenFilePicker = Command.define('HeaderOpenFilePicker', {
  messages: [Message.EffectFinished],
  execute: Effect.sync(() => {
    document.getElementById(FILE_INPUT)?.click();

    return Message.EffectFinished();
  }),
});

/** Everything that shows the content or the path of a file page: the page, the tree and its history. */
const refresh = (client: QueryClient, space: string, pageId: string) =>
  Promise.all(
    [
      ['page', pageId],
      ['tree', space],
      ['history', pageId],
    ].map((queryKey) => client.invalidateQueries({ queryKey })),
  );

/**
 * Uploads a file over the file page. A change comes with a toast that offers Undo, which restores the version just
 * replaced. The input is emptied first, so that the same file can be chosen twice in a row.
 */
export const ReplaceFile = Command.define('HeaderReplaceFile', {
  args: { pageId: Schema.String, space: Schema.String, file: Schema.instanceOf(File), locale: Schema.String },
  messages: [Message.ReplaceSettled],
  execute: ({ pageId, space, file, locale }) =>
    Effect.gen(function* () {
      const t = textOf(locale);
      const client = (yield* QueryStore).client();
      const effects = yield* TrashEffects;
      const input = document.getElementById(FILE_INPUT);

      if (input instanceof HTMLInputElement) input.value = '';

      const say = (text: string, tone: 'error' | 'info', action?: { label: string; run: () => void }) =>
        effects.toast({ text, tone, href: null, label: action?.label ?? null, ...(action ? { onAction: action.run } : {}) });

      const undo = (rev: number) => {
        void Effect.runPromise(
          attempt(() => api.restoreVersion(pageId, rev)).pipe(
            Effect.flatMap(() => Effect.promise(() => refresh(client, space, pageId))),
            Effect.flatMap(() => say(t('files.replace.undone'), 'info')),
            Effect.catch((error) => say(errorText(locale, error, 'files.replace.undoFailed'), 'error')),
          ),
        );
      };

      yield* attempt(() => api.replacePageFile(pageId, file)).pipe(
        Effect.flatMap((page) =>
          Effect.promise(() => refresh(client, space, pageId)).pipe(
            Effect.flatMap(() => {
              const rev = page.previousRev;

              return rev
                ? say(t('files.replace.done'), 'info', { label: t('files.replace.undo'), run: () => undo(rev) })
                : say(t('files.replace.same'), 'info');
            }),
          ),
        ),
        Effect.catch((error) => say(errorText(locale, error, 'files.replace.failed'), 'error')),
      );

      return Message.ReplaceSettled({ pageId });
    }),
});
