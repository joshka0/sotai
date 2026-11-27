import { Schema } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { ActivityAnswer, PeopleAnswer } from '../../admin/activity/wire';

export const Filters = Schema.Struct({ actorId: Schema.String, action: Schema.String, space: Schema.String, pageId: Schema.String, from: Schema.String, to: Schema.String });

export const Model = Schema.Struct({
  locale: Schema.String,
  draft: Filters, filters: Filters,
  sequence: Schema.Number,
  cursor: Schema.NullOr(Schema.String),
  people: Schema.Union([
    Schema.TaggedStruct('Loading', { sequence: Schema.Number }),
    Schema.TaggedStruct('Failed', { sequence: Schema.Number }),
    Schema.TaggedStruct('Ready', { sequence: Schema.Number, users: PeopleAnswer.fields.users }),
  ]),
  list: Schema.Union([
    Schema.TaggedStruct('Loading', {}),
    Schema.TaggedStruct('Failed', {}),
    Schema.TaggedStruct('Forbidden', {}),
    Schema.TaggedStruct('Ready', { answer: ActivityAnswer }),
  ]),
});

export type Model = typeof Model.Type;

export const Message = defineMessageUnion({
  Edited: { field: Schema.Literals(['actorId', 'action', 'space', 'pageId', 'from', 'to']), value: Schema.String },
  Apply: {}, Next: {}, Retry: {}, Reset: {},
  Navigate: { url: Schema.String }, EffectFinished: {},
  Loaded: { sequence: Schema.Number, answer: ActivityAnswer },
  Failed: { sequence: Schema.Number },
  People: { sequence: Schema.Number, people: PeopleAnswer.fields.users },
  FailedPeople: { sequence: Schema.Number },
});

export type Message = typeof Message.Type;
