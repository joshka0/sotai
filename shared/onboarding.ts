import { z } from 'zod';
import { importReasonCodeSchema } from './contentIngest.js';

export const hintIdSchema = z.enum(['ask-ai', 'graph', 'table', 'welcome-tour']);

export type HintId = z.infer<typeof hintIdSchema>;

const outcomeSchema = z.object({ title: z.string(), reason: z.string(), reasonCode: importReasonCodeSchema });

/** An import report as a job stores it (ADR 0015). Titles are safe labels; there are no source paths or hashes (D6). */
export const importReportSchema = z.object({
  imported: z.array(z.object({ id: z.string(), title: z.string(), url: z.string() })),
  skipped: z.array(outcomeSchema),
  failed: z.array(outcomeSchema),
});

export type ImportReport = z.infer<typeof importReportSchema>;

export type ImportOutcome = z.infer<typeof outcomeSchema>;

/** Report totals: the first three equal their list lengths; attachments and bytes count distinct accepted source files. */
export interface ImportCounts { imported: number; skipped: number; failed: number; attachments: number; bytes: number }

/** The report as GET /api/import/jobs/:id returns it. */
export type ImportReportView = ImportReport & { counts: ImportCounts };
