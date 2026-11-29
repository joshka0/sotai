import { Effect } from 'effect';
import { Mount } from 'foldkit';
import { Message } from './message';

/**
 * The name field takes the focus when the form appears. The `autofocus` attribute is not enough: a browser honors it once
 * per document, and the form may appear after a sign out, long after the page loaded.
 */
export const FocusName = Mount.define('InviteFocusName', {
  messages: [Message.EffectFinished],
  execute: ({ element }) => Effect.sync(() => {
    if (element instanceof HTMLElement) element.focus({ preventScroll: true });

    return Message.EffectFinished();
  }),
});
