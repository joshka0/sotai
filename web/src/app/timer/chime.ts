import { useSyncExternalStore } from 'react';
import { audioReady, subscribeAudio } from './chimeAudio';

export * from './chimeAudio';

/** True while a chime could NOT be heard because the browser still blocks audio (drives the muted icon). */
export function useAudioLocked(): boolean {
  return useSyncExternalStore(
    subscribeAudio,
    () => !audioReady(),
    () => false,
  );
}
