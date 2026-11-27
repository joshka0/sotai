import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { downloadBlob } from '../../../diagrams/download';
import { fetchPageExport, isChromiumUnavailable } from '../../export/pageExport';
import { Message } from './message';
import { ExportFormat } from './exportModel';
import { errorText, textOf } from './text';

/** A pdf the host cannot make has its own words: the remedy is an administrator's. */
const failure = (locale: string, error: unknown, format: ExportFormat): string =>
  format === 'pdf' && isChromiumUnavailable(error) ? textOf(locale)('export.pdfUnavailable') : errorText(locale, error, 'export.failed');

/** `pages` and not `count`: i18next takes `count` as the plural selector and would look for another key. */
const truncation = (locale: string, reason: string, pageCount: number | null): string =>
  textOf(locale)(['pages', 'bytes', 'rows'].includes(reason) ? `export.truncated.${reason}` : 'export.truncated.generic', { pages: pageCount ?? '?' });

/**
 * Fetches one export and saves it. The file never enters a Message: the answer says only whether it was whole, cut
 * short, or failed. A failure is written to the console as well, for a support report.
 */
export const ExportPage = Command.define('HeaderExportPage', {
  args: { pageId: Schema.String, format: ExportFormat, children: Schema.Boolean, view: Schema.NullOr(Schema.String), path: Schema.String, title: Schema.String, locale: Schema.String },
  messages: [Message.ExportSettled],
  execute: ({ pageId, format, children, view, path, title, locale }) => Effect.tryPromise({
    try: async () => {
      const result = await fetchPageExport(pageId, format, { children, ...(view === null ? {} : { view }) }, { path, title });
      downloadBlob(result.blob, result.filename);

      return result;
    },
    catch: error => error,
  }).pipe(
    Effect.map(result => Message.ExportSettled({ pageId, outcome: result.truncation
      ? { _tag: 'Truncated', text: truncation(locale, result.truncation.reason, result.pageCount), detail: result.truncation.detail ?? null } : { _tag: 'Clean' } })),
    Effect.catch(error => Effect.sync(() => {
      console.error(`page export (${format}) failed`, error);

      return Message.ExportSettled({ pageId, outcome: { _tag: 'Failed', text: failure(locale, error, format) } });
    })),
  ),
});
