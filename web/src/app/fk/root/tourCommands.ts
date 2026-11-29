// The guided tour's server work, as a command of the root (ADR 0050).
import { Effect } from 'effect';
import { Command } from 'foldkit';
import { api } from '../../api';
import { attempt } from '../attempt';
import { Message } from './message';

/**
 * Saves that this person has had the welcome offer (hint `welcome-tour`), so no browser offers it again. The root
 * hides the offer at once (`welcomeDismissed`); the next session read brings the saved hint. When the save fails,
 * the offer stays away in this page only and comes back on the next visit: the safe side for a one-time offer.
 */
export const SaveWelcomeHint = Command.define('RootSaveWelcomeHint', {
  messages: [Message.EffectFinished],
  execute: attempt(() => api.updateMyPreferences({ dismissHint: 'welcome-tour' })).pipe(
    Effect.match({ onFailure: () => Message.EffectFinished(), onSuccess: () => Message.EffectFinished() }),
  ),
});
