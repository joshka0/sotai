import { Schema } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { Row } from './model';

export const Message = defineMessageUnion({
  ChangedLocale: { locale: Schema.String },
  LoadedList: { rows: Schema.Array(Row) },
  FailedList: {},
  Copy: { id: Schema.String },
  RevokeAsked: { id: Schema.String },
  RevokeCancelled: {},
  RevokeConfirmed: {},
  Revoked: { id: Schema.String },
  RevokeFailed: {},
  Navigate: { url: Schema.String },
  EffectFinished: {},
});

export type Message = typeof Message.Type;
