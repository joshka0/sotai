import { Schema } from 'effect';
import { Space, Tree, TreeResult } from '../../fk/api/spacePages';

export { Space, Tree, TreeResult };

export type SpaceInfo = typeof Space.Type;

export type TreeResponseValue = typeof TreeResult.Type;

export const Stars = Schema.Struct({
  spaces: Schema.mutable(Schema.Array(Schema.String)),
  pages: Schema.mutable(Schema.Array(Schema.String)),
  emojis: Schema.optional(Schema.mutable(Schema.Array(Schema.String))),
});

export type StarsValue = typeof Stars.Type;

export const SpaceTag = Schema.Struct({ tag: Schema.String, pages: Schema.Number });

export type SpaceTagValue = typeof SpaceTag.Type;

const ChangeState = Schema.Struct({
  title: Schema.String, path: Schema.String, parentPath: Schema.String, slug: Schema.String, updatedAt: Schema.String,
  trashItemId: Schema.optional(Schema.String),
});

export const PageChange = Schema.Struct({
  id: Schema.String,
  action: Schema.Literals(['page.create', 'page.copy', 'page.rename', 'page.move', 'page.slug', 'page.delete']),
  pageId: Schema.String,
  space: Schema.String,
  before: Schema.optional(ChangeState),
  after: ChangeState,
  at: Schema.String,
});

export type PageChangeValue = typeof PageChange.Type;

export const LocalPage = Schema.Struct({
  id: Schema.String, space: Schema.String, kind: Schema.Literals(['doc', 'board']), title: Schema.String,
  parentPath: Schema.String, parentId: Schema.optional(Schema.String), path: Schema.String, createdAt: Schema.String,
  state: Schema.Literals(['pending', 'syncing', 'failed']), error: Schema.optional(Schema.String), attempts: Schema.Number,
});

export type LocalPageValue = typeof LocalPage.Type;

/** A value that is on its way, failed to arrive, or is here. */
export const Remote = <A extends Schema.Top>(value: A) => Schema.Union([
  Schema.TaggedStruct('Loading', {}),
  Schema.TaggedStruct('Failed', {}),
  Schema.TaggedStruct('Ready', { value }),
]);

export const Template = Schema.Struct({ id: Schema.String, title: Schema.String });

export type TemplateValue = typeof Template.Type;

/** A starred page that is not in the open space's tree: loaded one by one. */
export const StarredPage = Schema.Union([
  Schema.TaggedStruct('Loading', {}),
  Schema.TaggedStruct('Ready', { space: Schema.String, title: Schema.String }),
  Schema.TaggedStruct('Gone', { deleted: Schema.Boolean }),
]);

export type StarredPageValue = typeof StarredPage.Type;
