import { Dom, Subscription } from 'foldkit';
import { Message } from './message';
import { type Model } from './model';

export const subscriptions = Subscription.make<Model, Message>()(entry => ({
  focus: entry({}, {
    modelToDependencies: () => ({}),
    dependenciesToStream: () => Dom.streamFromEvent({
      target: () => window, type: 'focus', mapEvent: () => Message.Focused(),
    }),
  }),
}));
