import { type QueryClient } from '@tanstack/react-query';
import { Schema, Stream } from 'effect';
import { api, ApiError, type TreeResponse } from '../../api';
import { failureOf } from '../../fk/failure';
import { publicSettingsKey } from '../../sidebar/page/publishCommand';
import { PublishResponse } from '../../sidebar/page/model';
import { Space } from '../../sidebar/page/schemas';
import { FRESH_MS, observe, type Snapshot } from '../../sidebar/page/store';
import { appearanceKey } from './command';
import { Message } from './message';
import { Appearance, type AppearanceState, type HomeState, type PublicState, type SpacesState } from './model';
import { pickHomePage } from './rules';

const NOT_SHAPED = { status: null, message: '' } as const;

const failed = (snapshot: Snapshot<unknown>): boolean => snapshot.error !== null && snapshot.error !== undefined;

/** Data wins over a later failed refetch, as the React page did: a page that loaded stays shown. A 403 is its own state. */
export const appearanceOf = (snapshot: Snapshot<unknown>): AppearanceState => {
  if (snapshot.data !== undefined) return Schema.is(Appearance)(snapshot.data) ? { _tag: 'Ready', data: snapshot.data } : { _tag: 'Failed', failure: NOT_SHAPED };

  if (!failed(snapshot)) return { _tag: 'Loading' };

  return snapshot.error instanceof ApiError && snapshot.error.status === 403 ? { _tag: 'Forbidden' } : { _tag: 'Failed', failure: failureOf(snapshot.error) };
};

export const publicationOf = (snapshot: Snapshot<unknown>): PublicState => {
  if (snapshot.data !== undefined) return Schema.is(PublishResponse)(snapshot.data) ? { _tag: 'Ready', response: snapshot.data } : { _tag: 'Failed' };

  return failed(snapshot) ? { _tag: 'Failed' } : { _tag: 'Loading' };
};

/** This space's entry of the space list; `info` is null when the list is not shaped as the API says or does not name the space. */
export const spacesOf = (snapshot: Snapshot<unknown>, space: string): SpacesState => {
  const data = snapshot.data;

  if (data === undefined) return failed(snapshot) ? { _tag: 'Failed' } : { _tag: 'Loading' };
  const list = typeof data === 'object' && data !== null && 'spaces' in data && Array.isArray(data.spaces) ? data.spaces.filter(Schema.is(Space)) : [];
  const entry = list.find(item => item.slug === space);

  return { _tag: 'Ready', info: entry ? { name: entry.name, role: entry.myRole ?? null } : null };
};

export const homeOf = (snapshot: Snapshot<TreeResponse>): HomeState => {
  if (snapshot.data !== undefined) return { _tag: 'Ready', id: pickHomePage(snapshot.data)?.id ?? null };

  return failed(snapshot) ? { _tag: 'Failed' } : { _tag: 'Loading' };
};

/** The space list: the sidebar reads it too, so a list the sidebar just loaded is not asked for again. */
export const spacesStream = (client: QueryClient, space: string): Stream.Stream<Message> =>
  observe(client, ['spaces'], () => api.listSpaces(), { staleTime: FRESH_MS }).pipe(Stream.map(snapshot => Message.GotSpaces({ spaces: spacesOf(snapshot, space) })));

/** The files of `.sotai/` and the assets, under the key the React page read. */
export const appearanceStream = (client: QueryClient, space: string): Stream.Stream<Message> =>
  observe(client, [...appearanceKey(space)], () => api.getSpaceAppearance(space), { retry: false }).pipe(
    Stream.map(snapshot => Message.GotAppearance({ appearance: appearanceOf(snapshot) })));

/** The publication of the space. The sidebar's publish dialog reads and writes the same key. */
export const publicationStream = (client: QueryClient, space: string): Stream.Stream<Message> =>
  observe(client, [...publicSettingsKey(space)], () => api.getSpacePublicSettings(space), { retry: false, staleTime: FRESH_MS }).pipe(
    Stream.map(snapshot => Message.GotPublication({ publication: publicationOf(snapshot) })));

/** The tree, for the page "Test PDF" prints. The sidebar reads it too. */
export const homeStream = (client: QueryClient, space: string): Stream.Stream<Message> =>
  observe(client, ['tree', space], () => api.getTree(space), { retry: false, staleTime: FRESH_MS }).pipe(
    Stream.map(snapshot => Message.GotHome({ home: homeOf(snapshot) })));
