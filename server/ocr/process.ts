import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { OCR_COMMAND_TIMEOUT_MS } from './limits.js';
import { OcrFailure } from './errors.js';

const exec = promisify(execFile);

// macOS supports CPU/file limits but rejects address-space limits. Linux enforces
// the memory limit here; the deployment's pod memory limit is the outer bound.
const launcher = `ulimit -c 0 && ulimit -t 20 && ulimit -f 131072 && ${
  process.platform === 'linux' ? 'ulimit -v 524288 && ' : ''}exec "$@"`;

export async function runPdfTool(command: 'pdfinfo' | 'pdftoppm' | 'tesseract', args: string[], signal: AbortSignal): Promise<string> {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(OCR_COMMAND_TIMEOUT_MS)]);
  const env: NodeJS.ProcessEnv = { PATH: process.env.PATH, OMP_THREAD_LIMIT: '1', LC_ALL: 'C' };

  if (process.env.TESSDATA_PREFIX) env.TESSDATA_PREFIX = process.env.TESSDATA_PREFIX;

  try {
    return (await exec('/bin/sh', ['-c', launcher, 'sotai-ocr', command, ...args], {
      signal: deadline, killSignal: 'SIGKILL', maxBuffer: 2 * 1024 * 1024, env,
    })).stdout;
  } catch (error) {
    if (deadline.aborted) throw new OcrFailure('PDF processing exceeded its time limit', true);

    if (error instanceof Error && 'code' in error && error.code === 'ENOSPC') {
      throw new OcrFailure('PDF processing could not obtain temporary storage', true);
    }

    throw new OcrFailure(`${command} could not process this PDF`);
  }
}
