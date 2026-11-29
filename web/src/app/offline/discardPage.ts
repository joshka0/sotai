import { assertPrincipalActive } from '../expectedPrincipal';
import type { QueryClient } from '@tanstack/react-query';
import { discardLocalPage } from './localPages';
import { withSessionWork } from './sessionWork';
import { clearPersistedState } from './ydocPersistence';

export function discardOfflinePage(client: QueryClient, pageId: string): Promise<void> {
  return withSessionWork(client, async () => {
    assertPrincipalActive();

    for (const id of await discardLocalPage(pageId)) await clearPersistedState(id);
  });
}
