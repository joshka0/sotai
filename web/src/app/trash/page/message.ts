import { Schema } from 'effect';
import * as Dialog from '@foldkit/ui/dialog';
import { defineMessageUnion } from 'foldkit/message';
import { TrashItem, TrashList, TrashRestore } from '../../fk/api/trash';

export const Message = defineMessageUnion({
  ChangedSearch: { search: Schema.String },
  ChangedLocale: { locale: Schema.String },
  ChangedAdmin: { isAdmin: Schema.Boolean },
  ChangedFilter: { filter: Schema.Literals(['space', 'kind', 'from', 'to']), value: Schema.String },
  PreviousPage: {},
  NextPage: {},
  Focused: {},
  LoadedList: { generation: Schema.Number, data: TrashList },
  FailedList: { generation: Schema.Number, denied: Schema.Boolean },
  LoadedSettings: { generation: Schema.Number, retentionDays: Schema.NullOr(Schema.Number) },
  FailedSettings: { generation: Schema.Number },
  Restore: { item: TrashItem },
  Restored: { item: TrashItem, result: TrashRestore },
  FailedRestore: { text: Schema.String, denied: Schema.Boolean },
  OpenPurge: { item: TrashItem, name: Schema.String },
  OpenEmpty: {},
  Confirm: {},
  GotDialogMessage: { message: Dialog.Message },
  ChangedTypedName: { value: Schema.String },
  GuardedTypedName: {},
  Purged: {},
  FailedPurge: { text: Schema.String, denied: Schema.Boolean },
  Emptied: { removed: Schema.Number },
  FailedEmpty: { text: Schema.String, denied: Schema.Boolean },
  EmptyOutcomeUnknown: { text: Schema.String },
  ChangedRetention: { value: Schema.String },
  SaveRetention: {},
  SavedRetention: { retentionDays: Schema.NullOr(Schema.Number) },
  FailedRetention: { text: Schema.String, denied: Schema.Boolean },
  Navigate: { url: Schema.String },
  NavigationSent: {},
  ToastSent: {},
  Invalidated: {},
});

export type Message = typeof Message.Type;
