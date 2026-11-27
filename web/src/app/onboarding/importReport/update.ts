import type { Update } from 'foldkit';
import { LoadImportJob, Navigate } from './command';
import type { NavigationEffect } from '../../fk/uiEffects';
import { type ImportJobs } from './importJobs';
import { Message } from './message';
import { canPoll, type Model } from './model';

export const update = (model: Model, message: Message): Update.Return<Model, Message, ImportJobs | NavigationEffect> =>
  Message.match<Update.Return<Model, Message, ImportJobs | NavigationEffect>>(message, {
    ChangedRoute: ({ jobId }) => {
      const generation = model.generation + 1;

      return {
        model: { ...model, jobId, generation, state: { _tag: 'Loading' } },
        commands: [LoadImportJob({ jobId, generation, locale: model.locale })],
      };
    },
    Polled: ({ jobId, generation }) => {
      const state = model.state;

      if (jobId !== model.jobId || generation !== model.generation || !canPoll(state)) return { model };

      return {
        model: { ...model, state: { ...state, pending: true } },
        commands: [LoadImportJob({ jobId, generation, locale: model.locale })],
      };
    },
    LoadedJob: ({ jobId, generation, job }) => jobId !== model.jobId || generation !== model.generation
      ? { model }
      : { model: { ...model, state: { _tag: 'Loaded', job, pending: false } } },
    FailedJob: ({ jobId, generation, text }) => {
      if (jobId !== model.jobId || generation !== model.generation) return { model };
      const state = model.state;

      return { model: { ...model, state: state._tag === 'Loaded' || state._tag === 'RefreshFailed'
        ? { _tag: 'RefreshFailed', job: state.job, text, pending: false }
        : { _tag: 'Failed', text } } };
    },
    AccessDenied: ({ jobId, generation, text }) => jobId !== model.jobId || generation !== model.generation
      ? { model }
      : { model: { ...model, state: { _tag: 'Failed', text } } },
    RequestedNavigation: ({ url }) => ({ model, commands: [Navigate({ url })] }),
    SentNavigation: () => ({ model }),
  });
