import type { Update } from 'foldkit';
import type { NavigationEffect } from '../uiEffects';
import { emptyFilters } from '../../admin/activity/wire';
import { LoadActivity, LoadPeople, OpenActivityLink } from './command';
import { Message, type Model } from './model';

type Result = Update.Return<Model, Message, NavigationEffect>;

const load = (model: Model): Result => {
  const next: Model = { ...model, sequence: model.sequence + 1, list: { _tag: 'Loading' } };

  return { model: next, commands: [LoadActivity({ sequence: next.sequence, filters: next.filters, cursor: next.cursor })] };
};

export function init(locale: string, isAdmin: boolean): Result {
  if (!isAdmin) return { model: { locale, draft: emptyFilters(), filters: emptyFilters(), cursor: null, sequence: 0, people: { _tag: 'Loading', sequence: 0 }, list: { _tag: 'Forbidden' } } };
  const result = load({ locale, draft: emptyFilters(), filters: emptyFilters(), cursor: null, sequence: 0, people: { _tag: 'Loading', sequence: 0 }, list: { _tag: 'Loading' } });

  return { ...result, commands: [...(result.commands ?? []), LoadPeople({ sequence: 0 })] };
}

export const update = (model: Model, message: Message): Result => Message.match<Result>(message, {
  Edited: ({ field, value }) => ({ model: { ...model, draft: { ...model.draft, [field]: value } } }),
  Apply: () => load({ ...model, filters: model.draft, cursor: null }),
  Reset: () => load({ ...model, filters: emptyFilters(), draft: emptyFilters(), cursor: null }),
  Retry: () => {
    const sequence = model.people.sequence + 1;
    const result = load({ ...model, people: { _tag: 'Loading', sequence } });

    return { ...result, commands: [...(result.commands ?? []), LoadPeople({ sequence })] };
  },
  Next: () => model.people._tag === 'Ready' && model.list._tag === 'Ready' && model.list.answer.nextCursor ? load({ ...model, cursor: model.list.answer.nextCursor }) : { model },
  Loaded: ({ sequence, answer }) => sequence === model.sequence ? { model: { ...model, list: { _tag: 'Ready', answer } } } : { model },
  Failed: ({ sequence }) => sequence === model.sequence ? { model: { ...model, list: { _tag: 'Failed' } } } : { model },
  Navigate: ({ url }) => ({ model, commands: [OpenActivityLink({ url })] }),
  EffectFinished: () => ({ model }),
  People: ({ sequence, people }) => sequence === model.people.sequence ? { model: { ...model, people: { _tag: 'Ready', sequence, users: people } } } : { model },
  FailedPeople: ({ sequence }) => sequence === model.people.sequence ? { model: { ...model, people: { _tag: 'Failed', sequence } } } : { model },
});
