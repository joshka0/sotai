import { Schema } from 'effect';
import * as Dialog from '@foldkit/ui/dialog';
import { TrashFilters, TrashItem, TrashList } from '../../fk/api/trash';

export const ListState = Schema.Union([
  Schema.TaggedStruct('Loading', {}),
  Schema.TaggedStruct('Ready', { data: TrashList, refreshing: Schema.Boolean, failed: Schema.Boolean }),
  Schema.TaggedStruct('Failed', {}),
]);

export const Confirmation = Schema.Union([
  Schema.TaggedStruct('None', {}),
  Schema.TaggedStruct('Purge', { item: TrashItem }),
  Schema.TaggedStruct('Empty', {}),
]);

export const Model = Schema.Struct({
  subject: Schema.String,
  locale: Schema.String,
  isAdmin: Schema.Boolean,
  search: Schema.String,
  filters: TrashFilters,
  generation: Schema.Number,
  list: ListState,
  settingsGeneration: Schema.Number,
  retentionDays: Schema.NullOr(Schema.Number),
  retentionInput: Schema.NullOr(Schema.String),
  restorePending: Schema.Boolean,
  purgePending: Schema.Boolean,
  emptyPending: Schema.Boolean,
  retentionPending: Schema.Boolean,
  confirmation: Confirmation,
  purgeName: Schema.String,
  typedName: Schema.String,
  dialog: Dialog.Model,
});

export type Model = typeof Model.Type;

/** The name the user must type: a restricted item shows its label, never its source title. */
export const purgeName = (item: { readonly restricted?: boolean | undefined; readonly title: string }, restrictedLabel: string): string =>
  item.restricted ? restrictedLabel : item.title;
