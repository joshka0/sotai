import type { QueryClient } from '@tanstack/react-query';
import { Stream } from 'effect';
import { api } from '../../api';
import { authorization } from '../../authorization';
import { Message as NoAccessMessage } from '../../noAccess/page/message';
import { FRESH_MS, observe } from '../../sidebar/page/store';
import { Message } from './message';
import { authzOf, listingOf } from './rules';

/** The space's tree through the session's query client, under the key the sidebar and the other views use. A write anywhere refetches it. */
export const treeStream = (client: QueryClient, space: string, path: string): Stream.Stream<Message> =>
  observe(client, ['tree', space], () => api.getTree(space), { staleTime: FRESH_MS }).pipe(
    Stream.map(snapshot => Message.GotTree({ listing: listingOf(snapshot, space, path) })));

/** What the viewer may do with one folder. A failed read is not retried: it hides the actions. */
export const authzStream = (client: QueryClient, id: string): Stream.Stream<Message> =>
  observe(client, ['node', id], () => authorization.node(id), { retry: false, staleTime: FRESH_MS }).pipe(
    Stream.map(snapshot => Message.GotAuthz({ id, authz: authzOf(snapshot) })));

/**
 * The viewer's role in the space, for the no access screen. A role in the session's memberships settles it; else the space
 * list tells, and until it does the screen shows no request button. A failed list leaves the viewer without a role.
 */
export const membershipStream = (client: QueryClient, space: string, member: boolean): Stream.Stream<Message> =>
  member
    ? Stream.make(Message.NoAccess({ message: NoAccessMessage.ChangedMembership({ membership: 'Member' }) }))
    : observe(client, ['spaces'], () => api.listSpaces(), { staleTime: FRESH_MS }).pipe(Stream.map(snapshot => Message.NoAccess({ message: NoAccessMessage.ChangedMembership({
      membership: snapshot.data !== undefined ? (snapshot.data.spaces.find(item => item.slug === space)?.myRole !== undefined ? 'Member' : 'NotMember')
        : snapshot.error !== null && snapshot.error !== undefined ? 'NotMember' : 'Loading' }) })));
