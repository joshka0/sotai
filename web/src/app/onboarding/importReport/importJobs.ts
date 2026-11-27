import { Context, Effect, Layer, Schema } from 'effect';
import { importReportSchema } from '@shared/contracts';
import { request } from '../../api-request';
import { ImportJob } from './model';

export class ImportJobRequestFailed extends Schema.TaggedError<ImportJobRequestFailed>()('ImportJobRequestFailed', {
  cause: Schema.Unknown,
}) {}

export class ImportJobInvalid extends Schema.TaggedError<ImportJobInvalid>()('ImportJobInvalid', {}) {}

export class ImportJobs extends Context.Service<ImportJobs, {
  load: (jobId: string) => Effect.Effect<ImportJob, ImportJobRequestFailed | ImportJobInvalid>;
}>()('sotai/onboarding/ImportJobs') {
  static readonly layer = Layer.succeed(ImportJobs, ImportJobs.of({
    load: (jobId) => Effect.gen(function* () {
      const response = yield* Effect.tryPromise({
        try: (signal) => request<unknown>(`/api/import/jobs/${encodeURIComponent(jobId)}`, { signal }),
        catch: (cause) => new ImportJobRequestFailed({ cause }),
      });

      const job = yield* Schema.decodeUnknownEffect(ImportJob)(response).pipe(
        Effect.mapError(() => new ImportJobInvalid()),
      );

      if (job.id !== jobId || (job.report !== undefined && !importReportSchema.safeParse(job.report).success)) {
        return yield* new ImportJobInvalid();
      }

      return job;
    }),
  }));
}
