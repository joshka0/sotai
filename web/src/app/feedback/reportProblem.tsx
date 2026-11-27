import { useEffect, useRef, useState } from 'react';
import { isSentryEnabled } from '../../sentry';
import { ReportProblemDialog } from './ReportProblemDialog';

/**
 * Opens the "Report a problem" dialog from anywhere (an error screen, Excalidraw's help dialog) without threading a
 * callback through the tree. `ReportProblemHost`, mounted once under the router, shows it.
 */
export interface ReportProblemRequest {
  /** The Sentry event of the error being reported; the report is linked to it. */
  eventId?: string;
}

type Listener = (request: ReportProblemRequest) => void;

const listeners = new Set<Listener>();

/** Asks the host to open the dialog. Returns false (and does nothing) while error reporting is not switched on. */
export function requestReportProblem(request: ReportProblemRequest = {}): boolean {
  if (!isSentryEnabled() || listeners.size === 0) return false;

  for (const listener of [...listeners]) listener(request);

  return true;
}

export function ReportProblemHost() {
  const [request, setRequest] = useState<ReportProblemRequest | null>(null);
  const origin = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const listener: Listener = (next) => {
      if (!origin.current?.isConnected) origin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setRequest(next);
    };

    listeners.add(listener);

    return () => {
      listeners.delete(listener);
    };
  }, []);

  return request ? <ReportProblemDialog eventId={request.eventId} onClose={() => {
    const element = origin.current;
    origin.current = null;
    setRequest(null);
    queueMicrotask(() => { if (element?.isConnected && !element.closest('[hidden], [inert]')) element.focus(); });
  }} /> : null;
}
