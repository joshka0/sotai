import { Schema } from 'effect';
import { Placement } from './placement';
import { ExportFormat, ExportOutcome } from './exportModel';

export const exportMessages = {
  ExportToggled: { placement: Placement },
  ExportClosed: { restoreFocus: Schema.Boolean },
  ExportChildren: { value: Schema.Boolean },
  ExportView: { value: Schema.String },
  ExportRequested: { format: ExportFormat },
  ExportSettled: { pageId: Schema.String, outcome: ExportOutcome },
} as const;
