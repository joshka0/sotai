import { Effect } from 'effect';
import { Mount } from 'foldkit';
import { Message } from './message';

/** The name field of a dialog is selected whenever it takes focus, so typing replaces the default name. */
export const SelectOnFocus = Mount.define('SidebarSelectOnFocus', {
  messages: [Message.EffectFinished],
  execute: ({ element }) => Effect.gen(function* () {
    if (!(element instanceof HTMLInputElement)) return Message.EffectFinished();
    yield* Effect.acquireRelease(Effect.sync(() => {
      const select = () => element.select();
      element.addEventListener('focus', select);

      if (document.activeElement === element) select();

      return () => element.removeEventListener('focus', select);
    }), release => Effect.sync(release));

    return Message.EffectFinished();
  }),
});
