import * as Dialog from '@foldkit/ui/dialog';
import { Schema } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import * as Palette from '../../fk/kit/command';
import { RecentPage, SavedSearch, SearchHit, SpaceSummary } from './model';

export const Message = defineMessageUnion({
  GotPalette: { message: Palette.Message },
  GotSaveDialog: { message: Dialog.Message },
  GotDeleteDialog: { message: Dialog.Message },
  LoadedSpaces: { spaces: Schema.Array(SpaceSummary) },
  LoadedSaved: { saved: Schema.Array(SavedSearch) },
  LoadedRecents: { recents: Schema.Array(RecentPage) },
  SearchDue: { version: Schema.Number },
  LoadedSearch: { version: Schema.Number, query: Schema.String, hits: Schema.Array(SearchHit) },
  ChangedScope: { space: Schema.String },
  PickedOperator: { id: Schema.String },
  ChangedSaveName: { value: Schema.String },
  ChangedSavePinned: { value: Schema.Boolean },
  SubmittedSave: {},
  SavedSearchDone: {},
  FailedSave: {},
  OpenedDelete: { search: SavedSearch },
  ConfirmedDelete: {},
  DeletedSaved: { id: Schema.String },
  FailedDelete: {},
  CreatedPage: { url: Schema.String },
  FailedCreate: {},
  EffectFinished: {},
});

export type Message = typeof Message.Type;
