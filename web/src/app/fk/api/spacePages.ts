import { Context, Effect, Layer, Schema } from 'effect';
import {
  pageKindSchema, pageMetaSchema, pageStatusSchema, spaceAssetModeSchema,
  spaceAccessRoleSchema, spaceVisibilitySchema,
  type PageMeta, type SpaceInfo, type TreeNode,
} from '@shared/contracts';
import { type TreeResponse } from '../../api';
import { request } from '../../api-request';
import { sortTreeSiblings } from '../../sidebar/reorderPages';

const Page = Schema.Struct({
  id: Schema.String,
  space: Schema.String,
  path: Schema.String,
  kind: Schema.Literals(pageKindSchema.options),
  title: Schema.String,
  order: Schema.Number,
  status: Schema.Literals(pageStatusSchema.options),
  updatedAt: Schema.String,
  icon: Schema.optional(Schema.String),
  cover: Schema.optional(Schema.String),
}) satisfies Schema.Schema<PageMeta>;

export const Tree: Schema.Codec<TreeNode> = Schema.Struct({
  ...Page.fields,
  children: Schema.mutable(Schema.Array(Schema.suspend((): Schema.Codec<TreeNode> => Tree))),
});

export const TreeResult = Schema.Struct({
  tree: Schema.mutable(Schema.Array(Tree)),
  home: Schema.optional(Tree),
}) satisfies Schema.Schema<TreeResponse>;

export const Space = Schema.Struct({
  slug: Schema.String,
  name: Schema.String,
  pageCount: Schema.optional(Schema.Number),
  importJobId: Schema.optional(Schema.String),
  myRole: Schema.optional(Schema.Literals(spaceAccessRoleSchema.options)),
  assetMode: Schema.optional(Schema.Literals(spaceAssetModeSchema.options)),
  visibility: Schema.optional(Schema.Literals(spaceVisibilitySchema.options)),
  kind: Schema.optional(Schema.Literals(['team', 'personal'])),
  agentRules: Schema.optional(Schema.Struct({
    used: Schema.Boolean,
    pages: Schema.Number,
    path: Schema.optional(Schema.String),
  })),
}) satisfies Schema.Schema<SpaceInfo>;

const SpacesResult = Schema.Struct({
  spaces: Schema.mutable(Schema.Array(Space)),
  firstRun: Schema.Boolean,
});

export class SpacePagesRequestFailed extends Schema.TaggedError<SpacePagesRequestFailed>()('SpacePagesRequestFailed', {
  cause: Schema.Unknown,
}) {}

export class SpacePagesResponseInvalid extends Schema.TaggedError<SpacePagesResponseInvalid>()('SpacePagesResponseInvalid', {}) {}

type Failure = SpacePagesRequestFailed | SpacePagesResponseInvalid;

const read = <A, I>(schema: Schema.Codec<A, I>, url: string): Effect.Effect<A, Failure> =>
  Effect.gen(function* () {
    const response = yield* Effect.tryPromise({
      try: signal => request<unknown>(url, { signal }),
      catch: cause => new SpacePagesRequestFailed({ cause }),
    });

    return yield* Schema.decodeUnknownEffect(schema)(response).pipe(
      Effect.mapError(() => new SpacePagesResponseInvalid()),
    );
  });

const validTree = (nodes: TreeNode[]): boolean =>
  nodes.every(node => pageMetaSchema.safeParse(node).success && validTree(node.children));

export class SpacePages extends Context.Service<SpacePages, {
  listSpaces: () => Effect.Effect<typeof SpacesResult.Type, Failure>;
  resolve: (space: string, path: string) => Effect.Effect<PageMeta, Failure>;
  tree: (space: string) => Effect.Effect<TreeResponse, Failure>;
}>()('sotai/fk/SpacePages') {
  static readonly layer = Layer.succeed(SpacePages, SpacePages.of({
    listSpaces: () => read(SpacesResult, '/api/spaces'),
    resolve: (space, path) => read(Page, `/api/resolve?space=${encodeURIComponent(space)}&path=${encodeURIComponent(path)}`).pipe(
      Effect.flatMap(page => pageMetaSchema.safeParse(page).success
        ? Effect.succeed(page) : Effect.fail(new SpacePagesResponseInvalid())),
    ),
    tree: space => read(TreeResult, `/api/spaces/${encodeURIComponent(space)}/tree`).pipe(
      Effect.flatMap(data => validTree(data.tree) && (!data.home || validTree([data.home]))
        ? Effect.succeed({ ...data, tree: sortTreeSiblings(data.tree) })
        : Effect.fail(new SpacePagesResponseInvalid())),
    ),
  }));
}
