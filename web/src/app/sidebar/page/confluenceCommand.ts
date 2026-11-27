import type { ConfluenceCredentialInfo, ConfluenceImportRequest, ImportJob } from '@shared/contracts';
import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { api } from '../../api';
import { type ImportJobValue } from './accountSchemas';
import { toast } from './command';
import { errorMessage, translator } from './createCommands';
import { Message } from './message';
import { QueryStore } from './store';
import { attempt } from '../../fk/attempt';

/** The id of the token field. The token stays in that input: a Model, a Message or a Command argument would carry it into DevTools. */
export const CONFLUENCE_TOKEN_INPUT = 'sidebar-confluence-token';

const CREDENTIALS_KEY = ['confluence-credentials'] as const;

const POLL_MS = 1000;

const toCredential = (item: ConfluenceCredentialInfo) => ({
  id: item.id, host: item.host, kind: item.kind, label: item.label, createdAt: item.createdAt, ...(item.email ? { email: item.email } : {}),
});

const toJob = (job: ImportJob): ImportJobValue => ({
  id: job.id, status: job.status, total: job.total, done: job.done, currentTitle: job.currentTitle, error: job.error, targetSpace: job.targetSpace,
  ...(job.errorCode ? { errorCode: job.errorCode } : {}),
});

/** The saved credentials, read again each time. Any failure, a 404 included, is the null answer: the list is "not live". */
export const LoadConfluenceCredentials = Command.define('SidebarLoadConfluenceCredentials', {
  messages: [Message.LoadedConfluenceCredentials],
  execute: Effect.flatMap(QueryStore, store => attempt(() => store.client().fetchQuery({ queryKey: [...CREDENTIALS_KEY], queryFn: () => api.getConfluenceCredentials(), staleTime: 0, retry: false })).pipe(
    Effect.flatMap(answer => Effect.try(() => answer.credentials.map(toCredential))),
    Effect.map(credentials => Message.LoadedConfluenceCredentials({ credentials })),
    Effect.catch(() => Effect.succeed(Message.LoadedConfluenceCredentials({ credentials: null }))),
  )),
});

export const DeleteConfluenceCredential = Command.define('SidebarDeleteConfluenceCredential', {
  args: { id: Schema.String, locale: Schema.String },
  messages: [Message.ConfirmSettled],
  execute: ({ id, locale }) => attempt(() => api.deleteConfluenceCredential(id)).pipe(
    Effect.as(Message.ConfirmSettled({ kind: 'credential', ok: true })),
    Effect.catch(error => toast(errorMessage(locale, error, 'git.confluenceCredentials.deleteFailed'), 'error').pipe(Effect.as(Message.ConfirmSettled({ kind: 'credential', ok: false })))),
  ),
});

/**
 * Starts the import. A saved credential goes by its id. Typed credentials are read here from the token input, and the
 * request sends them: the arguments hold no token. A refusal comes back as a sentence for the dialog.
 */
export const StartConfluenceImport = Command.define('SidebarStartConfluenceImport', {
  args: {
    pageUrl: Schema.String, credentialId: Schema.NullOr(Schema.String), authKind: Schema.Literals(['pat', 'basic']), email: Schema.String, save: Schema.Boolean,
    targetSpace: Schema.String, targetPath: Schema.String, includeChildren: Schema.Boolean, locale: Schema.String,
  },
  messages: [Message.ConfluenceImportStarted],
  execute: ({ pageUrl, credentialId, authKind, email, save, targetSpace, targetPath, includeChildren, locale }) => Effect.gen(function* () {
    const base = { pageUrl, targetPath, includeChildren, ...(targetSpace === '' ? {} : { targetSpace }) };
    let body: ConfluenceImportRequest;

    if (credentialId) body = { ...base, credentialId };
    else {
      const input = document.getElementById(CONFLUENCE_TOKEN_INPUT);
      const token = input instanceof HTMLInputElement ? input.value.trim() : '';

      if (token === '' || (authKind === 'basic' && email === '')) return Message.ConfluenceImportStarted({ id: null, text: translator(locale)('import.errors.required') });
      body = { ...base, auth: authKind === 'pat' ? { kind: 'pat', token } : { kind: 'basic', token, email }, save };
    }

    const created = yield* attempt(() => api.startConfluenceImport(body));

    // A fresh save shows up the next time the credentials are read.
    if (!credentialId && save) yield* Effect.flatMap(QueryStore, store => Effect.promise(() => store.client().invalidateQueries({ queryKey: [...CREDENTIALS_KEY] })));

    return Message.ConfluenceImportStarted({ id: created.id, text: null });
  }).pipe(Effect.catch(error => Effect.succeed(Message.ConfluenceImportStarted({ id: null, text: errorMessage(locale, error, 'import.errors.generic') })))),
});

/**
 * Reads the job once, a second after the last read (at once for the first). A failed read answers null and the
 * dialog reads again. The dialog asks for the next read only while the job runs and the dialog is open.
 */
export const PollImportJob = Command.define('SidebarPollImportJob', {
  args: { id: Schema.String, wait: Schema.Boolean },
  messages: [Message.PolledImportJob],
  execute: ({ id, wait }) => (wait ? Effect.sleep(`${POLL_MS} millis`) : Effect.void).pipe(
    Effect.andThen(() => attempt(() => api.getImportJob(id))),
    Effect.map(job => Message.PolledImportJob({ id, job: toJob(job) })),
    Effect.catch(() => Effect.succeed(Message.PolledImportJob({ id, job: null }))),
  ),
});
