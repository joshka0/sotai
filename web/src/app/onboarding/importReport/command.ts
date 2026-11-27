import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import i18next from 'i18next';
import { ApiError } from '../../api';
import { apiErrorText } from '../../errorText';
import { NavigationEffect } from '../../fk/uiEffects';
import { ImportJobs } from './importJobs';
import { Message } from './message';

export const Navigate = Command.define('Navigate', {
  args: { url: Schema.String },
  messages: [Message.SentNavigation],
  execute: ({ url }) => Effect.flatMap(NavigationEffect, service => service.navigate(url)).pipe(Effect.as(Message.SentNavigation())),
});

export const LoadImportJob = Command.define('LoadImportJob', {
  args: { jobId: Schema.String, generation: Schema.Number, locale: Schema.String },
  messages: [Message.LoadedJob, Message.FailedJob, Message.AccessDenied],
  execute: ({ jobId, generation, locale }) => Effect.gen(function* () {
    const jobs = yield* ImportJobs;
    const job = yield* jobs.load(jobId);

    return Message.LoadedJob({ jobId, generation, job });
  }).pipe(Effect.catch((error) => {
    const t = i18next.getFixedT(locale, 'app');
    const translate = (key: string, values?: Record<string, unknown>) => String(t(key, values));

    const text = error._tag === 'ImportJobRequestFailed'
      ? apiErrorText(translate, error.cause, 'errors.status.unknown')
      : translate('errors.status.unknown');

    const denied = error._tag === 'ImportJobRequestFailed' && error.cause instanceof ApiError &&
      (error.cause.status === 401 || error.cause.status === 403);

    return Effect.succeed(denied
      ? Message.AccessDenied({ jobId, generation, text })
      : Message.FailedJob({ jobId, generation, text }));
  })),
});
