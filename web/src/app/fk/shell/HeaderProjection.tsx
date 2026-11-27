import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { api } from '../../api';
import { useAuth } from '../../auth/AuthProvider';
import { canEditContent, resolveSpaceRole } from '../../auth/roles';
import { useIsLocalPage } from '../../offline/react';
import { breadcrumbAncestors } from './breadcrumbs';
import { Message, type HeaderInfo, type Message as ShellMessage } from './model';

export function HeaderProjection({ space, header, onMessage }: {
  space: string; header: HeaderInfo | null; onMessage: (message: ShellMessage) => void;
}) {
  const { memberships } = useAuth();
  const { data: spaces } = useQuery({ queryKey: ['spaces'], queryFn: api.listSpaces });
  const { data: tree } = useQuery({ queryKey: ['tree', space], queryFn: () => api.getTree(space), enabled: header !== null });
  const isLocal = useIsLocalPage(header?.pageId);
  const pageId = header?.pageId ?? null;
  const pagePath = header?.pagePath ?? null;

  const context = useMemo(() => ({
    space, pageId, pagePath,
    spaceName: spaces?.spaces.find(item => item.slug === space)?.name ?? space,
    canEdit: canEditContent(resolveSpaceRole(memberships, spaces?.spaces, space)),
    isLocal, ancestors: breadcrumbAncestors(pagePath, tree?.tree ?? [], (memberships[space] ?? spaces?.spaces.find(item => item.slug === space)?.myRole) === 'guest'),
  }), [space, pageId, pagePath, spaces, memberships, isLocal, tree]);

  useEffect(() => { onMessage(Message.HeaderContextChanged({ context })); }, [context, onMessage]);

  return null;
}
