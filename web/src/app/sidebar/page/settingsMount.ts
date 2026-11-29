import { Effect, Queue, Stream } from 'effect';
import { Mount } from 'foldkit';
import { getSettings, subscribeSettings } from '../../settingsStore';
import { Message } from './message';

/**
 * Keeps the sidebar's browser mirror and an open Settings dialog in step with `settingsStore`.
 * Mounted for the sidebar's lifetime: choices from the quick switcher reach the mirror too.
 */
export const WatchSettings = Mount.defineStream('SidebarWatchSettings', {
  messages: [Message.SettingsChanged],
  execute: () => Stream.callback<typeof Message.SettingsChanged.Type>(queue => Effect.acquireRelease(Effect.sync(() => {
    const send = () => Queue.offerUnsafe(queue, Message.SettingsChanged(getSettings()));
    send();

    return subscribeSettings(send);
  }), stop => Effect.sync(stop)).pipe(Effect.flatMap(() => Effect.never))),
});
