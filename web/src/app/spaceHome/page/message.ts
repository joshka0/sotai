import { Schema } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { Message as FolderMessage } from '../../folder/page/message';
import { Remote } from '../../sidebar/page/schemas';
import { Info, Resolve, Role, Tree } from './model';
import { GuestEntry } from '../../guestAccess';

export const Message = defineMessageUnion({
  ChangedLocale: { locale: Schema.String },
  ChangedRole: { role: Schema.NullOr(Role) },
  GotResolve: { resolve: Resolve },
  GotSpaces: { info: Schema.NullOr(Info) },
  GotTree: { tree: Tree },
  /** The first version's date of the page that `id` names. A late answer for another page is dropped. */
  GotHistory: { id: Schema.String, first: Remote(Schema.NullOr(Schema.String)) },
  GotBase: { id: Schema.String, board: Remote(Schema.Boolean) },
  GotPeople: { people: Remote(Schema.NullOr(Schema.Number)) },
  GotAssistant: { enabled: Remote(Schema.Boolean) },
  GotConversations: { count: Remote(Schema.Number) },
  GotMyAccess: { entries: Remote(Schema.mutable(Schema.Array(GuestEntry))) },
  /** The folder screen's own messages: its actions, dialogs, authorization and the no access screen. Links go through its `Open`. */
  Folder: { message: FolderMessage },
  ToggledSection: { id: Schema.String },
  FocusedSection: { id: Schema.String },
  PressedSectionKey: { id: Schema.String, key: Schema.String },
  PlannedBoard: {},
  EffectFinished: {},
});

export type Message = typeof Message.Type;
