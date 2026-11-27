import { createContext, useContext, type ReactNode } from 'react';
import type { User } from '@shared/contracts';
import type { Model } from './model';

export interface SessionProjection {
  model: Model;
  refresh: () => void;
  logout: () => void;
  acceptInvite: (url: string, userId: string) => boolean;
  confirmUser: (user: User) => void;
  isCurrent: () => boolean;
}

const SessionContext = createContext<SessionProjection | null>(null);

export function SessionProjectionProvider({ value, children }: { value: SessionProjection; children: ReactNode }) {
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSessionProjection(): SessionProjection {
  const value = useContext(SessionContext);

  if (!value) throw new Error('Session projection is unavailable');

  return value;
}

export function useSessionState() {
  const { model } = useSessionProjection();

  return model.phase._tag === 'Authenticated' || model.phase._tag === 'Guest' ? model.phase.state : undefined;
}
