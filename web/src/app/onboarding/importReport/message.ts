import { Schema } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { ImportJob } from './model';

export const Message = defineMessageUnion({
  ChangedRoute: { jobId: Schema.String },
  Polled: { jobId: Schema.String, generation: Schema.Number },
  LoadedJob: { jobId: Schema.String, generation: Schema.Number, job: ImportJob },
  FailedJob: { jobId: Schema.String, generation: Schema.Number, text: Schema.String },
  AccessDenied: { jobId: Schema.String, generation: Schema.Number, text: Schema.String },
  RequestedNavigation: { url: Schema.String },
  SentNavigation: {},
});

export type Message = typeof Message.Type;
