export class OcrFailure extends Error {
  constructor(message: string, readonly retryable = false) { super(message); }
}

/** Only these fixed messages cross into stored status and MCP responses. */
export function ocrFailure(error: unknown): OcrFailure {
  if (error instanceof OcrFailure) return error;
  const code = error instanceof Error && 'code' in error ? error.code : undefined;

  if (code === 'ENOSPC' || code === 'EDQUOT') {
    return new OcrFailure('PDF processing could not obtain temporary storage', true);
  }

  if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
    return new OcrFailure('PDF processing exceeded its time limit', true);
  }

  return new OcrFailure('PDF processing failed', true);
}
