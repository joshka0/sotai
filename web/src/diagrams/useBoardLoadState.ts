import { useState } from 'react';
import type { ExcalidrawInitialDataState } from '@excalidraw/excalidraw/types';
import { useConnectivity } from '../app/offline/reactConnectivity';

type LoadState =
  | { status: 'loading' }
  | {
      status: 'ready';
      initialData: ExcalidrawInitialDataState;
      isNew: boolean;
      editable: boolean;
      /**
       * The page's own `path`/`title` (PageMeta). Used only to name PNG/SVG
       * exports (exportFilename.ts); '' is a safe default (exportFilename
       * falls back to a generic name), so missing metadata never breaks the
       * load. On the collab path these can arrive AFTER 'ready' (the scene
       * itself never waits on this fetch — see the module docblock) and get
       * folded in later; see the metadata effect below.
       */
      path: string;
      title: string;
    }
  | { status: 'error'; reason: 'unauthorized' | 'invalid-link' | 'failed' };


export function useBoardLoadState() {
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const connectivity = useConnectivity();
  const [reloadTick, setReloadTick] = useState(0);

  return { load, setLoad, connectivity, reloadTick, setReloadTick };
}
