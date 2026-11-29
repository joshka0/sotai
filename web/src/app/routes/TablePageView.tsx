import { Suspense, lazy } from 'react';
import { Hint } from '../onboarding/Hint';
import type { SpaceRole } from '@shared/contracts';
import { canEditContent } from '../auth/roles';
import type { TableViewState } from './NativeTableHost';
import { TableLoading } from './TableLoading';

export type { TableViewState };

/** What the table page may do. A share guest and a public page are always viewers. */
export type TableRole = 'viewer' | 'editor' | 'admin';

/** Space role to table role. A member who cannot edit, and a person with no membership, are viewers. */
export function tableRole(role: SpaceRole | undefined): TableRole {
  if (role === 'admin') return 'admin';

  return canEditContent(role) ? 'editor' : 'viewer';
}

// The native page and the collaboration code load with the first table, not with the app.
const NativeTableHost = lazy(() => import('./NativeTableHost'));

export interface TablePageViewProps {
  pageId: string;
  /** Already resolved by the caller: a space role for a signed-in user, `viewer` for a share guest or a public page. */
  role: TableRole;
  /** Space slug, for the `user` column's people. Omitted for a share guest: that request needs a session. */
  space?: string;
  /** `{ share: <token> }` for a share-link guest. */
  collabParams?: Record<string, string>;
  /** Called with the active view and the saved views when either changes, and with `null` while the table loads, when no view exists, and when the route closes. */
  onViewState?: (state: TableViewState | null) => void;
}

/** The table surface of a page: the native table page, as the ordinary page route, the share route and a public page mount it. */
export function TablePageView({ pageId, role, space, collabParams, onViewState }: TablePageViewProps) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Hint id="table" target="[data-onboarding-table]" />
      <Suspense fallback={<TableLoading />}>
        <NativeTableHost key={pageId} pageId={pageId} canEdit={role !== 'viewer'} space={space} collabParams={collabParams} onViewState={onViewState} />
      </Suspense>
    </div>
  );
}
