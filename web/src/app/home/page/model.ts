import { Schema } from 'effect';

/**
 * `Empty` is the one state that has no native screen: the first run shows onboarding and a later one shows `NoSpace`.
 * Both stay React (see HomeEmpty.tsx) and read the same list from the query cache.
 */
export const ListState = Schema.Union([
  Schema.TaggedStruct('Loading', {}),
  Schema.TaggedStruct('Failed', {}),
  Schema.TaggedStruct('Empty', { firstRun: Schema.Boolean }),
  Schema.TaggedStruct('Redirecting', { space: Schema.String }),
]);

export const Model = Schema.Struct({ list: ListState });

export type Model = typeof Model.Type;
