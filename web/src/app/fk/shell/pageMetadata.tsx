import { createContext, useContext, useEffect } from 'react';
import type { HeaderInfo } from './model';

export const SetHeaderInfoContext = createContext<(info: HeaderInfo | null) => void>(() => {});

export function useSetHeaderInfo(info: HeaderInfo | null) {
  const setInfo = useContext(SetHeaderInfoContext);
  const tableKey = info?.table ? `${info.table.activeViewId}\u0000${info.table.views.map(v => `${v.id}:${v.name}`).join('\u0000')}` : undefined;
  useEffect(() => {
    setInfo(info);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info?.pageId, info?.pagePath, info?.title, info?.icon, info?.fileActions, tableKey, setInfo]);
  useEffect(() => () => setInfo(null), [setInfo]);
}
