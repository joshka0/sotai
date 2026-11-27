import { useCallback, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router';
import type { ShellTargets } from '../root/bridge';
import { HeaderProjection } from './HeaderProjection';
import { HistoryMarkdown } from './HistoryMarkdown';
import { Message as ShellMessage, type HeaderInfo, type Model as ShellModel } from './model';
import { SetHeaderInfoContext } from './pageMetadata';
import { PropertiesSlotContext } from '../../header/propertiesSlot';
import { OfflineRuntime } from '../../offline/OfflineRuntime';
import { SetPagePresenceContext, type PagePresencePerson } from '../../presence';
import { PageCrashed } from '../../routes/PageCrashed';
import { AssistantButton } from '../../sidebar/AssistantButton';
import { ErrorBoundary } from '../../ui/ErrorBoundary';

export function ReactIslands({ children, space, shell, targets, routeCurrent, onShellMessage }: {
  children?: ReactNode; space: string; shell: ShellModel; targets: ShellTargets; routeCurrent: boolean;
  onShellMessage: (message: ShellMessage) => void;
}) {
  const location = useLocation();
  const header = shell.header;
  const setHeaderInfo = useCallback((info: HeaderInfo | null) => onShellMessage(ShellMessage.HeaderChanged({ info })), [onShellMessage]);
  const setPagePresence = useCallback((people: PagePresencePerson[] | null) => onShellMessage(ShellMessage.PresenceChanged({ people: people ?? [] })), [onShellMessage]);

  return <>
    {routeCurrent && <HeaderProjection space={space} header={header} onMessage={onShellMessage} />}
    {targets.assistant && createPortal(<AssistantButton />, targets.assistant, 'assistant')}
    {routeCurrent && targets.history && createPortal(<HistoryMarkdown space={space} pagePath={header?.pagePath ?? ''} />, targets.history, 'history')}
    {routeCurrent && targets.content && createPortal(<SetHeaderInfoContext.Provider value={setHeaderInfo}>
      <SetPagePresenceContext.Provider value={setPagePresence}>
        <PropertiesSlotContext.Provider value={targets.properties}>
          <ErrorBoundary resetKey={location.pathname} fallback={(error, reset, eventId) => <PageCrashed onRetry={reset} eventId={eventId} error={error} />}>
            {children}
          </ErrorBoundary>
        </PropertiesSlotContext.Provider>
      </SetPagePresenceContext.Provider>
    </SetHeaderInfoContext.Provider>, targets.content, 'content')}
    <OfflineRuntime />
  </>;
}
