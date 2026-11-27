import { getAsset } from '../assets.js';
import { recoverOcrJobs, claimOcrJob, finishOcrJob, retryOcrJob } from './store.js';
import { extractPdfText, ocrMaxPages } from './extract.js';
import { OcrFailure, ocrFailure } from './errors.js';
import { OCR_SWEEP_INTERVAL_MS } from './limits.js';
import { sweepOcrScratch } from './scratch.js';
import { DeadlineError } from '../indexV2/indexRun.js';
import { withUnitSpan } from '../telemetry.js';

interface Logger { warn(message: string): void }

export function startOcrWorker(log: Logger): () => Promise<void> {
  ocrMaxPages();
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let active: Promise<void> = Promise.resolve();
  let nextSweep = 0;

  const tick = async () => {
    try {
      if (Date.now() >= nextSweep) {
        await withUnitSpan('sotai.ocr.recover', async () => {
          await sweepOcrScratch();
          await recoverOcrJobs();
        });
        nextSweep = Date.now() + OCR_SWEEP_INTERVAL_MS;
      }

      const job = await claimOcrJob();

      if (job) await withUnitSpan('sotai.ocr.job', async () => {
        try {
          const remaining = job.deadline_at.getTime() - Date.now();

          if (remaining <= 0) throw new OcrFailure('PDF processing exceeded its time limit');
          const deadline = AbortSignal.any([abort.signal, AbortSignal.timeout(remaining)]);
          const asset = await getAsset(job.blob_sha256);

          if (!asset) throw new OcrFailure('PDF asset is unavailable', true);
          let result: { text: string } | { error: string };

          try { result = { text: await extractPdfText(asset.data, deadline) }; }
          catch (error) {
            const failure = ocrFailure(error);

            if (failure.retryable) throw failure;
            result = { error: failure.message };
          }

          if (!abort.signal.aborted) await finishOcrJob(job, result);
        } catch (error) {
          if (!abort.signal.aborted) await retryOcrJob(job, ocrFailure(error));
        }
      });
    } catch (error) {
      nextSweep = 0;
      log.warn(error instanceof DeadlineError ? 'OCR claim waited past its deadline; the worker retries' : 'OCR storage is unavailable; recovery will retry');
    } finally {
      if (!abort.signal.aborted) timer = setTimeout(() => { active = tick(); }, 1000);
    }
  };

  active = tick();

  return async () => {
    abort.abort();
    clearTimeout(timer);
    await active;
  };
}
