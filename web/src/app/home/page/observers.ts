import type { QueryClient } from '@tanstack/react-query';
import { Schema, Stream } from 'effect';
import { api } from '../../api';
import { readLastSpace } from '../../lastSpace';
import { FRESH_MS, observe, type Snapshot } from '../../sidebar/page/store';
import { Message, type Listing } from './message';
import { targetSpace } from './target';

const Slug = Schema.Struct({ slug: Schema.String });


type Spaces = Awaited<ReturnType<typeof api.listSpaces>>;

const listingOf = (snapshot: Snapshot<Spaces>): Listing => {
  if (snapshot.status === 'error') return { _tag: 'Failed' };

  if (snapshot.status === 'loading' || snapshot.data === undefined) return { _tag: 'Loading' };
  const slugs = snapshot.data.spaces.filter(Schema.is(Slug)).map(space => space.slug);

  return { _tag: 'Ready', target: targetSpace(readLastSpace(), slugs), firstRun: snapshot.data.firstRun === true };
};

/** The space list through the session's query client, the one the sidebar and the React pages read and invalidate. */
export const spacesStream = (client: QueryClient): Stream.Stream<Message> =>
  observe(client, ['spaces'], () => api.listSpaces(), { staleTime: FRESH_MS }).pipe(
    Stream.map(snapshot => Message.ListChanged({ listing: listingOf(snapshot) })));
