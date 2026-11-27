import * as Dialog from '@foldkit/ui/dialog';
import { Schema } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { Message as NoAccessMessage } from '../../noAccess/page/message';
import { Authz, Listing } from './model';

export const Message = defineMessageUnion({
  ChangedLocale: { locale: Schema.String },
  GotTree: { listing: Listing },
  GotAuthz: { id: Schema.String, authz: Authz },
  RetryTree: {},
  Open: { url: Schema.String },
  OpenNewPage: {},
  OpenAccess: {},
  OpenNewFolder: {},
  OpenMove: {},
  OpenDelete: {},
  ChangedName: { value: Schema.String },
  ToggledOnlyMe: { value: Schema.Boolean },
  ChangedDestination: { value: Schema.String },
  Submit: {},
  CreatedFolder: {},
  Moved: {},
  Deleted: {},
  WriteFailed: { text: Schema.String },
  GotDialog: { message: Dialog.Message },
  NoAccess: { message: NoAccessMessage },
  NavigationSent: {},
  EffectFinished: {},
});

export type Message = typeof Message.Type;
