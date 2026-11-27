import * as Dialog from '@foldkit/ui/dialog';
import { Schema } from 'effect';
import * as Palette from '../../fk/kit/command';

export const SearchHit = Schema.Struct({
  id: Schema.String, space: Schema.String, title: Schema.String, snippet: Schema.String,
  kind: Schema.optional(Schema.String), tags: Schema.optional(Schema.Array(Schema.String)),
});

export type SearchHit = typeof SearchHit.Type;

export const SavedSearch = Schema.Struct({ id: Schema.String, name: Schema.String, query: Schema.String, space: Schema.NullOr(Schema.String) });

export type SavedSearch = typeof SavedSearch.Type;

export const SpaceSummary = Schema.Struct({ slug: Schema.String, name: Schema.String, myRole: Schema.optional(Schema.String) });

export type SpaceSummary = typeof SpaceSummary.Type;

export const RecentPage = Schema.Struct({ space: Schema.String, id: Schema.String, title: Schema.String, icon: Schema.optional(Schema.String), visitedAt: Schema.String });

export type RecentPage = typeof RecentPage.Type;

export const Search = Schema.Union([
  Schema.TaggedStruct('Idle', {}),
  Schema.TaggedStruct('Running', {}),
  Schema.TaggedStruct('Done', { query: Schema.String, hits: Schema.Array(SearchHit) }),
]);

export const ThemeMode = Schema.Literals(['light', 'dark', 'system']);

export type ThemeMode = typeof ThemeMode.Type;

export const Model = Schema.Struct({
  palette: Palette.Model,
  saveDialog: Dialog.Model,
  deleteDialog: Dialog.Model,
  space: Schema.String,
  subject: Schema.String,
  memberships: Schema.Record(Schema.String, Schema.String),
  locale: Schema.String,
  theme: ThemeMode,
  query: Schema.String,
  searchSpace: Schema.String,
  version: Schema.Number,
  search: Search,
  lastHadResults: Schema.NullOr(Schema.Boolean),
  spaces: Schema.Array(SpaceSummary),
  saved: Schema.Array(SavedSearch),
  recents: Schema.Array(RecentPage),
  recentsChecked: Schema.Boolean,
  saveName: Schema.String,
  savePinned: Schema.Boolean,
  savePending: Schema.Boolean,
  deleting: Schema.NullOr(SavedSearch),
  deletePending: Schema.Boolean,
  createPending: Schema.Boolean,
});

export type Model = typeof Model.Type;

const EDIT_ROLES = new Set(['editor', 'admin', 'owner']);

export const role = (model: Model): string | undefined =>
  model.memberships[model.space] ?? model.spaces.find(item => item.slug === model.space)?.myRole;

export const spaceName = (model: Model, slug: string): string => model.spaces.find(item => item.slug === slug)?.name ?? slug;

export const hasQuery = (model: Model): boolean => model.query.trim() !== '';

export const canEdit = (model: Model): boolean => EDIT_ROLES.has(role(model) ?? '');
