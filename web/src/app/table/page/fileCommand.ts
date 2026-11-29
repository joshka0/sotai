import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import type { TableColumn, TableDoc, TableRow } from '@shared/contracts';
import { downloadBlob } from '../../../diagrams/download';
import { type ExportFormat, exportFilename, exportMime, serializeExport } from '../../../tables/export';
import { Message } from './message';
import { attempt } from '../../fk/attempt';

const Opaque = <T>() => Schema.declare((_: unknown): _ is T => true);

/** The title of the table: the first heading above it, or `table`. */
export const tableTitle = (doc: TableDoc): string => doc.head.match(/^#\s+(.+)$/m)?.[1] ?? 'table';

export const DownloadText = Command.define('DownloadNativeTableText', {
  args: { title: Schema.String, format: Schema.String, text: Schema.String },
  messages: [Message.Completed],
  execute: ({ title, format, text }) => Effect.sync(() => {
    downloadBlob(new Blob([text], { type: exportMime(format as ExportFormat) }), exportFilename(title, format as ExportFormat));

    return Message.Completed();
  }),
});

/** Serialises and downloads in one effect, so a failure of either reaches the menu as a failed export. */
export const RunExport = Command.define('RunNativeTableExport', {
  args: { format: Schema.String, doc: Opaque<TableDoc>(), rows: Opaque<ReadonlyArray<TableRow>>(), columns: Opaque<ReadonlyArray<TableColumn>>(), includeIds: Schema.Boolean },
  messages: [Message.FinishedExport, Message.FailedExport],
  execute: ({ format, doc, rows, columns, includeIds }) => Effect.try(() => {
    const kind = format as ExportFormat;
    const text = serializeExport(kind, { doc, rows: [...rows], columns: [...columns], includeIds });
    downloadBlob(new Blob([text], { type: exportMime(kind) }), exportFilename(tableTitle(doc), kind));
  }).pipe(Effect.as(Message.FinishedExport({ format })), Effect.catch(() => Effect.succeed(Message.FailedExport({ format })))),
});

const FEEDBACK_MS = 2500;

export const WaitExportFeedback = Command.define('WaitNativeTableExportFeedback', {
  args: { generation: Schema.Number },
  messages: [Message.ClearedExportFeedback],
  execute: ({ generation }) => Effect.sleep(FEEDBACK_MS).pipe(Effect.as(Message.ClearedExportFeedback({ generation }))),
});

export const CopyRowLink = Command.define('CopyNativeTableRowLink', {
  args: { rowId: Schema.String },
  messages: [Message.Completed, Message.CopyFailed],
  execute: ({ rowId }) => attempt(() => navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}?row=${encodeURIComponent(rowId)}`)).pipe(
    Effect.as(Message.Completed()), Effect.catch(() => Effect.succeed(Message.CopyFailed())),
  ),
});

export const ReadClipboard = Command.define('ReadNativeTableClipboard', {
  messages: [Message.Pasted, Message.CopyFailed],
  execute: attempt(() => navigator.clipboard.readText()).pipe(
    Effect.map(text => Message.Pasted({ text })), Effect.catch(() => Effect.succeed(Message.CopyFailed())),
  ),
});
