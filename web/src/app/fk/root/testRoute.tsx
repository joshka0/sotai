import { useMemo, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { IslandBridge } from './bridge';
import { routeFor } from './routes';
import { RouteContext } from './RouteContext';
import { MetadataContext } from './metadata';

export function TestRouteProvider({ children }: { children: ReactNode }) {
  const location = useLocation();

  return <RouteContext.Provider value={routeFor(location.pathname, location.search, location.hash, null)}>{children}</RouteContext.Provider>;
}

export function TestTitleProvider({ children }: { children: ReactNode }) {
  const bridge = useMemo(() => {
    const value = new IslandBridge();
    const language = document.documentElement.lang;
    value.bind(event => {
      if (event._tag === 'TitleChanged') document.title = event.title;

      if (event._tag === 'SiteLanguageChanged') document.documentElement.lang = event.language ?? language;
    });

    return value;
  }, []);

  return <MetadataContext.Provider value={{ bridge, lifetime: 1 }}>{children}</MetadataContext.Provider>;
}
