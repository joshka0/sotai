import { useEffect, useRef, useState } from 'react';
import { isAssignedPageId } from '../app/offline/events';
import type { EditorMode } from './index';

/** Keep the chosen mode when the server assigns an id to the open local page. */
export function useEditorMode(pageId: string, readOnly: boolean | undefined, defaultMode: EditorMode) {
  const [chosen, setChosen] = useState(defaultMode);
  const previous = useRef(pageId);
  useEffect(() => {
    if (!isAssignedPageId(previous.current, pageId)) setChosen(defaultMode);
    previous.current = pageId;
  }, [pageId, defaultMode]);

  return [readOnly ? 'reading' : chosen, setChosen] as const;
}
