import { Schema } from 'effect';
import { Placement } from './placement';

export const ExportFormat = Schema.Literals(['md', 'pdf', 'docx', 'yaml']);

export type ExportFormat = typeof ExportFormat.Type;

export const EXPORT_FORMATS: ReadonlyArray<ExportFormat> = ['md', 'pdf', 'docx', 'yaml'];

/** What a settled export says in the panel. A warning is a download that came back cut short; the file still saved. */
export const ExportFeedback = Schema.Struct({ tone: Schema.Literals(['warning', 'error']), text: Schema.String, detail: Schema.NullOr(Schema.String) });

export const ExportOutcome = Schema.Union([
  Schema.Struct({ _tag: Schema.Literal('Clean') }),
  Schema.Struct({ _tag: Schema.Literal('Truncated'), text: Schema.String, detail: Schema.NullOr(Schema.String) }),
  Schema.Struct({ _tag: Schema.Literal('Failed'), text: Schema.String }),
]);

export const Export = Schema.Struct({
  /** Where the panel is open, or null. */
  open: Schema.NullOr(Placement),
  pending: Schema.NullOr(ExportFormat),
  children: Schema.Boolean,
  /** The table view the export asks for. It starts at the active view each time the panel opens. */
  viewId: Schema.NullOr(Schema.String),
  feedback: Schema.NullOr(ExportFeedback),
});

export type Export = typeof Export.Type;

export const initExport: Export = { open: null, pending: null, children: false, viewId: null, feedback: null };
