import { type Update } from 'foldkit';
import { LoadClient, SendAnswer } from './command';
import { Message } from './message';
import { type Model } from './model';

type Result = Update.Return<Model, Message>;

export const init = (): Result => ({
  model: { client: { _tag: 'Loading' }, answer: { _tag: 'Idle' } },
  commands: [LoadClient()],
});

export const update = (model: Model, message: Message): Result => Message.match<Result>(message, {
  InvalidRequest: () => ({ model: { ...model, client: { _tag: 'Invalid' } } }),
  LoadedClient: ({ clientId, name, scopes }) => ({ model: { ...model, client: { _tag: 'Ready', clientId, name, scopes } } }),
  FailedClient: ({ failure }) => ({ model: { ...model, client: { _tag: 'Failed', failure } } }),
  Answer: ({ accept }) => {
    const answer = model.answer._tag;

    if (model.client._tag !== 'Ready' || (answer !== 'Idle' && answer !== 'Failed')) return { model };

    return { model: { ...model, answer: { _tag: 'Pending' } }, commands: [SendAnswer({ accept })] };
  },
  Answered: () => ({ model: { ...model, answer: { _tag: 'Answered' } } }),
  FailedAnswer: ({ failure }) => ({ model: { ...model, answer: { _tag: 'Failed', failure } } }),
});
