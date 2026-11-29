import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { api } from '../../api';
import { principalFetch } from '../../principalFetch';
import { captureSession, isCurrentSession, sessionSignal, signalUnauthorized } from '../../fk/session/unauthorized';
import { withSessionWork } from '../../offline/sessionWork';
import { translator } from './createCommands';
import { Message } from './message';
import { ImportInput } from './model';
import { QueryStore } from './store';
import { attempt } from '../../fk/attempt';

/** Where a Markdown import may go in a space: its root, then the folders the person can create pages in. */
export const LoadDestinations = Command.define('SidebarLoadImportDestinations', {
  args: { space: Schema.String },
  messages: [Message.LoadedDestinations],
  execute: ({ space }) => Effect.flatMap(QueryStore, store => attempt(() => store.client().fetchQuery({
    queryKey: ['import-destinations', space], queryFn: () => api.importDestinations(space),
  })).pipe(
    Effect.map(answer => Message.LoadedDestinations({ space, destinations: answer.destinations.map(item => ({ path: item.path, name: item.name })) })),
    Effect.catch(() => Effect.succeed(Message.LoadedDestinations({ space, destinations: null }))),
  )),
});

/** A new retry key for a new input: a retry of the same input sends the same key, so the server does not import twice. */
export const MakeRetryKey = Command.define('SidebarMakeRetryKey', {
  messages: [Message.RetryKeyMade],
  execute: Effect.sync(() => Message.RetryKeyMade({ key: crypto.randomUUID() })),
});

/**
 * Sends the import. It belongs to the session it started in: a result that comes after the session changed, after
 * sign-out or after the dialog closed does nothing. A refusal of the session (401) reaches the session once.
 */
export const StartImport = Command.define('SidebarStartImport', {
  args: { input: ImportInput, target: Schema.String, folder: Schema.String, retryKey: Schema.String, locale: Schema.String },
  messages: [Message.ImportSettled],
  execute: ({ input, target, folder, retryKey, locale }) => Effect.flatMap(QueryStore, store => Effect.promise(async () => {
    const t = translator(locale);
    const other = Message.ImportSettled({ id: null, text: t('ingest.markdown.errors.other') });
    const stamp = captureSession();

    if (!stamp || !isCurrentSession(stamp)) return Message.ImportSettled({ id: null, text: null });
    const body = new FormData();
    const base = { kind: input.kind, name: input.name, targetSpace: target, targetPath: folder, retryKey };
    const first = input.files[0];

    if (input.kind === 'zip' && first) {
      body.append('manifest', JSON.stringify(base));
      body.append('archive', first.file, first.file.name);
    } else {
      body.append('manifest', JSON.stringify({ ...base, files: input.files.map((item, index) => ({ path: item.path, size: item.file.size, field: `file${index}` })) }));
      input.files.forEach((item, index) => body.append(`file${index}`, item.file, `input-${index}`));
    }

    try {
      return await withSessionWork(store.client(), async workSignal => {
        const signal = AbortSignal.any([workSignal, sessionSignal(stamp)]);
        const quiet = Message.ImportSettled({ id: null, text: null });

        if (signal.aborted || !isCurrentSession(stamp)) return quiet;
        const response = await principalFetch('/api/import/markdown', { method: 'POST', body, credentials: 'same-origin', signal }).catch(() => null);

        if (signal.aborted || !isCurrentSession(stamp)) return quiet;

        if (response?.status === 401) signalUnauthorized(stamp);

        if (signal.aborted || !isCurrentSession(stamp)) return quiet;
        const answer = (await response?.json().catch(() => null)) as { id?: string; reasonCode?: string } | null;

        if (signal.aborted || !isCurrentSession(stamp)) return quiet;

        if (response?.status === 201 && answer?.id) return Message.ImportSettled({ id: answer.id, text: null });
        const code = answer?.reasonCode ?? 'other';

        return Message.ImportSettled({ id: null, text: t(`ingest.markdown.errors.${code}`, { defaultValue: t('ingest.markdown.errors.other') }) });
      });
    } catch {
      return isCurrentSession(stamp) ? other : Message.ImportSettled({ id: null, text: null });
    }
  })),
});
