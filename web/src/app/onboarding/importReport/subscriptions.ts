import { Schema, Stream } from 'effect';
import { Subscription } from 'foldkit';
import { Message } from './message';
import { canPoll, type Model } from './model';

export const subscriptions = Subscription.make<Model, Message>()(entry => ({
  poll: entry({ jobId: Schema.String, generation: Schema.Number, active: Schema.Boolean }, {
    modelToDependencies: model => ({
      jobId: model.jobId,
      generation: model.generation,
      active: canPoll(model.state),
    }),
    dependenciesToStream: ({ jobId, generation, active }) => active
      ? Stream.tick('1 second').pipe(Stream.drop(1), Stream.map(() => Message.Polled({ jobId, generation })))
      : Stream.empty,
  }),
}));
