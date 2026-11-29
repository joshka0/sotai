import { createContext, useContext } from 'react';
import type { AppRoute } from './routes';

export const RouteContext = createContext<AppRoute | null>(null);

export function useAppRoute(): AppRoute | null {
  return useContext(RouteContext);
}

export function useRouteSpace(): string | undefined {
  const route = useAppRoute();

  return route && 'space' in route ? route.space : undefined;
}
