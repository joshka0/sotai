import { Schema } from 'effect';

/**
 * The dialogs that make a page or a base: New page (opened as the task board from the quick switcher), New base and
 * Save as base. A Model keeps their typed values and flags only, never a response.
 */

export const PageKindChoice = Schema.Literals(['doc', 'board', 'table', 'form', 'taskboard']);

export type PageKindChoice = typeof PageKindChoice.Type;

export const CreatePageDialog = Schema.TaggedStruct('CreatePage', {
  name: Schema.String,
  kind: PageKindChoice,
  /** The folder chosen in the location list ("" = top level). A task board ignores it: it always goes to the tasks folder. */
  path: Schema.String,
  /** The "Type and location" fold is open. */
  fold: Schema.Boolean,
  pending: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
});

export const NewBaseDialog = Schema.TaggedStruct('NewBase', {
  name: Schema.String,
  /** The folder the base goes to ("" = the space root). */
  dir: Schema.String,
  /** The base lists only the pages of `dir`, not the whole space. */
  scoped: Schema.Boolean,
  picking: Schema.Boolean,
  filter: Schema.String,
  pending: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
});

export const SaveBaseDialog = Schema.TaggedStruct('SaveBase', {
  query: Schema.String,
  name: Schema.String,
  folder: Schema.String,
  /** The file text the search makes: derived once, when the dialog opens. */
  source: Schema.String,
  nothing: Schema.Boolean,
  dropped: Schema.mutable(Schema.Array(Schema.String)),
  pending: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
});
