import { z } from 'zod';
import type { ImportReasonCode } from './contentIngest.js';
import type { ImportReportView } from './onboarding.js';

// ---------- Confluence import (round 12) ----------

export const confluenceSourceSchema = z.object({
  pageUrl: z.string().min(1),
  auth: z.object({ kind: z.enum(['pat', 'basic']), token: z.string().min(1), email: z.string().optional() }),
  targetSpace: z.string().optional(),
  targetPath: z.string().default(''),
  includeChildren: z.boolean().default(true),
});

export type ConfluenceSource = z.infer<typeof confluenceSourceSchema>;

/**
 * The common import job (ADR 0015, ADR 0019): GET /api/import/jobs/:id for a
 * Confluence or a Markdown import. `reasonCode` names why a job ended in
 * `error`; `report` is the D6 projection, with no source paths or hashes.
 */
export interface ImportJob {
  report: ImportReportView;
  sourceKind: 'markdown' | 'confluence';
  reasonCode: ImportReasonCode | null;
  id: string;
  status: 'queued' | 'running' | 'done' | 'error';
  total: number;
  done: number;
  currentTitle: string | null;
  error: string | null;
  targetSpace: string | null;
  /** Non-blocking remarks: an unknown stampId, an unresolved link, a removed imported id. */
  warnings: string[];
  /** Round 24: how many whiteboards were carried over in this run. */
  boards?: number;
  /**
   * Set only when `error` originates from a failed Confluence REST/download
   * call (server/confluenceImport.ts's confluenceGet/confluenceGetBinary) —
   * lets the client show a human, localized explanation instead of the raw
   * "Confluence API 401 Unauthorized for ..." text, while `error` itself
   * keeps the full technical detail for diagnosis (logs, "show details").
   * Absent for any other failure (bad target space, conversion bug, ...),
   * which keeps rendering `error` as-is exactly like before this field existed.
   */
  errorCode?: 'unauthorized' | 'forbidden' | 'notFound' | 'rateLimited' | 'unavailable';
}
