import { Schema } from 'effect';
import { importReasonCodeSchema } from '@shared/contracts';

const ImportOutcome = Schema.Struct({
  title: Schema.String, reason: Schema.String, reasonCode: Schema.Literals(importReasonCodeSchema.options),
});

export const ImportJob = Schema.Struct({
  id: Schema.String,
  status: Schema.Literals(['queued', 'running', 'done', 'error']),
  total: Schema.Number,
  done: Schema.Number,
  currentTitle: Schema.NullOr(Schema.String),
  error: Schema.NullOr(Schema.String),
  targetSpace: Schema.NullOr(Schema.String),
  warnings: Schema.optional(Schema.Array(Schema.String)),
  boards: Schema.optional(Schema.Number),
  errorCode: Schema.optional(Schema.Literals(['unauthorized', 'forbidden', 'notFound', 'rateLimited', 'unavailable'])),
  report: Schema.optional(Schema.Struct({
    imported: Schema.Array(Schema.Struct({ id: Schema.String, title: Schema.String, url: Schema.String })),
    skipped: Schema.Array(ImportOutcome),
    failed: Schema.Array(ImportOutcome),
  })),
});

export type ImportJob = typeof ImportJob.Type;

export const Model = Schema.Struct({
  subject: Schema.String,
  locale: Schema.String,
  jobId: Schema.String,
  generation: Schema.Number,
  state: Schema.Union([
    Schema.Struct({ _tag: Schema.Literal('Idle') }),
    Schema.Struct({ _tag: Schema.Literal('Loading') }),
    Schema.Struct({ _tag: Schema.Literal('Loaded'), job: ImportJob, pending: Schema.Boolean }),
    Schema.Struct({ _tag: Schema.Literal('RefreshFailed'), job: ImportJob, text: Schema.String, pending: Schema.Boolean }),
    Schema.Struct({ _tag: Schema.Literal('Failed'), text: Schema.String }),
  ]),
});

export type Model = typeof Model.Type;

export const canPoll = (state: Model['state']): state is Extract<Model['state'], { _tag: 'Loaded' | 'RefreshFailed' }> =>
  (state._tag === 'Loaded' || state._tag === 'RefreshFailed') && !state.pending &&
  ['queued', 'running'].includes(state.job.status);
