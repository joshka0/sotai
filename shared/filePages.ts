import { z } from 'zod';

export const pdfOcrFields = {
  ocrStatus: z.enum(['pending', 'running', 'done', 'failed']),
  ocrText: z.string(),
  ocrError: z.string().nullable(),
};

export type PdfOcr = z.infer<z.ZodObject<typeof pdfOcrFields>>;

/** The three formats a kind:'office' page can be — never a fourth. */
export const officeFormatSchema = z.enum(['docx', 'xlsx', 'pptx']);

export type OfficeFormat = z.infer<typeof officeFormatSchema>;

/**
 * `notes/report.docx` -> 'docx', `notes/Book1.XLSX` -> 'xlsx' (case-insensitive,
 * same rule every other extension check in this codebase follows), anything
 * else -> undefined. The one source of truth for "which office format is
 * this path" — server/storage.ts's indexer and the web viewer both call this
 * rather than re-deriving it from the extension themselves.
 */
export function officeFormat(relPath: string): OfficeFormat | undefined {
  const lower = relPath.toLowerCase();

  if (lower.endsWith('.docx')) return 'docx';

  if (lower.endsWith('.xlsx')) return 'xlsx';

  if (lower.endsWith('.pptx')) return 'pptx';

  return undefined;
}
