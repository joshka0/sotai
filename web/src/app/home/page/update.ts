import { type Update } from 'foldkit';
import { Message } from './message';
import { type Model } from './model';

type Result = Update.Return<Model, Message>;

export const init = (): Result => ({ model: { list: { _tag: 'Loading' } } });

/** The redirect happens once: after it, a later list does not move the screen again. The root sends the navigation. */
export const update = (model: Model, message: Message): Result => Message.match<Result>(message, {
  ListChanged: ({ listing }) => {
    if (model.list._tag === 'Redirecting') return { model };

    if (listing._tag !== 'Ready') return { model: { list: { _tag: listing._tag } } };

    return { model: { list: listing.target === null ? { _tag: 'Empty', firstRun: listing.firstRun } : { _tag: 'Redirecting', space: listing.target } } };
  },
});
